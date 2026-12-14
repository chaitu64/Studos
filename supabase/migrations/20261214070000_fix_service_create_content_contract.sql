-- Repair the deployed service publishing contract. Existing service_details
-- columns and service_portfolio_evidence are retained; no tables are created.
-- The deployed create_content function was still using its older five-field
-- service allowlist, while the app sends the complete current detail payload.

CREATE OR REPLACE FUNCTION studos_v2.assert_service_detail_payload(p_details jsonb)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
DECLARE
  v_min integer;
  v_max integer;
  v_price numeric;
BEGIN
  IF p_details IS NULL OR jsonb_typeof(p_details) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Service details must be a JSON object';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_details) AS k(key)
    WHERE NOT key = ANY (ARRAY[
      'pricing_type','price_amount','currency','delivery_mode','is_available',
      'delivery_days_min','delivery_days_max','revisions_included',
      'deliverables','exclusions','skills'
    ])
  ) THEN RAISE EXCEPTION 'Unsupported service detail field'; END IF;

  IF p_details ? 'pricing_type' AND (
    jsonb_typeof(p_details->'pricing_type') IS DISTINCT FROM 'string' OR
    p_details->>'pricing_type' NOT IN ('free','fixed','hourly','negotiable')
  ) THEN RAISE EXCEPTION 'Unsupported service pricing type'; END IF;
  IF p_details ? 'price_amount' AND p_details->'price_amount' <> 'null'::jsonb THEN
    IF jsonb_typeof(p_details->'price_amount') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'Service price must be numeric';
    END IF;
    v_price := (p_details->>'price_amount')::numeric;
    IF v_price < 0 OR v_price > 99999999.99 OR v_price <> round(v_price, 2) THEN
      RAISE EXCEPTION 'Service price must be between 0 and 99999999.99 with at most two decimal places';
    END IF;
  END IF;
  IF p_details->>'pricing_type' IN ('fixed','hourly') AND
     (NOT p_details ? 'price_amount' OR p_details->'price_amount' = 'null'::jsonb) THEN
    RAISE EXCEPTION 'Fixed and hourly services require a price';
  END IF;
  IF p_details->>'pricing_type' = 'free' AND coalesce(v_price, 0) <> 0 THEN
    RAISE EXCEPTION 'Free services must have a zero price';
  END IF;
  IF p_details ? 'currency' AND (
    jsonb_typeof(p_details->'currency') IS DISTINCT FROM 'string' OR
    p_details->>'currency' !~ '^[A-Z]{3}$'
  ) THEN RAISE EXCEPTION 'Currency must be a three-letter uppercase code'; END IF;
  IF p_details ? 'delivery_mode' AND p_details->>'delivery_mode' NOT IN ('online','offline','hybrid') THEN
    RAISE EXCEPTION 'Unsupported service delivery mode';
  END IF;
  IF p_details ? 'is_available' AND jsonb_typeof(p_details->'is_available') IS DISTINCT FROM 'boolean' THEN
    RAISE EXCEPTION 'Availability must be true or false';
  END IF;
  IF p_details ? 'delivery_days_min' AND p_details->'delivery_days_min' <> 'null'::jsonb THEN
    IF (p_details->>'delivery_days_min') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Minimum delivery days must be a whole number'; END IF;
    v_min := (p_details->>'delivery_days_min')::integer;
    IF v_min <= 0 THEN RAISE EXCEPTION 'Minimum delivery days must be positive'; END IF;
  END IF;
  IF p_details ? 'delivery_days_max' AND p_details->'delivery_days_max' <> 'null'::jsonb THEN
    IF (p_details->>'delivery_days_max') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Maximum delivery days must be a whole number'; END IF;
    v_max := (p_details->>'delivery_days_max')::integer;
    IF v_max <= 0 THEN RAISE EXCEPTION 'Maximum delivery days must be positive'; END IF;
  END IF;
  IF v_max IS NOT NULL AND v_min IS NULL THEN RAISE EXCEPTION 'Minimum delivery days are required when maximum delivery days are set'; END IF;
  IF v_min IS NOT NULL AND v_max IS NOT NULL AND v_max < v_min THEN RAISE EXCEPTION 'Maximum delivery days must be at least minimum delivery days'; END IF;
  IF p_details ? 'revisions_included' AND p_details->'revisions_included' <> 'null'::jsonb AND
     ((p_details->>'revisions_included') !~ '^[0-9]+$' OR (p_details->>'revisions_included')::integer < 0) THEN
    RAISE EXCEPTION 'Revisions must be a nonnegative whole number';
  END IF;
  IF p_details ? 'deliverables' AND p_details->'deliverables' <> 'null'::jsonb AND
     (jsonb_typeof(p_details->'deliverables') IS DISTINCT FROM 'string' OR length(p_details->>'deliverables') > 5000) THEN
    RAISE EXCEPTION 'Deliverables must be text up to 5000 characters or null';
  END IF;
  IF p_details ? 'exclusions' AND p_details->'exclusions' <> 'null'::jsonb AND
     (jsonb_typeof(p_details->'exclusions') IS DISTINCT FROM 'string' OR length(p_details->>'exclusions') > 5000) THEN
    RAISE EXCEPTION 'Exclusions must be text up to 5000 characters or null';
  END IF;
  IF p_details ? 'skills' AND (
    jsonb_typeof(p_details->'skills') IS DISTINCT FROM 'array' OR
    jsonb_array_length(p_details->'skills') > 40 OR
    EXISTS (SELECT 1 FROM jsonb_array_elements(p_details->'skills') e(value)
      WHERE jsonb_typeof(value) <> 'string' OR length(btrim(value #>> '{}')) NOT BETWEEN 1 AND 80)
  ) THEN RAISE EXCEPTION 'Skills must be an array of up to 40 nonempty strings'; END IF;
END
$function$;

REVOKE ALL ON FUNCTION studos_v2.assert_service_detail_payload(jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION studos_v2.create_content(
  p_kind studos_v2.content_kind,
  p_title text,
  p_description text DEFAULT ''::text,
  p_visibility studos_v2.visibility_kind DEFAULT 'private'::studos_v2.visibility_kind,
  p_institution_id uuid DEFAULT NULL::uuid,
  p_details jsonb DEFAULT '{}'::jsonb,
  p_options text[] DEFAULT NULL::text[]
)
RETURNS uuid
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
 WHEN 'idea' THEN allowed:=ARRAY['idea_type','problem_statement','proposed_solution','target_audience','stage','collaboration_open'];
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
       (SELECT count(DISTINCT lower(btrim(x))) FROM unnest(p_options) x) <> cardinality(p_options) THEN RAISE EXCEPTION 'Invalid poll options'; END IF;
     INSERT INTO studos_v2.poll_options(poll_id,option_text,position) SELECT cid,btrim(x),(ord-1)::smallint FROM unnest(p_options) WITH ORDINALITY AS a(x,ord);
   ELSIF coalesce(cardinality(p_options),0)<>0 THEN RAISE EXCEPTION 'External polls cannot have native options'; END IF;
 END IF;
 RETURN cid;
END
$function$;

CREATE OR REPLACE FUNCTION studos_v2.set_service_portfolio_evidence(p_service_content_id uuid,p_evidence_ids uuid[])
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE u uuid:=auth.uid(); result_ids uuid[];
BEGIN
 IF u IS NULL OR NOT EXISTS (
   SELECT 1 FROM studos_v2.contents c WHERE c.id=p_service_content_id AND c.author_id=u
     AND c.content_type='service' AND c.deleted_at IS NULL AND c.status IN ('draft','published')
 ) THEN RAISE EXCEPTION 'Service unavailable or not owned by the current user'; END IF;
 IF coalesce(cardinality(p_evidence_ids),0)>10 THEN RAISE EXCEPTION 'A service can show at most 10 portfolio items'; END IF;
 IF cardinality(p_evidence_ids) <> (SELECT count(DISTINCT item) FROM unnest(p_evidence_ids) AS t(item)) THEN RAISE EXCEPTION 'Portfolio evidence cannot contain duplicates'; END IF;
 IF EXISTS (
   SELECT 1 FROM unnest(coalesce(p_evidence_ids,'{}'::uuid[])) requested(id)
   LEFT JOIN studos_v2.contents evidence ON evidence.id=requested.id
   WHERE evidence.id IS NULL OR evidence.author_id<>u OR evidence.content_type NOT IN ('project','achievement')
     OR evidence.status<>'published' OR evidence.deleted_at IS NOT NULL OR evidence.visibility<>'public'
 ) THEN RAISE EXCEPTION 'Portfolio evidence must be your own published public project or achievement'; END IF;
 DELETE FROM studos_v2.service_portfolio_evidence WHERE service_content_id=p_service_content_id;
 INSERT INTO studos_v2.service_portfolio_evidence(service_content_id,evidence_content_id,sort_order)
 SELECT p_service_content_id,item,(ordinality-1)::integer FROM unnest(coalesce(p_evidence_ids,'{}'::uuid[])) WITH ORDINALITY AS ordered(item,ordinality);
 SELECT coalesce(array_agg(evidence_content_id ORDER BY sort_order),'{}'::uuid[]) INTO result_ids
 FROM studos_v2.service_portfolio_evidence WHERE service_content_id=p_service_content_id;
 RETURN result_ids;
END
$function$;

REVOKE ALL ON FUNCTION studos_v2.set_service_portfolio_evidence(uuid,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studos_v2.set_service_portfolio_evidence(uuid,uuid[]) TO authenticated;
