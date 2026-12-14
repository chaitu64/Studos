-- Corrects the V2 availability policy function created by migration 036.
-- The V2 block list lives in studos_v2.user_blocks, not public.user_blocks.
BEGIN;

CREATE OR REPLACE FUNCTION studos_v2.can_read_connect_availability(
  p_user_id uuid,
  p_visibility studos_v2.visibility_kind,
  p_available boolean
) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_viewer uuid := auth.uid();
BEGIN
  IF v_viewer IS NULL THEN RETURN false; END IF;
  IF p_user_id = v_viewer THEN RETURN true; END IF;
  RETURN p_visibility = 'public' AND p_available AND NOT EXISTS (
    SELECT 1 FROM studos_v2.user_blocks AS b
    WHERE (b.blocker_id = v_viewer AND b.blocked_id = p_user_id)
       OR (b.blocker_id = p_user_id AND b.blocked_id = v_viewer)
  );
END $fn$;

REVOKE ALL ON FUNCTION studos_v2.can_read_connect_availability(uuid,studos_v2.visibility_kind,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studos_v2.can_read_connect_availability(uuid,studos_v2.visibility_kind,boolean) TO authenticated;

COMMIT;
