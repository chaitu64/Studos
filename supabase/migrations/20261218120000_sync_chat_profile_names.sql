-- Keep the public profile identity used by chat in sync with Supabase Auth.
-- Older accounts may have a profile row whose name columns were never filled,
-- even though Auth already contains the person's name.

update studos_v2.profiles as profile
set first_name = coalesce(
      nullif(btrim(profile.first_name), ''),
      nullif(btrim(auth_user.raw_user_meta_data ->> 'given_name'), ''),
      nullif(btrim(auth_user.raw_user_meta_data ->> 'first_name'), ''),
      nullif(btrim(auth_user.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(split_part(auth_user.email, '@', 1)), '')
    ),
    middle_name = coalesce(
      nullif(btrim(profile.middle_name), ''),
      nullif(btrim(auth_user.raw_user_meta_data ->> 'middle_name'), '')
    ),
    last_name = coalesce(
      nullif(btrim(profile.last_name), ''),
      nullif(btrim(auth_user.raw_user_meta_data ->> 'family_name'), ''),
      nullif(btrim(auth_user.raw_user_meta_data ->> 'last_name'), '')
    ),
    updated_at = now()
from auth.users as auth_user
where profile.auth_user_id = auth_user.id
  and (
    nullif(btrim(profile.first_name), '') is null
    or nullif(btrim(profile.middle_name), '') is null
    or nullif(btrim(profile.last_name), '') is null
  );

create or replace function public.sync_student_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, studos_v2
as $$
begin
  insert into studos_v2.profiles (
    auth_user_id,
    first_name,
    middle_name,
    last_name
  )
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'given_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'first_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(split_part(new.email, '@', 1)), '')
    ),
    nullif(btrim(new.raw_user_meta_data ->> 'middle_name'), ''),
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'family_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'last_name'), '')
    )
  )
  on conflict (auth_user_id) do update
  set first_name = coalesce(nullif(btrim(studos_v2.profiles.first_name), ''), excluded.first_name),
      middle_name = coalesce(nullif(btrim(studos_v2.profiles.middle_name), ''), excluded.middle_name),
      last_name = coalesce(nullif(btrim(studos_v2.profiles.last_name), ''), excluded.last_name),
      updated_at = now();

  return new;
end;
$$;

revoke all on function public.sync_student_profile_identity() from public;

drop trigger if exists studos_sync_profile_identity on auth.users;
create trigger studos_sync_profile_identity
after insert or update of raw_user_meta_data, email on auth.users
for each row execute function public.sync_student_profile_identity();
