-- The legacy auth trigger was still pointing at public.profile_private,
-- while the canonical private profile table lives in studos_v2.
-- Keep the trigger for compatibility, but make it target the canonical table.
create or replace function public.initialize_student_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into studos_v2.profile_private as current_profile(id, college_email)
  values (new.id, new.email)
  on conflict (id) do update
    set college_email = coalesce(current_profile.college_email, excluded.college_email);
  return new;
end;
$$;
