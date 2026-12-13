-- PROPOSAL ONLY. Apply manually in a disposable staging project after review.
-- Do not apply to production until the authenticated API tests pass there.
-- Existing create_content, set_content_metadata and publish_content handle creation.
-- The exported catalog has no owner-scoped edit/close contract for this subtype.

BEGIN;

-- create_content deliberately does not accept team_id. A separate owner-checked
-- binding step makes the opening eligible for the existing collaboration RPCs.
CREATE FUNCTION studos_v2.bind_team_opening(p_id uuid, p_team_id uuid) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_visibility studos_v2.visibility_kind;
  v_team_visibility text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'Authentication required';
  END IF;
  IF p_id IS NULL OR p_team_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Opening and team are required';
  END IF;
  SELECT c.visibility INTO v_visibility FROM studos_v2.contents AS c
  WHERE c.id = p_id AND c.content_type = 'team_opening'
    AND c.author_id = auth.uid() AND c.status IN ('draft', 'published') AND c.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Content unavailable';
  END IF;
  SELECT t.visibility::text INTO v_team_visibility FROM public.teams AS t
  WHERE t.id = p_team_id AND t.owner_id = auth.uid() FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Team unavailable';
  END IF;
  IF v_visibility = 'public' AND v_team_visibility <> 'public' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Public opening requires a public team';
  END IF;
  UPDATE studos_v2.team_opening_details AS d SET team_id = p_team_id
  WHERE d.content_id = p_id AND (d.team_id IS NULL OR d.team_id = p_team_id)
    AND d.opening_status = 'open';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Opening unavailable or already linked';
  END IF;
  RETURN p_id;
END;
$function$;

CREATE FUNCTION studos_v2.update_team_opening(
  p_id uuid,
  p_title text,
  p_description text,
  p_event_name text,
  p_role_title text,
  p_positions_available integer,
  p_visibility studos_v2.visibility_kind,
  p_skills text[] DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_tags text[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'Authentication required';
  END IF;
  IF p_id IS NULL OR p_visibility IS NULL OR p_visibility NOT IN ('public', 'private')
     OR length(btrim(coalesce(p_title, ''))) NOT BETWEEN 2 AND 120
     OR length(btrim(coalesce(p_event_name, ''))) NOT BETWEEN 2 AND 120
     OR length(btrim(coalesce(p_role_title, ''))) NOT BETWEEN 2 AND 120
     OR length(btrim(coalesce(p_description, ''))) NOT BETWEEN 10 AND 2000
     OR p_positions_available IS NULL OR p_positions_available NOT BETWEEN 1 AND 50
     OR (p_skills IS NOT NULL AND (
       cardinality(p_skills) > 30 OR
       EXISTS (SELECT 1 FROM unnest(p_skills) AS s(name)
               WHERE s.name IS NULL OR length(btrim(s.name)) NOT BETWEEN 1 AND 80)
     )) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid teammate role';
  END IF;

  PERFORM 1 FROM studos_v2.contents AS c
  WHERE c.id = p_id AND c.content_type = 'team_opening'
    AND c.author_id = auth.uid() AND c.status = 'published' AND c.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Content unavailable';
  END IF;

  PERFORM 1 FROM studos_v2.team_opening_details AS d
  WHERE d.content_id = p_id AND d.opening_status = 'open' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Opening unavailable';
  END IF;

  IF p_visibility = 'public' AND EXISTS (
    SELECT 1 FROM studos_v2.team_opening_details AS d
    JOIN public.teams AS t ON t.id = d.team_id
    WHERE d.content_id = p_id AND t.visibility::text <> 'public'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Public opening requires a public team';
  END IF;

  IF p_positions_available < (
    SELECT count(*) FROM studos_v2.collaboration_requests AS r
    WHERE r.content_id = p_id AND r.status = 'accepted'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Openings cannot be fewer than accepted members';
  END IF;

  UPDATE studos_v2.contents AS c
     SET title = btrim(p_title), description = btrim(p_description),
         visibility = p_visibility, updated_at = clock_timestamp()
   WHERE c.id = p_id;
  UPDATE studos_v2.team_opening_details AS d
     SET event_name = btrim(p_event_name), role_title = btrim(p_role_title),
         positions_available = p_positions_available
   WHERE d.content_id = p_id;

  IF p_skills IS NOT NULL THEN
    SELECT coalesce(array_agg(t.name ORDER BY t.name), ARRAY[]::text[])
      INTO v_tags
      FROM studos_v2.content_tags AS ct
      JOIN studos_v2.tags AS t ON t.id = ct.tag_id
     WHERE ct.content_id = p_id;
    PERFORM studos_v2.set_content_metadata(p_id, v_tags, p_skills, 'required');
  END IF;
  RETURN p_id;
END;
$function$;

CREATE FUNCTION studos_v2.close_team_opening(p_id uuid) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'Authentication required';
  END IF;
  PERFORM 1 FROM studos_v2.contents AS c
  WHERE c.id = p_id AND c.content_type = 'team_opening'
    AND c.author_id = auth.uid() AND c.status = 'published' AND c.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Content unavailable';
  END IF;
  UPDATE studos_v2.team_opening_details AS d
     SET opening_status = 'closed'
   WHERE d.content_id = p_id AND d.opening_status = 'open';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Opening unavailable';
  END IF;
  RETURN p_id;
END;
$function$;

REVOKE ALL ON FUNCTION studos_v2.update_team_opening(uuid,text,text,text,text,integer,studos_v2.visibility_kind,text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION studos_v2.bind_team_opening(uuid,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION studos_v2.close_team_opening(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studos_v2.update_team_opening(uuid,text,text,text,text,integer,studos_v2.visibility_kind,text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.bind_team_opening(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION studos_v2.close_team_opening(uuid) TO authenticated;

COMMIT;
