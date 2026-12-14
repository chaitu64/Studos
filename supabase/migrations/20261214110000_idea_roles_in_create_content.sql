-- Allow the existing V2 idea publishing RPC to persist its verified roles_needed field.
-- No tables, signatures, grants, or RLS policies are changed.
CREATE OR REPLACE FUNCTION studos_v2.create_content(
  p_kind studos_v2.content_kind,
  p_title text,
  p_description text DEFAULT ''::text,
  p_visibility studos_v2.visibility_kind DEFAULT 'private'::studos_v2.visibility_kind,
  p_institution_id uuid DEFAULT NULL::uuid,
  p_details jsonb DEFAULT '{}'::jsonb,
  p_options text[] DEFAULT NULL::text[]
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE u uuid:=auth.uid(); cid uuid; tbl text; allowed text[]; cols text; vals text;
BEGIN
 IF u IS NULL OR p_kind IS NULL OR p_visibility IS NULL OR jsonb_typeof(p_details) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid request'; END IF;
 IF p_visibility='institution' AND NOT EXISTS (SELECT 1 FROM studos_v2.institution_memberships WHERE user_id=u AND institution_id=p_institution_id AND verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Institution membership required'; END IF;
 IF p_kind <> 'poll' AND p_options IS NOT NULL THEN RAISE EXCEPTION 'Options only allowed for polls'; END IF;
 CASE p_kind
 WHEN 'achievement' THEN allowed:=ARRAY['achievement_type','issuing_organization','achieved_date','credential_url','credential_id'];
 WHEN 'story' THEN allowed:=ARRAY[]::text[];
 WHEN 'project' THEN allowed:=ARRAY['project_status','github_url','demo_url','started_at','completed_at','collaboration_open'];
 WHEN 'idea' THEN
   allowed:=ARRAY['idea_type','problem_statement','proposed_solution','target_audience','stage','collaboration_open','roles_needed'];
   IF p_details ? 'roles_needed' AND jsonb_typeof(p_details->'roles_needed') IS DISTINCT FROM 'array' THEN
     RAISE EXCEPTION 'Idea roles must be an array' USING ERRCODE='22023';
   END IF;
   IF p_details ? 'roles_needed' AND jsonb_array_length(p_details->'roles_needed') > 30 THEN
     RAISE EXCEPTION 'Too many idea roles' USING ERRCODE='22023';
   END IF;
   IF p_details ? 'roles_needed' AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_details->'roles_needed') e(value)
       WHERE jsonb_typeof(e.value) IS DISTINCT FROM 'string' OR length(btrim(e.value #>> '{}')) NOT BETWEEN 1 AND 120) THEN
     RAISE EXCEPTION 'Invalid idea role' USING ERRCODE='22023';
   END IF;
 WHEN 'poll' THEN allowed:=ARRAY['poll_mode','external_url','closes_at','results_visibility'];
 WHEN 'help_request' THEN allowed:=ARRAY['help_type','deadline','urgency'];
 WHEN 'problem' THEN allowed:=ARRAY['domain','context','expected_outcome'];
 WHEN 'service' THEN
   allowed:=ARRAY['pricing_type','price_amount','currency','delivery_mode','is_available','delivery_days_min','delivery_days_max','revisions_included','deliverables','exclusions','skills'];
   PERFORM studos_v2.assert_service_detail_payload(p_details);
 WHEN 'team_opening' THEN allowed:=ARRAY['event_name','event_url','role_title','positions_available','application_deadline'];
 WHEN 'resource' THEN allowed:=ARRAY['institution_id','degree','subject','study_year','semester','resource_type','external_url','external_file_id','youtube_link','chatgpt_link'];
 END CASE;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_details) AS k(key) WHERE NOT (key=ANY(allowed))) THEN RAISE EXCEPTION 'Unsupported detail field'; END IF;
 INSERT INTO studos_v2.contents(author_id,content_type,title,description,visibility,institution_id)
   VALUES(u,p_kind,p_title,coalesce(p_description,''),p_visibility,CASE WHEN p_visibility='institution' THEN p_institution_id ELSE NULL END)
   RETURNING id INTO cid;
 IF p_kind <> 'story' THEN
   tbl:=p_kind::text||'_details';
   SELECT string_agg(format('%I',key),',' ORDER BY key),string_agg(format('r.%I',key),',' ORDER BY key)
     INTO cols,vals FROM jsonb_object_keys(p_details) AS k(key);
   IF cols IS NULL THEN EXECUTE format('INSERT INTO studos_v2.%I(content_id) VALUES($1)',tbl) USING cid;
   ELSE EXECUTE format('INSERT INTO studos_v2.%I(content_id,%s) SELECT $1,%s FROM jsonb_populate_record(NULL::studos_v2.%I,$2) r',tbl,cols,vals,tbl) USING cid,p_details; END IF;
 END IF;
 IF p_kind='poll' THEN
   IF (SELECT poll_mode FROM studos_v2.poll_details WHERE content_id=cid)='native' THEN
     IF coalesce(cardinality(p_options),0) NOT BETWEEN 2 AND 8 OR EXISTS (SELECT 1 FROM unnest(p_options) x WHERE x IS NULL OR length(btrim(x)) NOT BETWEEN 1 AND 200) OR
       (SELECT count(DISTINCT lower(btrim(x))) FROM unnest(p_options) x) <> cardinality(p_options) THEN RAISE EXCEPTION 'Provide 2-8 distinct nonempty options'; END IF;
     INSERT INTO studos_v2.poll_options(poll_id,option_text,position) SELECT cid,btrim(x),(ord-1)::smallint FROM unnest(p_options) WITH ORDINALITY AS a(x,ord);
   ELSIF coalesce(cardinality(p_options),0)<>0 THEN RAISE EXCEPTION 'External polls cannot have native options'; END IF;
 END IF;
 RETURN cid;
END
$function$;
