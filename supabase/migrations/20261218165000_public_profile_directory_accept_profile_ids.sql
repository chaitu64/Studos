-- Keep the public directory contract unchanged, but resolve both supported
-- profile identities used by older and newer links.
create or replace function studos_v2.get_public_profile_directory_full(p_user_ids uuid[] default null)
returns table (
  id uuid,
  auth_user_id uuid,
  first_name text,
  middle_name text,
  last_name text,
  college text,
  branch text,
  degree text,
  study_year text,
  graduation_year integer,
  bio text,
  skills text[],
  interests text[],
  avatar_url text,
  github_url text,
  linkedin_url text,
  portfolio_url text,
  open_to_teams boolean,
  onboarding_completed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.auth_user_id, p.first_name, p.middle_name, p.last_name,
    p.college, p.branch, p.degree, p.study_year, p.graduation_year,
    p.bio, p.skills, p.interests, p.avatar_url, p.github_url,
    p.linkedin_url, p.portfolio_url, p.open_to_teams, p.onboarding_completed
  from studos_v2.profiles p
  where (select auth.uid()) is not null
    and (p_user_ids is null or p.auth_user_id = any(p_user_ids) or p.id = any(p_user_ids))
    and not exists (
      select 1 from studos_v2.user_blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.auth_user_id)
         or (b.blocker_id = p.auth_user_id and b.blocked_id = (select auth.uid()))
    );
$$;

revoke all on function studos_v2.get_public_profile_directory_full(uuid[]) from public, anon;
grant execute on function studos_v2.get_public_profile_directory_full(uuid[]) to authenticated;
