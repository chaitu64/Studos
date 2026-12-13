-- PROPOSAL ONLY. Review and apply in disposable staging before production.
-- Supersedes the public-team binding requirement in proposal 035 for new
-- Connect recruitment. Do not apply 035 for the new Connect flow.
BEGIN;

CREATE TABLE studos_v2.connect_availability (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  skills text[] NOT NULL DEFAULT '{}',
  domains text[] NOT NULL DEFAULT '{}',
  collaboration_types text[] NOT NULL DEFAULT '{}',
  introduction text NOT NULL DEFAULT '',
  is_available boolean NOT NULL DEFAULT true,
  visibility studos_v2.visibility_kind NOT NULL DEFAULT 'public',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT connect_availability_visibility_check CHECK (visibility IN ('public','private'))
);
CREATE INDEX connect_availability_discovery_idx ON studos_v2.connect_availability (updated_at DESC, user_id) WHERE is_available AND visibility='public';
ALTER TABLE studos_v2.connect_availability ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION studos_v2.can_read_connect_availability(p_user_id uuid, p_visibility studos_v2.visibility_kind, p_available boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_viewer uuid := auth.uid();
BEGIN
  IF v_viewer IS NULL THEN RETURN false; END IF;
  IF p_user_id = v_viewer THEN RETURN true; END IF;
  RETURN p_visibility='public' AND p_available AND NOT EXISTS (
    SELECT 1 FROM public.user_blocks AS b
    WHERE (b.blocker_id=v_viewer AND b.blocked_id=p_user_id)
       OR (b.blocker_id=p_user_id AND b.blocked_id=v_viewer)
  );
END $fn$;

CREATE POLICY connect_availability_read ON studos_v2.connect_availability FOR SELECT TO authenticated
USING (studos_v2.can_read_connect_availability(user_id, visibility, is_available));
REVOKE ALL ON studos_v2.connect_availability FROM PUBLIC, anon, authenticated;
GRANT SELECT ON studos_v2.connect_availability TO authenticated;

CREATE FUNCTION studos_v2.set_connect_availability(
  p_skills text[], p_domains text[], p_collaboration_types text[],
  p_introduction text, p_is_available boolean, p_visibility studos_v2.visibility_kind
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_skills IS NULL OR p_domains IS NULL OR p_collaboration_types IS NULL
     OR p_is_available IS NULL OR p_visibility IS NULL OR p_visibility NOT IN ('public','private')
     OR p_introduction IS NULL OR length(btrim(p_introduction)) > 1000
     OR cardinality(p_skills)>30 OR cardinality(p_domains)>15 OR cardinality(p_collaboration_types)>5
     OR EXISTS (SELECT 1 FROM unnest(p_skills || p_domains) AS s(value) WHERE s.value IS NULL OR length(btrim(s.value)) NOT BETWEEN 1 AND 80)
     OR EXISTS (SELECT 1 FROM unnest(p_collaboration_types) AS t(value) WHERE t.value NOT IN ('Hackathon','Startup','Research','College Project','Competition'))
     OR (p_is_available AND (cardinality(p_skills)=0 OR cardinality(p_collaboration_types)=0 OR length(btrim(p_introduction))<10))
  THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid availability details'; END IF;
  INSERT INTO studos_v2.connect_availability AS a
    (user_id,skills,domains,collaboration_types,introduction,is_available,visibility)
  VALUES (v_user,p_skills,p_domains,p_collaboration_types,btrim(p_introduction),p_is_available,p_visibility)
  ON CONFLICT (user_id) DO UPDATE SET
    skills=EXCLUDED.skills,domains=EXCLUDED.domains,collaboration_types=EXCLUDED.collaboration_types,
    introduction=EXCLUDED.introduction,is_available=EXCLUDED.is_available,visibility=EXCLUDED.visibility,
    updated_at=clock_timestamp();
  RETURN v_user;
END $fn$;

CREATE FUNCTION studos_v2.list_connect_availability()
RETURNS TABLE (user_id uuid, skills text[], domains text[], collaboration_types text[], introduction text,
  is_available boolean, visibility studos_v2.visibility_kind, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
  SELECT a.user_id,a.skills,a.domains,a.collaboration_types,a.introduction,a.is_available,a.visibility,a.updated_at
  FROM studos_v2.connect_availability AS a
  ORDER BY a.updated_at DESC,a.user_id DESC LIMIT 300
$fn$;

CREATE TABLE studos_v2.connect_recruitment_details (
  content_id uuid PRIMARY KEY REFERENCES studos_v2.team_opening_details(content_id) ON DELETE CASCADE,
  tagline text NOT NULL,
  team_type text NOT NULL,
  domain text NOT NULL,
  stage text NOT NULL,
  roles_required text[] NOT NULL,
  request_key uuid NOT NULL,
  CONSTRAINT connect_recruitment_type_check CHECK (team_type IN ('Hackathon','Startup','Research','College Project','Competition')),
  CONSTRAINT connect_recruitment_stage_check CHECK (stage IN ('Concept','Research','Prototype','MVP','Launched')),
  CONSTRAINT connect_recruitment_roles_check CHECK (cardinality(roles_required) BETWEEN 1 AND 10)
);
CREATE UNIQUE INDEX connect_recruitment_request_key_idx ON studos_v2.connect_recruitment_details (request_key);
ALTER TABLE studos_v2.connect_recruitment_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY connect_recruitment_read ON studos_v2.connect_recruitment_details FOR SELECT TO authenticated
USING (studos_v2.can_read_content(content_id));
REVOKE ALL ON studos_v2.connect_recruitment_details FROM PUBLIC, anon, authenticated;
GRANT SELECT ON studos_v2.connect_recruitment_details TO authenticated;

CREATE FUNCTION studos_v2.get_connect_recruitment_details(p_ids uuid[])
RETURNS TABLE (content_id uuid, tagline text, team_type text, domain text, stage text, roles_required text[])
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_ids IS NULL OR cardinality(p_ids)>100 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid recruitment batch'; END IF;
  RETURN QUERY SELECT d.content_id,d.tagline,d.team_type,d.domain,d.stage,d.roles_required
  FROM studos_v2.connect_recruitment_details AS d WHERE d.content_id=ANY(p_ids);
END $fn$;

CREATE FUNCTION studos_v2.publish_connect_recruitment(
  p_request_key uuid, p_title text, p_tagline text, p_team_type text, p_event_name text,
  p_domain text, p_stage text, p_roles text[], p_skills text[], p_positions integer,
  p_description text, p_visibility studos_v2.visibility_kind
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_user uuid := auth.uid(); v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_request_key IS NULL OR p_visibility IS NULL OR p_visibility NOT IN ('public','private')
     OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 2 AND 120
     OR p_tagline IS NULL OR length(btrim(p_tagline)) NOT BETWEEN 2 AND 160
     OR p_team_type IS NULL OR p_team_type NOT IN ('Hackathon','Startup','Research','College Project','Competition')
     OR p_domain IS NULL OR length(btrim(p_domain)) NOT BETWEEN 2 AND 120
     OR p_stage IS NULL OR p_stage NOT IN ('Concept','Research','Prototype','MVP','Launched')
     OR p_roles IS NULL OR cardinality(p_roles) NOT BETWEEN 1 AND 10
     OR p_skills IS NULL OR cardinality(p_skills)>30
     OR p_positions IS NULL OR p_positions NOT BETWEEN 1 AND 50
     OR p_description IS NULL OR length(btrim(p_description)) NOT BETWEEN 10 AND 2000
     OR length(btrim(coalesce(p_event_name,'')))>120
     OR EXISTS (SELECT 1 FROM unnest(p_roles || p_skills) AS s(value) WHERE s.value IS NULL OR length(btrim(s.value)) NOT BETWEEN 1 AND 80)
  THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid recruitment details'; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text,0));
  SELECT d.content_id INTO v_id FROM studos_v2.connect_recruitment_details AS d
  JOIN studos_v2.contents AS c ON c.id=d.content_id
  WHERE d.request_key=p_request_key AND c.author_id=v_user AND c.deleted_at IS NULL;
  IF FOUND THEN RETURN v_id; END IF;
  IF EXISTS (SELECT 1 FROM studos_v2.connect_recruitment_details AS d WHERE d.request_key=p_request_key)
  THEN RAISE EXCEPTION USING ERRCODE='23505', MESSAGE='Recruitment request key already used'; END IF;

  v_id := studos_v2.create_content('team_opening', btrim(p_title), btrim(p_description), p_visibility,
    NULL, pg_catalog.jsonb_build_object('event_name',coalesce(nullif(btrim(p_event_name),''),btrim(p_title)),
      'role_title',btrim(p_roles[1]),'positions_available',p_positions), NULL);
  INSERT INTO studos_v2.connect_recruitment_details
    (content_id,tagline,team_type,domain,stage,roles_required,request_key)
  VALUES (v_id,btrim(p_tagline),p_team_type,btrim(p_domain),p_stage,p_roles,p_request_key);
  PERFORM studos_v2.set_content_metadata(v_id, ARRAY[]::text[],p_skills,'required');
  PERFORM studos_v2.publish_content(v_id);
  RETURN v_id;
END $fn$;

CREATE OR REPLACE FUNCTION studos_v2.check_collaboration_open(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE c studos_v2.contents%ROWTYPE; t studos_v2.team_opening_details%ROWTYPE;
BEGIN
  SELECT * INTO c FROM studos_v2.contents WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR c.status<>'published' OR c.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Content unavailable'; END IF;
  CASE c.content_type
  WHEN 'idea' THEN IF NOT EXISTS(SELECT 1 FROM studos_v2.idea_details WHERE content_id=p_id AND collaboration_open) THEN RAISE EXCEPTION 'Collaboration closed'; END IF;
  WHEN 'project' THEN IF NOT EXISTS(SELECT 1 FROM studos_v2.project_details WHERE content_id=p_id AND collaboration_open) THEN RAISE EXCEPTION 'Collaboration closed'; END IF;
  WHEN 'help_request' THEN IF NOT EXISTS(SELECT 1 FROM studos_v2.help_request_details WHERE content_id=p_id AND resolution_status IN ('open','in_progress') AND (deadline IS NULL OR deadline>clock_timestamp())) THEN RAISE EXCEPTION 'Request closed'; END IF;
  WHEN 'team_opening' THEN
    SELECT * INTO t FROM studos_v2.team_opening_details WHERE content_id=p_id FOR UPDATE;
    IF NOT FOUND OR t.opening_status<>'open' OR (t.application_deadline IS NOT NULL AND t.application_deadline<=clock_timestamp())
      OR (t.team_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.teams WHERE id=t.team_id AND owner_id=c.author_id))
      OR (SELECT count(*) FROM studos_v2.collaboration_requests WHERE content_id=p_id AND status='accepted')>=t.positions_available
    THEN RAISE EXCEPTION 'Opening unavailable'; END IF;
  ELSE RAISE EXCEPTION 'Unsupported collaboration type'; END CASE;
END $fn$;

CREATE OR REPLACE FUNCTION studos_v2.review_collaboration_request(p_request_id uuid, p_accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE u uuid:=auth.uid(); r studos_v2.collaboration_requests%ROWTYPE; c studos_v2.contents%ROWTYPE; t studos_v2.team_opening_details%ROWTYPE;
BEGIN
  IF u IS NULL OR p_accept IS NULL THEN RAISE EXCEPTION 'Invalid request'; END IF;
  SELECT * INTO r FROM studos_v2.collaboration_requests WHERE id=p_request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable'; END IF;
  SELECT * INTO c FROM studos_v2.contents WHERE id=r.content_id FOR UPDATE;
  IF NOT FOUND OR c.author_id<>u OR c.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT * INTO r FROM studos_v2.collaboration_requests WHERE id=p_request_id FOR UPDATE;
  IF r.status<>'pending' THEN RAISE EXCEPTION 'Request already processed'; END IF;
  IF p_accept THEN
    PERFORM studos_v2.check_collaboration_open(c.id);
    IF EXISTS(SELECT 1 FROM public.user_blocks b WHERE (b.blocker_id=u AND b.blocked_id=r.applicant_id) OR (b.blocker_id=r.applicant_id AND b.blocked_id=u)) THEN RAISE EXCEPTION 'Applicant unavailable'; END IF;
    IF c.visibility='private' OR (c.visibility='institution' AND NOT EXISTS(SELECT 1 FROM studos_v2.institution_memberships m WHERE m.user_id=r.applicant_id AND m.institution_id=c.institution_id AND m.verified_at IS NOT NULL)) THEN RAISE EXCEPTION 'Applicant no longer eligible'; END IF;
    IF c.content_type='team_opening' THEN
      SELECT * INTO t FROM studos_v2.team_opening_details WHERE content_id=c.id;
      IF t.team_id IS NOT NULL THEN
        PERFORM 1 FROM public.teams WHERE id=t.team_id AND owner_id=u FOR SHARE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Team unavailable'; END IF;
        INSERT INTO studos_v2.team_members(team_id,user_id,role) VALUES(t.team_id,r.applicant_id,'member');
      ELSE
        INSERT INTO studos_v2.content_collaborators(content_id,user_id,role) VALUES(c.id,r.applicant_id,coalesce(nullif(r.requested_role,''),'member'));
      END IF;
    ELSE INSERT INTO studos_v2.content_collaborators(content_id,user_id,role) VALUES(c.id,r.applicant_id,'member'); END IF;
  END IF;
  UPDATE studos_v2.collaboration_requests SET status=CASE WHEN p_accept THEN 'accepted'::studos_v2.request_state ELSE 'rejected'::studos_v2.request_state END,responded_at=now(),reviewed_by=u WHERE id=r.id;
  IF p_accept AND c.content_type='team_opening' THEN UPDATE studos_v2.team_opening_details SET opening_status='filled' WHERE content_id=c.id AND (SELECT count(*) FROM studos_v2.collaboration_requests WHERE content_id=c.id AND status='accepted')>=positions_available; END IF;
END $fn$;

CREATE FUNCTION studos_v2.close_connect_recruitment(p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  PERFORM 1 FROM studos_v2.contents AS c WHERE c.id=p_id AND c.content_type='team_opening'
    AND c.author_id=auth.uid() AND c.status='published' AND c.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Opening unavailable'; END IF;
  UPDATE studos_v2.team_opening_details AS d SET opening_status='closed' WHERE d.content_id=p_id AND d.opening_status='open';
  IF NOT FOUND THEN RAISE EXCEPTION 'Opening unavailable'; END IF;
  RETURN p_id;
END $fn$;

CREATE FUNCTION studos_v2.edit_connect_recruitment(
  p_id uuid, p_title text, p_tagline text, p_team_type text, p_event_name text,
  p_domain text, p_stage text, p_roles text[], p_skills text[], p_positions integer,
  p_description text, p_visibility studos_v2.visibility_kind
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_accepted integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_id IS NULL OR p_visibility IS NULL OR p_visibility NOT IN ('public','private')
     OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 2 AND 120
     OR p_tagline IS NULL OR length(btrim(p_tagline)) NOT BETWEEN 2 AND 160
     OR p_team_type IS NULL OR p_team_type NOT IN ('Hackathon','Startup','Research','College Project','Competition')
     OR p_domain IS NULL OR length(btrim(p_domain)) NOT BETWEEN 2 AND 120
     OR p_stage IS NULL OR p_stage NOT IN ('Concept','Research','Prototype','MVP','Launched')
     OR p_roles IS NULL OR cardinality(p_roles) NOT BETWEEN 1 AND 10
     OR p_skills IS NULL OR cardinality(p_skills)>30
     OR p_positions IS NULL OR p_positions NOT BETWEEN 1 AND 50
     OR p_description IS NULL OR length(btrim(p_description)) NOT BETWEEN 10 AND 2000
     OR length(btrim(coalesce(p_event_name,'')))>120
     OR EXISTS (SELECT 1 FROM unnest(p_roles || p_skills) AS s(value) WHERE s.value IS NULL OR length(btrim(s.value)) NOT BETWEEN 1 AND 80)
  THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid recruitment details'; END IF;
  PERFORM 1 FROM studos_v2.contents AS c WHERE c.id=p_id AND c.content_type='team_opening'
    AND c.author_id=auth.uid() AND c.status='published' AND c.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Opening unavailable'; END IF;
  PERFORM 1 FROM studos_v2.connect_recruitment_details AS d WHERE d.content_id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Recruitment details unavailable'; END IF;
  SELECT count(*) INTO v_accepted FROM studos_v2.collaboration_requests AS r
    WHERE r.content_id=p_id AND r.status='accepted';
  IF p_positions<v_accepted THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Positions cannot be fewer than accepted applicants'; END IF;
  UPDATE studos_v2.contents AS c SET title=btrim(p_title),description=btrim(p_description),
    visibility=p_visibility,updated_at=clock_timestamp() WHERE c.id=p_id;
  UPDATE studos_v2.team_opening_details AS d SET
    event_name=coalesce(nullif(btrim(p_event_name),''),btrim(p_title)),
    role_title=btrim(p_roles[1]),positions_available=p_positions,
    opening_status=CASE WHEN p_positions=v_accepted THEN 'filled' ELSE 'open' END
    WHERE d.content_id=p_id AND d.opening_status IN ('open','filled');
  IF NOT FOUND THEN RAISE EXCEPTION 'Opening unavailable'; END IF;
  UPDATE studos_v2.connect_recruitment_details AS d SET tagline=btrim(p_tagline),team_type=p_team_type,
    domain=btrim(p_domain),stage=p_stage,roles_required=p_roles WHERE d.content_id=p_id;
  PERFORM studos_v2.set_content_metadata(p_id,ARRAY[]::text[],p_skills,'required');
  RETURN p_id;
END $fn$;

CREATE TABLE studos_v2.connect_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT connect_invitation_distinct_users CHECK (sender_id<>recipient_id)
);
CREATE UNIQUE INDEX connect_invitation_pending_idx ON studos_v2.connect_invitations (sender_id,recipient_id) WHERE status='pending';
CREATE INDEX connect_invitation_recipient_idx ON studos_v2.connect_invitations (recipient_id,created_at DESC);
ALTER TABLE studos_v2.connect_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY connect_invitation_participants ON studos_v2.connect_invitations FOR SELECT TO authenticated
USING (sender_id=auth.uid() OR recipient_id=auth.uid());
REVOKE ALL ON studos_v2.connect_invitations FROM PUBLIC,anon,authenticated;
GRANT SELECT ON studos_v2.connect_invitations TO authenticated;

CREATE FUNCTION studos_v2.send_connect_invitation(p_recipient_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_sender uuid:=auth.uid(); v_id uuid;
BEGIN
  IF v_sender IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_recipient_id IS NULL OR p_recipient_id=v_sender OR NOT EXISTS (
    SELECT 1 FROM studos_v2.connect_availability AS a WHERE a.user_id=p_recipient_id
      AND a.is_available AND a.visibility='public'
  ) OR EXISTS (
    SELECT 1 FROM public.user_blocks AS b
    WHERE (b.blocker_id=v_sender AND b.blocked_id=p_recipient_id)
       OR (b.blocker_id=p_recipient_id AND b.blocked_id=v_sender)
  ) THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Student unavailable'; END IF;
  INSERT INTO studos_v2.connect_invitations(sender_id,recipient_id) VALUES(v_sender,p_recipient_id)
    ON CONFLICT (sender_id,recipient_id) WHERE status='pending' DO NOTHING RETURNING id INTO v_id;
  IF v_id IS NULL THEN SELECT i.id INTO v_id FROM studos_v2.connect_invitations AS i
    WHERE i.sender_id=v_sender AND i.recipient_id=p_recipient_id AND i.status='pending'; END IF;
  RETURN v_id;
END $fn$;

CREATE FUNCTION studos_v2.review_connect_invitation(p_id uuid,p_accept boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_recipient uuid:=auth.uid(); v_invitation studos_v2.connect_invitations%ROWTYPE;
BEGIN
  IF v_recipient IS NULL THEN RAISE EXCEPTION USING ERRCODE='28000', MESSAGE='Authentication required'; END IF;
  IF p_accept IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Decision required'; END IF;
  SELECT * INTO v_invitation FROM studos_v2.connect_invitations AS i WHERE i.id=p_id AND i.recipient_id=v_recipient FOR UPDATE;
  IF NOT FOUND OR v_invitation.status<>'pending' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Invitation unavailable'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_blocks AS b WHERE
      (b.blocker_id=v_recipient AND b.blocked_id=v_invitation.sender_id) OR
      (b.blocker_id=v_invitation.sender_id AND b.blocked_id=v_recipient))
  THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Invitation unavailable'; END IF;
  UPDATE studos_v2.connect_invitations AS i SET status=CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END,
    responded_at=clock_timestamp() WHERE i.id=p_id;
  RETURN p_id;
END $fn$;

CREATE FUNCTION studos_v2.list_connect_invitations()
RETURNS TABLE (id uuid,sender_id uuid,recipient_id uuid,status text,created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
  SELECT i.id,i.sender_id,i.recipient_id,i.status,i.created_at
  FROM studos_v2.connect_invitations AS i ORDER BY i.created_at DESC LIMIT 100
$fn$;

REVOKE ALL ON FUNCTION studos_v2.can_read_connect_availability(uuid,studos_v2.visibility_kind,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.set_connect_availability(text[],text[],text[],text,boolean,studos_v2.visibility_kind) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.list_connect_availability() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.get_connect_recruitment_details(uuid[]) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.publish_connect_recruitment(uuid,text,text,text,text,text,text,text[],text[],integer,text,studos_v2.visibility_kind) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.close_connect_recruitment(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.edit_connect_recruitment(uuid,text,text,text,text,text,text,text[],text[],integer,text,studos_v2.visibility_kind) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.send_connect_invitation(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.review_connect_invitation(uuid,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION studos_v2.list_connect_invitations() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION studos_v2.can_read_connect_availability(uuid,studos_v2.visibility_kind,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.set_connect_availability(text[],text[],text[],text,boolean,studos_v2.visibility_kind) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.list_connect_availability() TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.get_connect_recruitment_details(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.publish_connect_recruitment(uuid,text,text,text,text,text,text,text[],text[],integer,text,studos_v2.visibility_kind) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.close_connect_recruitment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.edit_connect_recruitment(uuid,text,text,text,text,text,text,text[],text[],integer,text,studos_v2.visibility_kind) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.send_connect_invitation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.review_connect_invitation(uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.list_connect_invitations() TO authenticated;
-- check_collaboration_open stays internal. The existing reviewed submit/review
-- grants remain unchanged; this proposal changes their teamless behavior only.
COMMIT;
