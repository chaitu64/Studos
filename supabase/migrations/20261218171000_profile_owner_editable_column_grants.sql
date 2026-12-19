-- Allow the authenticated owner to persist editable public profile fields.
-- RLS still requires auth_user_id = auth.uid(); private columns are excluded.
grant update (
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
  onboarding_completed
) on table studos_v2.profiles to authenticated;
