-- Owner-scoped write RPCs for profile_experiences. Authenticated users retain
-- SELECT-only table access; all writes run through these caller-checked RPCs.
create or replace function studos_v2.put_profile_experience(
  p_id uuid,
  p_category text,
  p_title text,
  p_organization text default null,
  p_role_title text default null,
  p_description text default null,
  p_start_date date default null,
  p_end_date date default null,
  p_credential_id text default null,
  p_credential_url text default null,
  p_visibility text default 'private'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller uuid := auth.uid();
  target_id uuid := coalesce(p_id, gen_random_uuid());
  saved_id uuid;
begin
  if caller is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_category is null
     or p_category not in ('hackathon', 'competition', 'internship', 'employment', 'course', 'certification', 'award', 'achievement', 'leadership', 'volunteering', 'workshop', 'event', 'research', 'publication', 'other')
     or p_title is null or char_length(btrim(p_title)) not between 1 and 180
     or (p_organization is not null and char_length(p_organization) > 180)
     or (p_role_title is not null and char_length(p_role_title) > 180)
     or (p_description is not null and char_length(p_description) > 5000)
     or (p_credential_id is not null and char_length(p_credential_id) > 250)
     or (p_credential_url is not null and char_length(p_credential_url) > 2048)
     or p_visibility is null or p_visibility not in ('private', 'public')
     or (p_start_date is not null and not pg_catalog.isfinite(p_start_date))
     or (p_end_date is not null and not pg_catalog.isfinite(p_end_date))
     or (p_start_date is not null and p_end_date is not null and p_end_date < p_start_date)
  then
    raise exception using errcode = '22023', message = 'Invalid experience details';
  end if;

  insert into studos_v2.profile_experiences as e
    (id, user_id, category, title, organization, role_title, description, start_date, end_date, credential_id, credential_url, visibility)
  values
    (target_id, caller, p_category, btrim(p_title), nullif(btrim(p_organization), ''), nullif(btrim(p_role_title), ''), nullif(btrim(p_description), ''), p_start_date, p_end_date, nullif(btrim(p_credential_id), ''), nullif(btrim(p_credential_url), ''), p_visibility)
  on conflict (id) do update
    set category = excluded.category,
        title = excluded.title,
        organization = excluded.organization,
        role_title = excluded.role_title,
        description = excluded.description,
        start_date = excluded.start_date,
        end_date = excluded.end_date,
        credential_id = excluded.credential_id,
        credential_url = excluded.credential_url,
        visibility = excluded.visibility,
        updated_at = pg_catalog.clock_timestamp()
    where e.user_id = caller and e.removed_at is null and e.verification_status = 'self_reported'
  returning id into saved_id;

  if saved_id is null then
    raise exception using errcode = '42501', message = 'Experience unavailable or read-only';
  end if;
  return saved_id;
end;
$function$;

create or replace function studos_v2.remove_profile_experience(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  update studos_v2.profile_experiences as e
     set removed_at = pg_catalog.clock_timestamp(), updated_at = pg_catalog.clock_timestamp()
   where e.id = p_id and e.user_id = caller and e.removed_at is null and e.verification_status = 'self_reported';
  if not found then
    raise exception using errcode = '42501', message = 'Experience unavailable or read-only';
  end if;
  return p_id;
end;
$function$;

revoke all on function studos_v2.put_profile_experience(uuid, text, text, text, text, text, date, date, text, text, text) from public, anon;
revoke all on function studos_v2.remove_profile_experience(uuid) from public, anon;
grant execute on function studos_v2.put_profile_experience(uuid, text, text, text, text, text, date, date, text, text, text) to authenticated;
grant execute on function studos_v2.remove_profile_experience(uuid) to authenticated;
