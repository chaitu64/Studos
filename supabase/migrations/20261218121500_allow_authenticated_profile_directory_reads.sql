-- Chat and public profile pages need the public identity fields. Keep the
-- private phone_number column unavailable through the Data API.

alter table studos_v2.profiles enable row level security;

revoke all on table studos_v2.profiles from anon, authenticated;
grant select (
  id,
  auth_user_id,
  first_name,
  middle_name,
  last_name,
  college,
  branch,
  degree,
  study_year,
  graduation_year,
  bio,
  skills,
  interests,
  avatar_url,
  github_url,
  linkedin_url,
  portfolio_url,
  open_to_teams,
  onboarding_completed,
  created_at,
  updated_at
) on table studos_v2.profiles to authenticated;

drop policy if exists authenticated_read_public_profile_directory on studos_v2.profiles;
create policy authenticated_read_public_profile_directory
on studos_v2.profiles
for select
to authenticated
using ((select auth.uid()) is not null);
