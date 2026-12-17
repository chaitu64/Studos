-- The legacy auth triggers still referenced the removed public.profiles table.
-- Keep the canonical studos_v2.initialize_v2_student trigger as the sole
-- profile initializer for new auth.users rows.
drop trigger if exists studos_on_user_created on auth.users;
drop trigger if exists studos_create_canonical_profile_trigger on auth.users;
drop trigger if exists on_auth_user_created_studos on auth.users;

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
