-- PROPOSAL ONLY: do not apply to production until this migration and the
-- concurrent final-seat tests pass on a disposable nonproduction database.
-- Uses the existing V2 team_members and team_opening_details model.
BEGIN;

-- Client-visible block RLS only exposes blocks created by the caller. Return
-- discoverable candidate IDs only after applying both directions of the block.
CREATE OR REPLACE FUNCTION studos_v2.list_open_to_teams_discovery(
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
) RETURNS TABLE(user_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_viewer uuid := auth.uid();
BEGIN
  IF v_viewer IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 51 OR p_offset IS NULL OR p_offset < 0 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid discovery page';
  END IF;
  RETURN QUERY
  SELECT p.user_id FROM studos_v2.open_to_teams_profiles AS p
  WHERE p.discoverable AND p.user_id <> v_viewer
    AND EXISTS (SELECT 1 FROM studos_v2.profiles AS pr WHERE pr.auth_user_id=p.user_id)
    AND NOT EXISTS (SELECT 1 FROM studos_v2.user_blocks AS b
      WHERE (b.blocker_id=v_viewer AND b.blocked_id=p.user_id)
         OR (b.blocker_id=p.user_id AND b.blocked_id=v_viewer))
  ORDER BY p.updated_at DESC,p.user_id DESC
  LIMIT p_limit OFFSET p_offset;
END $fn$;
REVOKE ALL ON FUNCTION studos_v2.list_open_to_teams_discovery(integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION studos_v2.list_open_to_teams_discovery(integer,integer) TO authenticated;

-- A pending invitation is unique per candidate/team. The application still
-- handles 23505 so concurrent sends produce a clear message.
CREATE UNIQUE INDEX IF NOT EXISTS team_invitations_one_pending_per_team_recipient
  ON studos_v2.team_invitations(team_id,recipient_id) WHERE status='pending';

-- Serialize block/unblock with invitation acceptance for the same pair, so a
-- concurrent block cannot slip between the acceptance check and commit.
CREATE OR REPLACE FUNCTION studos_v2.lock_user_block_pair()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $fn$
DECLARE v_blocker uuid; v_blocked uuid;
BEGIN
  v_blocker:=CASE WHEN TG_OP='DELETE' THEN OLD.blocker_id ELSE NEW.blocker_id END;
  v_blocked:=CASE WHEN TG_OP='DELETE' THEN OLD.blocked_id ELSE NEW.blocked_id END;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    LEAST(v_blocker,v_blocked)::text||':'||GREATEST(v_blocker,v_blocked)::text,0));
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS lock_user_block_pair ON studos_v2.user_blocks;
CREATE TRIGGER lock_user_block_pair BEFORE INSERT OR DELETE ON studos_v2.user_blocks
  FOR EACH ROW EXECUTE FUNCTION studos_v2.lock_user_block_pair();

CREATE OR REPLACE FUNCTION studos_v2.guard_team_invitation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $fn$
DECLARE v_owner uuid;
BEGIN
  SELECT t.owner_id INTO v_owner FROM studos_v2.teams AS t WHERE t.id=COALESCE(NEW.team_id,OLD.team_id);
  IF TG_OP='INSERT' THEN
    IF auth.uid() IS DISTINCT FROM NEW.sender_id OR auth.uid() IS DISTINCT FROM v_owner THEN RAISE EXCEPTION 'Only team owner can invite'; END IF;
    IF NEW.recipient_id=NEW.sender_id THEN RAISE EXCEPTION 'Self invitations are not allowed'; END IF;
    IF length(btrim(NEW.proposed_role)) NOT BETWEEN 1 AND 80 OR length(btrim(NEW.message)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Invalid invitation details'; END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
      LEAST(NEW.sender_id,NEW.recipient_id)::text||':'||GREATEST(NEW.sender_id,NEW.recipient_id)::text,0));
    IF NOT EXISTS (SELECT 1 FROM studos_v2.open_to_teams_profiles p WHERE p.user_id=NEW.recipient_id AND p.discoverable) THEN RAISE EXCEPTION 'Student not open to invitations'; END IF;
    IF EXISTS (SELECT 1 FROM studos_v2.team_members m WHERE m.team_id=NEW.team_id AND m.user_id=NEW.recipient_id) THEN RAISE EXCEPTION 'Already a team member'; END IF;
    IF EXISTS (SELECT 1 FROM studos_v2.user_blocks b WHERE (b.blocker_id=NEW.sender_id AND b.blocked_id=NEW.recipient_id) OR (b.blocker_id=NEW.recipient_id AND b.blocked_id=NEW.sender_id)) THEN RAISE EXCEPTION 'Student unavailable'; END IF;
    IF EXISTS (SELECT 1 FROM studos_v2.team_invitations i WHERE i.team_id=NEW.team_id AND i.recipient_id=NEW.recipient_id AND i.status='pending') THEN RAISE EXCEPTION 'Pending invitation already exists'; END IF;
    IF NEW.opening_content_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM studos_v2.team_opening_details d JOIN studos_v2.contents c ON c.id=d.content_id
      WHERE d.content_id=NEW.opening_content_id AND d.team_id=NEW.team_id AND d.opening_status='open'
        AND (d.application_deadline IS NULL OR d.application_deadline>clock_timestamp())
        AND c.status='published' AND c.deleted_at IS NULL AND btrim(d.role_title)=btrim(NEW.proposed_role)
    ) THEN RAISE EXCEPTION 'Opening does not belong to active team'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.team_id IS DISTINCT FROM OLD.team_id OR NEW.opening_content_id IS DISTINCT FROM OLD.opening_content_id OR NEW.sender_id IS DISTINCT FROM OLD.sender_id OR NEW.recipient_id IS DISTINCT FROM OLD.recipient_id OR NEW.proposed_role IS DISTINCT FROM OLD.proposed_role OR NEW.message IS DISTINCT FROM OLD.message OR NEW.created_at IS DISTINCT FROM OLD.created_at OR OLD.status <> 'pending' OR NEW.responded_at IS NULL THEN RAISE EXCEPTION 'Invalid invitation update'; END IF;
  IF auth.uid()=OLD.recipient_id AND NEW.status='declined' THEN RETURN NEW; END IF;
  -- Direct recipient updates run as authenticated. Only the SECURITY DEFINER
  -- acceptance transaction may set accepted after inserting team_members.
  IF auth.uid()=OLD.recipient_id AND NEW.status='accepted' AND current_user<>'authenticated' THEN RETURN NEW; END IF;
  IF auth.uid()=OLD.sender_id AND auth.uid()=v_owner AND NEW.status='withdrawn' THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Unauthorized invitation transition';
END $fn$;

-- Membership acceptance is only supported for a linked, published, seat-limited
-- open role. The current teams table has no general team-capacity column.
CREATE OR REPLACE FUNCTION studos_v2.accept_team_invitation(p_invitation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_invitation studos_v2.team_invitations%ROWTYPE;
  v_content studos_v2.contents%ROWTYPE;
  v_opening studos_v2.team_opening_details%ROWTYPE;
  v_owner uuid;
  v_occupied integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_invitation_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invitation is required'; END IF;
  SELECT * INTO v_invitation FROM studos_v2.team_invitations i
    WHERE i.id=p_invitation_id AND i.recipient_id=v_user FOR UPDATE;
  IF NOT FOUND OR v_invitation.status<>'pending' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Invitation is no longer pending'; END IF;
  IF v_invitation.opening_content_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='This invitation has no seat-limited open role; membership cannot be accepted safely'; END IF;
  IF v_invitation.sender_id=v_user THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Self invitation is invalid'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    LEAST(v_user,v_invitation.sender_id)::text||':'||GREATEST(v_user,v_invitation.sender_id)::text,0));
  IF EXISTS (SELECT 1 FROM studos_v2.user_blocks b WHERE (b.blocker_id=v_user AND b.blocked_id=v_invitation.sender_id) OR (b.blocker_id=v_invitation.sender_id AND b.blocked_id=v_user)) THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Invitation is unavailable'; END IF;
  IF EXISTS (SELECT 1 FROM studos_v2.team_members m WHERE m.team_id=v_invitation.team_id AND m.user_id=v_user) THEN RAISE EXCEPTION USING ERRCODE='23505', MESSAGE='You are already a member of this team'; END IF;

  -- Match the existing V2 application decision lock order: content, opening,
  -- then team. This lets role acceptance serialize with review_collaboration_request.
  SELECT * INTO v_content FROM studos_v2.contents c WHERE c.id=v_invitation.opening_content_id
    AND c.content_type='team_opening' AND c.status='published' AND c.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='The linked opening is unavailable'; END IF;
  SELECT * INTO v_opening FROM studos_v2.team_opening_details d WHERE d.content_id=v_invitation.opening_content_id FOR UPDATE;
  IF NOT FOUND OR v_opening.team_id IS DISTINCT FROM v_invitation.team_id OR v_opening.opening_status<>'open'
     OR (v_opening.application_deadline IS NOT NULL AND v_opening.application_deadline<=clock_timestamp())
     OR btrim(v_opening.role_title)<>btrim(v_invitation.proposed_role) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='The linked role is closed or expired';
  END IF;
  SELECT t.owner_id INTO v_owner FROM studos_v2.teams t WHERE t.id=v_invitation.team_id FOR SHARE;
  IF NOT FOUND OR v_owner IS DISTINCT FROM v_invitation.sender_id OR v_opening.team_id IS DISTINCT FROM v_invitation.team_id THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='The team or team owner is no longer available';
  END IF;

  SELECT count(DISTINCT accepted.user_id)::integer INTO v_occupied FROM (
    SELECT r.applicant_id AS user_id FROM studos_v2.collaboration_requests r
      WHERE r.content_id=v_opening.content_id AND r.status='accepted'
    UNION
    SELECT i.recipient_id AS user_id FROM studos_v2.team_invitations i
      WHERE i.opening_content_id=v_opening.content_id AND i.status='accepted'
  ) accepted;
  IF v_occupied>=v_opening.positions_available THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='This role has no seats remaining'; END IF;

  INSERT INTO studos_v2.team_members(team_id,user_id,role) VALUES(v_invitation.team_id,v_user,v_invitation.proposed_role);
  UPDATE studos_v2.team_invitations SET status='accepted',responded_at=clock_timestamp() WHERE id=v_invitation.id;
  IF v_occupied+1>=v_opening.positions_available THEN
    UPDATE studos_v2.team_opening_details SET opening_status='filled' WHERE content_id=v_opening.content_id;
  END IF;
  RETURN v_invitation.id;
END $fn$;
REVOKE ALL ON FUNCTION studos_v2.accept_team_invitation(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.accept_team_invitation(uuid) TO authenticated;

COMMIT;
