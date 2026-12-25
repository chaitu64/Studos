-- Save public and private profile fields together, scoped to the authenticated
-- user. Private profile values are never written to the public profiles table.
create or replace function studos_v2.save_own_profile(
  p_profile jsonb,
  p_private jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, studos_v2
as $$
declare
  actor_id uuid := auth.uid();
  affected_rows integer;
begin
  if actor_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if jsonb_typeof(p_profile) is distinct from 'object'
    or jsonb_typeof(p_private) is distinct from 'object' then
    raise exception 'INVALID_PROFILE_PAYLOAD';
  end if;

  update studos_v2.profiles
  set username = nullif(p_profile ->> 'username', ''),
      first_name = p_profile ->> 'first_name',
      middle_name = p_profile ->> 'middle_name',
      last_name = p_profile ->> 'last_name',
      college = p_profile ->> 'college',
      branch = p_profile ->> 'branch',
      degree = p_profile ->> 'degree',
      study_year = p_profile ->> 'study_year',
      graduation_year = nullif(p_profile ->> 'graduation_year', '')::integer,
      bio = p_profile ->> 'bio',
      skills = array(select jsonb_array_elements_text(p_profile -> 'skills')),
      interests = array(select jsonb_array_elements_text(p_profile -> 'interests')),
      avatar_url = p_profile ->> 'avatar_url',
      github_url = p_profile ->> 'github_url',
      linkedin_url = p_profile ->> 'linkedin_url',
      portfolio_url = p_profile ->> 'portfolio_url',
      open_to_teams = (p_profile ->> 'open_to_teams')::boolean,
      onboarding_completed = (p_profile ->> 'onboarding_completed')::boolean,
      updated_at = now()
  where auth_user_id = actor_id;

  get diagnostics affected_rows = row_count;
  if affected_rows <> 1 then
    raise exception 'PROFILE_NOT_FOUND_OR_AMBIGUOUS';
  end if;

  insert into studos_v2.profile_private (
    id,
    college_email,
    date_of_birth,
    phone_number,
    updated_at
  )
  values (
    actor_id,
    nullif(p_private ->> 'college_email', ''),
    nullif(p_private ->> 'date_of_birth', '')::date,
    nullif(p_private ->> 'phone_number', ''),
    now()
  )
  on conflict (id) do update
  set college_email = excluded.college_email,
      date_of_birth = excluded.date_of_birth,
      phone_number = excluded.phone_number,
      updated_at = now();

  return true;
end;
$$;

revoke all on function studos_v2.save_own_profile(jsonb, jsonb) from public;
grant execute on function studos_v2.save_own_profile(jsonb, jsonb) to authenticated;
