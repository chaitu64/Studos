-- Team Match RPC correction and lifecycle integration.
-- Apply only to an isolated staging branch, run the workflow/concurrency suite,
-- then promote through the normal deployment process.
begin;

-- The deployed V2 canonical team tables are in studos_v2. There are no public
-- teams or user_blocks relations in this project.
create or replace function studos_v2.create_formal_team(
  p_title text,
  p_visibility text default 'public',
  p_payload jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $fn$
declare v_user uuid := auth.uid(); v_id uuid;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_title is null or length(btrim(p_title)) not between 3 and 160 then raise exception 'Invalid team title' using errcode='22023'; end if;
  if p_visibility not in ('public','private') then raise exception 'Invalid team visibility' using errcode='22023'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or pg_column_size(p_payload)>16384 then raise exception 'Invalid team metadata' using errcode='22023'; end if;
  insert into studos_v2.teams(owner_id,title,visibility,payload)
    values(v_user,btrim(p_title),p_visibility,p_payload) returning id into v_id;
  insert into studos_v2.team_members(team_id,user_id,role) values(v_id,v_user,'owner');
  return v_id;
end $fn$;
revoke all on function studos_v2.create_formal_team(text,text,jsonb) from public,anon;
grant execute on function studos_v2.create_formal_team(text,text,jsonb) to authenticated;

create or replace function studos_v2.bind_team_opening(p_id uuid,p_team_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $fn$
declare v_visibility studos_v2.visibility_kind; v_team_visibility text;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_id is null or p_team_id is null then raise exception 'Opening and team are required' using errcode='22023'; end if;
  select c.visibility into v_visibility from studos_v2.contents c
   where c.id=p_id and c.content_type='team_opening' and c.author_id=auth.uid()
     and c.status in ('draft','published') and c.deleted_at is null for update;
  if not found then raise exception 'Content unavailable' using errcode='P0001'; end if;
  select t.visibility into v_team_visibility from studos_v2.teams t
   where t.id=p_team_id and t.owner_id=auth.uid() for share;
  if not found then raise exception 'Team unavailable' using errcode='P0001'; end if;
  if v_visibility='public' and v_team_visibility<>'public' then raise exception 'Public opening requires a public team' using errcode='22023'; end if;
  update studos_v2.team_opening_details d set team_id=p_team_id
   where d.content_id=p_id and (d.team_id is null or d.team_id=p_team_id) and d.opening_status='open';
  if not found then raise exception 'Opening unavailable or already linked' using errcode='P0001'; end if;
  return p_id;
end $fn$;
revoke all on function studos_v2.bind_team_opening(uuid,uuid) from public,anon;
grant execute on function studos_v2.bind_team_opening(uuid,uuid) to authenticated;

-- Safe URL validation is shared by event links and optional applicant evidence.
create or replace function studos_v2.is_safe_team_match_url(p_url text)
returns boolean language sql immutable set search_path = '' as $fn$
  select p_url is null or (
    p_url=btrim(p_url) and length(p_url) between 9 and 2048
    and p_url !~ '[[:cntrl:]]'
    and p_url ~* '^https?://[^[:space:]@/?#]+([/?#][^[:space:]]*)?$'
  )
$fn$;
revoke all on function studos_v2.is_safe_team_match_url(text) from public,anon,authenticated;

create or replace function studos_v2.validate_team_opening_details(p_details jsonb)
returns void language plpgsql immutable set search_path = '' as $fn$
declare v_key text; v_text text;
begin
  if p_details is null or jsonb_typeof(p_details)<>'object' or pg_column_size(p_details)>16384 then
    raise exception 'Invalid opening details' using errcode='22023';
  end if;
  for v_key in select jsonb_object_keys(p_details) loop
    if v_key not in (
      'event_url','application_deadline','event_organizer','event_format','event_location',
      'event_starts_at','event_ends_at','preparation_starts_at','preparation_ends_at',
      'project_summary','project_stage','responsibilities','preferred_skills','hours_per_week_min',
      'hours_per_week_max','meeting_schedule','attendance_requirements','eligibility_requirements',
      'team_expectations','credit_and_ownership_terms','expense_terms','application_instructions'
    ) then raise exception 'Unsupported opening detail: %',v_key using errcode='22023'; end if;
  end loop;
  if p_details ? 'event_url' and not studos_v2.is_safe_team_match_url(nullif(p_details->>'event_url','')) then
    raise exception 'Event URL must be a valid HTTP or HTTPS URL' using errcode='22023';
  end if;
  if p_details ? 'preferred_skills' and (
    jsonb_typeof(p_details->'preferred_skills')<>'array' or
    jsonb_array_length(p_details->'preferred_skills')>30 or
    exists(select 1 from jsonb_array_elements_text(p_details->'preferred_skills') s(value)
      where length(btrim(s.value)) not between 1 and 80)
  ) then raise exception 'Invalid preferred skills' using errcode='22023'; end if;
  foreach v_key in array array['event_organizer','event_format','event_location','project_summary','project_stage','responsibilities','meeting_schedule','attendance_requirements','eligibility_requirements','team_expectations','credit_and_ownership_terms','expense_terms','application_instructions'] loop
    if p_details ? v_key then
      v_text:=p_details->>v_key;
      if v_text is not null and length(v_text)>2000 then raise exception 'Opening detail is too long: %',v_key using errcode='22023'; end if;
    end if;
  end loop;
  if p_details ? 'hours_per_week_min' and p_details->>'hours_per_week_min' is not null and (p_details->>'hours_per_week_min')::integer<0 then raise exception 'Minimum weekly hours cannot be negative' using errcode='22023'; end if;
  if p_details ? 'hours_per_week_max' and p_details->>'hours_per_week_max' is not null and (p_details->>'hours_per_week_max')::integer<0 then raise exception 'Maximum weekly hours cannot be negative' using errcode='22023'; end if;
  if p_details ? 'hours_per_week_min' and p_details ? 'hours_per_week_max'
     and p_details->>'hours_per_week_min' is not null and p_details->>'hours_per_week_max' is not null
     and (p_details->>'hours_per_week_max')::integer<(p_details->>'hours_per_week_min')::integer then
    raise exception 'Maximum weekly hours must be at least the minimum' using errcode='22023';
  end if;
  if p_details ? 'event_starts_at' and p_details ? 'event_ends_at'
     and p_details->>'event_starts_at' is not null and p_details->>'event_ends_at' is not null
     and (p_details->>'event_ends_at')::timestamptz<(p_details->>'event_starts_at')::timestamptz then
    raise exception 'Event end must be after event start' using errcode='22023';
  end if;
  if p_details ? 'preparation_starts_at' and p_details ? 'preparation_ends_at'
     and p_details->>'preparation_starts_at' is not null and p_details->>'preparation_ends_at' is not null
     and (p_details->>'preparation_ends_at')::date<(p_details->>'preparation_starts_at')::date then
    raise exception 'Preparation end must be after preparation start' using errcode='22023';
  end if;
end $fn$;
revoke all on function studos_v2.validate_team_opening_details(jsonb) from public,anon,authenticated;

-- Internal patcher; callers hold the opening row lock and authorize its owner.
create or replace function studos_v2.apply_team_opening_details(p_id uuid,p_details jsonb)
returns void language plpgsql security definer set search_path = '' as $fn$
begin
  perform studos_v2.validate_team_opening_details(p_details);
  update studos_v2.team_opening_details d set
    event_url=case when p_details?'event_url' then nullif(btrim(p_details->>'event_url'),'') else d.event_url end,
    application_deadline=case when p_details?'application_deadline' then nullif(p_details->>'application_deadline','')::timestamptz else d.application_deadline end,
    event_organizer=case when p_details?'event_organizer' then nullif(btrim(p_details->>'event_organizer'),'') else d.event_organizer end,
    event_format=case when p_details?'event_format' then nullif(btrim(p_details->>'event_format'),'') else d.event_format end,
    event_location=case when p_details?'event_location' then nullif(btrim(p_details->>'event_location'),'') else d.event_location end,
    event_starts_at=case when p_details?'event_starts_at' then nullif(p_details->>'event_starts_at','')::timestamptz else d.event_starts_at end,
    event_ends_at=case when p_details?'event_ends_at' then nullif(p_details->>'event_ends_at','')::timestamptz else d.event_ends_at end,
    preparation_starts_at=case when p_details?'preparation_starts_at' then nullif(p_details->>'preparation_starts_at','')::date else d.preparation_starts_at end,
    preparation_ends_at=case when p_details?'preparation_ends_at' then nullif(p_details->>'preparation_ends_at','')::date else d.preparation_ends_at end,
    project_summary=case when p_details?'project_summary' then nullif(btrim(p_details->>'project_summary'),'') else d.project_summary end,
    project_stage=case when p_details?'project_stage' then nullif(btrim(p_details->>'project_stage'),'') else d.project_stage end,
    responsibilities=case when p_details?'responsibilities' then nullif(btrim(p_details->>'responsibilities'),'') else d.responsibilities end,
    preferred_skills=case when p_details?'preferred_skills' then coalesce(array(select jsonb_array_elements_text(p_details->'preferred_skills')),array[]::text[]) else d.preferred_skills end,
    hours_per_week_min=case when p_details?'hours_per_week_min' then nullif(p_details->>'hours_per_week_min','')::integer else d.hours_per_week_min end,
    hours_per_week_max=case when p_details?'hours_per_week_max' then nullif(p_details->>'hours_per_week_max','')::integer else d.hours_per_week_max end,
    meeting_schedule=case when p_details?'meeting_schedule' then nullif(btrim(p_details->>'meeting_schedule'),'') else d.meeting_schedule end,
    attendance_requirements=case when p_details?'attendance_requirements' then nullif(btrim(p_details->>'attendance_requirements'),'') else d.attendance_requirements end,
    eligibility_requirements=case when p_details?'eligibility_requirements' then nullif(btrim(p_details->>'eligibility_requirements'),'') else d.eligibility_requirements end,
    team_expectations=case when p_details?'team_expectations' then nullif(btrim(p_details->>'team_expectations'),'') else d.team_expectations end,
    credit_and_ownership_terms=case when p_details?'credit_and_ownership_terms' then nullif(btrim(p_details->>'credit_and_ownership_terms'),'') else d.credit_and_ownership_terms end,
    expense_terms=case when p_details?'expense_terms' then nullif(btrim(p_details->>'expense_terms'),'') else d.expense_terms end,
    application_instructions=case when p_details?'application_instructions' then nullif(btrim(p_details->>'application_instructions'),'') else d.application_instructions end
   where d.content_id=p_id and d.content_type='team_opening';
  if not found then raise exception 'Opening details unavailable' using errcode='P0001'; end if;
end $fn$;
revoke all on function studos_v2.apply_team_opening_details(uuid,jsonb) from public,anon,authenticated;

create function studos_v2.create_team_match_opening(
  p_team_id uuid,p_title text,p_description text,p_event_name text,p_role_title text,
  p_positions_available integer,p_visibility studos_v2.visibility_kind,p_skills text[],p_details jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = '' as $fn$
declare v_user uuid:=auth.uid(); v_id uuid; v_team_visibility text;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_team_id is null or p_visibility is null or p_visibility not in ('public','private')
     or length(btrim(coalesce(p_title,''))) not between 2 and 120
     or length(btrim(coalesce(p_description,''))) not between 10 and 2000
     or length(btrim(coalesce(p_event_name,''))) not between 2 and 120
     or length(btrim(coalesce(p_role_title,''))) not between 2 and 120
     or p_positions_available is null or p_positions_available not between 1 and 50
     or p_skills is null or cardinality(p_skills)>30
     or exists(select 1 from unnest(p_skills) s(value) where s.value is null or length(btrim(s.value)) not between 1 and 80)
  then raise exception 'Invalid team opening' using errcode='22023'; end if;
  perform studos_v2.validate_team_opening_details(p_details);
  select t.visibility into v_team_visibility from studos_v2.teams t where t.id=p_team_id and t.owner_id=v_user for share;
  if not found then raise exception 'Team unavailable' using errcode='P0001'; end if;
  if p_visibility='public' and v_team_visibility<>'public' then raise exception 'Public opening requires a public team' using errcode='22023'; end if;
  v_id:=studos_v2.create_content('team_opening',btrim(p_title),btrim(p_description),p_visibility,null,
    jsonb_build_object('event_name',btrim(p_event_name),'role_title',btrim(p_role_title),'positions_available',p_positions_available),null);
  perform studos_v2.bind_team_opening(v_id,p_team_id);
  update studos_v2.team_opening_details set required_skills=p_skills where content_id=v_id;
  perform studos_v2.apply_team_opening_details(v_id,p_details);
  perform studos_v2.set_content_metadata(v_id,array[]::text[],p_skills,'required');
  perform studos_v2.publish_content(v_id);
  return v_id;
end $fn$;
revoke all on function studos_v2.create_team_match_opening(uuid,text,text,text,text,integer,studos_v2.visibility_kind,text[],jsonb) from public,anon;
grant execute on function studos_v2.create_team_match_opening(uuid,text,text,text,text,integer,studos_v2.visibility_kind,text[],jsonb) to authenticated;

-- Replace the deployed basic editor contract with one atomic editor that also
-- persists the Team Match requirements. Drop the old arity to avoid PostgREST
-- overload ambiguity; repository callers are updated to pass p_details.
drop function studos_v2.update_team_opening(uuid,text,text,text,text,integer,studos_v2.visibility_kind,text[]);
create function studos_v2.update_team_opening(
  p_id uuid,p_title text,p_description text,p_event_name text,p_role_title text,
  p_positions_available integer,p_visibility studos_v2.visibility_kind,
  p_skills text[] default null,p_details jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = '' as $fn$
declare u uuid:=auth.uid(); c studos_v2.contents%rowtype; d studos_v2.team_opening_details%rowtype; v_team_visibility text;
begin
  if u is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_visibility is null or p_visibility not in ('public','private')
     or length(btrim(coalesce(p_title,''))) not between 2 and 120
     or length(btrim(coalesce(p_description,''))) not between 10 and 2000
     or length(btrim(coalesce(p_event_name,''))) not between 2 and 120
     or length(btrim(coalesce(p_role_title,''))) not between 2 and 120
     or p_positions_available is null or p_positions_available not between 1 and 50
     or (p_skills is not null and (cardinality(p_skills)>30 or exists(select 1 from unnest(p_skills) s(value) where s.value is null or length(btrim(s.value)) not between 1 and 80)))
  then raise exception 'Invalid team opening' using errcode='22023'; end if;
  perform studos_v2.validate_team_opening_details(p_details);
  select * into c from studos_v2.contents where id=p_id and content_type='team_opening'
    and author_id=u and status='published' and deleted_at is null for update;
  if not found then raise exception 'Opening unavailable or unauthorized' using errcode='42501'; end if;
  select * into d from studos_v2.team_opening_details where content_id=p_id for update;
  if not found or d.team_id is null or d.opening_status='filled' then raise exception 'Opening cannot be edited' using errcode='55000'; end if;
  if p_positions_available < (select count(*) from studos_v2.collaboration_requests where content_id=p_id and status='accepted') then
    raise exception 'Available positions cannot be less than accepted applicants' using errcode='23514';
  end if;
  select visibility into v_team_visibility from studos_v2.teams where id=d.team_id and owner_id=u for share;
  if not found then raise exception 'Team unavailable or unauthorized' using errcode='42501'; end if;
  if p_visibility='public' and v_team_visibility<>'public' then raise exception 'Public opening requires a public team' using errcode='22023'; end if;
  update studos_v2.contents set title=btrim(p_title),description=btrim(p_description),visibility=p_visibility where id=p_id;
  update studos_v2.team_opening_details set event_name=btrim(p_event_name),role_title=btrim(p_role_title),positions_available=p_positions_available where content_id=p_id;
  perform studos_v2.apply_team_opening_details(p_id,p_details);
  if p_skills is not null then
    update studos_v2.team_opening_details set required_skills=p_skills where content_id=p_id;
    perform studos_v2.set_content_metadata(p_id,array[]::text[],p_skills,'required');
  end if;
  return p_id;
end $fn$;
revoke all on function studos_v2.update_team_opening(uuid,text,text,text,text,integer,studos_v2.visibility_kind,text[],jsonb) from public,anon;
grant execute on function studos_v2.update_team_opening(uuid,text,text,text,text,integer,studos_v2.visibility_kind,text[],jsonb) to authenticated;

-- A public-team member list is public profile relationship data; private teams
-- remain visible only to their owner and existing members. Blocks hide both ways.
create or replace function studos_v2.can_read_team_member(p_team_id uuid,p_member_id uuid)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select auth.uid() is not null and (
    p_member_id=auth.uid() or exists(
      select 1 from studos_v2.teams t
      where t.id=p_team_id and (
        t.visibility='public' or t.owner_id=auth.uid() or exists(
          select 1 from studos_v2.team_members viewer where viewer.team_id=t.id and viewer.user_id=auth.uid()
        )
      )
    )
  ) and not exists(
    select 1 from studos_v2.user_blocks b
    where (b.blocker_id=auth.uid() and b.blocked_id=p_member_id)
       or (b.blocker_id=p_member_id and b.blocked_id=auth.uid())
  )
$fn$;
revoke all on function studos_v2.can_read_team_member(uuid,uuid) from public,anon;
grant execute on function studos_v2.can_read_team_member(uuid,uuid) to authenticated;
drop policy if exists team_member_public_or_owner_read on studos_v2.team_members;
create policy team_member_public_or_owner_read on studos_v2.team_members for select to authenticated
using (studos_v2.can_read_team_member(team_id,user_id));

create or replace function studos_v2.check_collaboration_open(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $fn$
declare c studos_v2.contents%rowtype; t studos_v2.team_opening_details%rowtype;
begin
  select * into c from studos_v2.contents where id=p_id for update;
  if not found or c.status<>'published' or c.deleted_at is not null then raise exception 'Content unavailable'; end if;
  case c.content_type
    when 'idea' then if not exists(select 1 from studos_v2.idea_details where content_id=p_id and collaboration_open) then raise exception 'Collaboration closed'; end if;
    when 'project' then if not exists(select 1 from studos_v2.project_details where content_id=p_id and collaboration_open) then raise exception 'Collaboration closed'; end if;
    when 'help_request' then if not exists(select 1 from studos_v2.help_request_details where content_id=p_id and resolution_status in ('open','in_progress') and (deadline is null or deadline>clock_timestamp())) then raise exception 'Request closed'; end if;
    when 'team_opening' then
      select * into t from studos_v2.team_opening_details where content_id=p_id for update;
      if not found or t.team_id is null or t.opening_status<>'open'
        or (t.application_deadline is not null and t.application_deadline<=clock_timestamp())
        or not exists(select 1 from studos_v2.teams where id=t.team_id and owner_id=c.author_id)
        or (select count(*) from studos_v2.collaboration_requests where content_id=p_id and status='accepted')>=t.positions_available
      then raise exception 'Opening unavailable'; end if;
    else raise exception 'Unsupported collaboration type';
  end case;
end $fn$;

-- Remove the old arity before creating the expanded function. A single
-- PostgREST-visible function remains; old 3-argument callers use defaults.
drop function studos_v2.submit_collaboration_request(uuid,text,text);
create function studos_v2.submit_collaboration_request(
  p_id uuid,p_role text default null,p_message text default null,
  p_availability_confirmed boolean default false,p_terms_acknowledged boolean default false,
  p_applicant_evidence_url text default null
) returns uuid language plpgsql security definer set search_path = '' as $fn$
declare u uuid:=auth.uid(); c studos_v2.contents%rowtype; v_id uuid; v_evidence text;
begin
  if u is null or length(coalesce(p_role,''))>200 or length(coalesce(p_message,''))>5000
     or p_availability_confirmed is null or p_terms_acknowledged is null then
    raise exception 'Invalid request' using errcode='22023';
  end if;
  v_evidence:=nullif(btrim(p_applicant_evidence_url),'');
  if not studos_v2.is_safe_team_match_url(v_evidence) then raise exception 'Evidence URL must be a valid HTTP or HTTPS URL' using errcode='22023'; end if;
  perform studos_v2.check_collaboration_open(p_id);
  select * into c from studos_v2.contents where id=p_id;
  if c.author_id=u or not studos_v2.can_read_content(p_id) then raise exception 'Not eligible' using errcode='42501'; end if;
  if exists(select 1 from studos_v2.content_collaborators where content_id=p_id and user_id=u)
     or exists(select 1 from studos_v2.team_opening_details t join studos_v2.team_members m on m.team_id=t.team_id where t.content_id=p_id and m.user_id=u) then
    raise exception 'Already a member' using errcode='55000';
  end if;
  if c.content_type='team_opening' and (not p_availability_confirmed or not p_terms_acknowledged) then
    raise exception 'Availability confirmation and terms acknowledgment are required' using errcode='22023';
  end if;
  if c.content_type<>'team_opening' and v_evidence is not null then
    raise exception 'Evidence links are only supported for team applications' using errcode='22023';
  end if;
  insert into studos_v2.collaboration_requests(
    content_id,content_type,applicant_id,requested_role,message,
    availability_confirmed,terms_acknowledged,applicant_evidence_url
  ) values(
    p_id,c.content_type,u,nullif(btrim(p_role),''),nullif(btrim(p_message),''),
    case when c.content_type='team_opening' then p_availability_confirmed else false end,
    case when c.content_type='team_opening' then p_terms_acknowledged else false end,
    case when c.content_type='team_opening' then v_evidence else null end
  ) returning id into v_id;
  return v_id;
end $fn$;
revoke all on function studos_v2.submit_collaboration_request(uuid,text,text,boolean,boolean,text) from public,anon;
grant execute on function studos_v2.submit_collaboration_request(uuid,text,text,boolean,boolean,text) to authenticated;

create or replace function studos_v2.review_collaboration_request(p_request_id uuid,p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $fn$
declare u uuid:=auth.uid(); r studos_v2.collaboration_requests%rowtype; c studos_v2.contents%rowtype; t studos_v2.team_opening_details%rowtype;
begin
  if u is null or p_accept is null then raise exception 'Invalid request' using errcode='22023'; end if;
  select * into r from studos_v2.collaboration_requests where id=p_request_id;
  if not found then raise exception 'Request unavailable' using errcode='P0001'; end if;
  select * into c from studos_v2.contents where id=r.content_id for update;
  if not found or c.author_id is distinct from u or c.deleted_at is not null then raise exception 'Not authorized' using errcode='42501'; end if;
  select * into r from studos_v2.collaboration_requests where id=p_request_id for update;
  if r.status<>'pending' then raise exception 'Request already processed' using errcode='55000'; end if;
  if p_accept then
    perform studos_v2.check_collaboration_open(c.id);
    if exists(select 1 from studos_v2.user_blocks b where (b.blocker_id=u and b.blocked_id=r.applicant_id) or (b.blocker_id=r.applicant_id and b.blocked_id=u)) then
      raise exception 'Applicant unavailable' using errcode='42501';
    end if;
    if c.visibility='private' or (c.visibility='institution' and not exists(
      select 1 from studos_v2.institution_memberships m where m.user_id=r.applicant_id and m.institution_id=c.institution_id and m.verified_at is not null
    )) then raise exception 'Applicant no longer eligible' using errcode='42501'; end if;
    if c.content_type='team_opening' then
      select * into t from studos_v2.team_opening_details where content_id=c.id for update;
      if not found or t.team_id is null then raise exception 'Team unavailable' using errcode='P0001'; end if;
      perform 1 from studos_v2.teams where id=t.team_id and owner_id=u for share;
      if not found then raise exception 'Team unavailable' using errcode='42501'; end if;
      if exists(select 1 from studos_v2.team_members where team_id=t.team_id and user_id=r.applicant_id) then
        raise exception 'Applicant is already a team member' using errcode='23505';
      end if;
      insert into studos_v2.team_members(team_id,user_id,role)
        values(t.team_id,r.applicant_id,coalesce(nullif(btrim(r.requested_role),''),'member'));
    else
      insert into studos_v2.content_collaborators(content_id,user_id,role)
        values(c.id,r.applicant_id,coalesce(nullif(btrim(r.requested_role),''),'member'));
    end if;
  end if;
  update studos_v2.collaboration_requests set
    status=case when p_accept then 'accepted'::studos_v2.request_state else 'rejected'::studos_v2.request_state end,
    responded_at=clock_timestamp(),reviewed_by=u where id=r.id and status='pending';
  if not found then raise exception 'Request already processed' using errcode='55000'; end if;
  if p_accept and c.content_type='team_opening' then
    update studos_v2.team_opening_details d set opening_status='filled'
     where d.content_id=c.id and (select count(*) from studos_v2.collaboration_requests a where a.content_id=c.id and a.status='accepted')>=d.positions_available;
  end if;
end $fn$;

create function studos_v2.reopen_team_opening(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $fn$
declare u uuid:=auth.uid(); c studos_v2.contents%rowtype; d studos_v2.team_opening_details%rowtype; v_owner uuid;
begin
  if u is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select * into c from studos_v2.contents where id=p_id and content_type='team_opening' and author_id=u and status='published' and deleted_at is null for update;
  if not found then raise exception 'Opening unavailable or unauthorized' using errcode='42501'; end if;
  select * into d from studos_v2.team_opening_details where content_id=p_id for update;
  if not found or d.opening_status<>'closed' or d.team_id is null then raise exception 'Only a closed linked opening can be reopened' using errcode='55000'; end if;
  if d.application_deadline is not null and d.application_deadline<=clock_timestamp() then raise exception 'Application deadline has passed' using errcode='22023'; end if;
  select owner_id into v_owner from studos_v2.teams where id=d.team_id for share;
  if not found or v_owner<>u then raise exception 'Team unavailable or unauthorized' using errcode='42501'; end if;
  if (select count(*) from studos_v2.collaboration_requests r where r.content_id=p_id and r.status='accepted')>=d.positions_available then
    raise exception 'Opening has no remaining seats' using errcode='55000';
  end if;
  update studos_v2.team_opening_details set opening_status='open' where content_id=p_id;
  return p_id;
end $fn$;
revoke all on function studos_v2.reopen_team_opening(uuid) from public,anon;
grant execute on function studos_v2.reopen_team_opening(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
