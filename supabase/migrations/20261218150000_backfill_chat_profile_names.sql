-- Ensure every existing Auth user has a public profile row for chat identity.
-- Older accounts can predate the profile initializer, so the existing sync
-- migration's UPDATE alone does not make those users visible in the directory.

with auth_identity as (
  select
    auth_user.id,
    auth_user.email,
    auth_user.raw_user_meta_data as metadata,
    nullif(btrim(coalesce(
      auth_user.raw_user_meta_data ->> 'full_name',
      auth_user.raw_user_meta_data ->> 'name'
    )), '') as full_name
  from auth.users as auth_user
),
name_parts as (
  select
    id,
    email,
    metadata,
    full_name,
    case when full_name is not null then regexp_split_to_array(full_name, '\s+') end as parts
  from auth_identity
),
profile_names as (
  select
    id,
    nullif(btrim(coalesce(
      metadata ->> 'given_name',
      metadata ->> 'first_name',
      parts[1],
      split_part(email, '@', 1)
    )), '') as first_name,
    nullif(btrim(coalesce(
      metadata ->> 'middle_name',
      case when cardinality(parts) > 2
        then array_to_string(parts[2:cardinality(parts) - 1], ' ')
      end
    )), '') as middle_name,
    nullif(btrim(coalesce(
      metadata ->> 'family_name',
      metadata ->> 'last_name',
      case when cardinality(parts) > 1 then parts[cardinality(parts)] end
    )), '') as last_name,
    email
  from name_parts
)
update studos_v2.profiles as profile
set first_name = case
      when nullif(btrim(profile.first_name), '') is null
        or profile.first_name = split_part(names.email, '@', 1)
      then coalesce(names.first_name, profile.first_name)
      else profile.first_name
    end,
    middle_name = coalesce(nullif(btrim(profile.middle_name), ''), names.middle_name),
    last_name = coalesce(nullif(btrim(profile.last_name), ''), names.last_name),
    updated_at = now()
from profile_names as names
where profile.auth_user_id = names.id
  and (
    nullif(btrim(profile.first_name), '') is null
    or profile.first_name = split_part(names.email, '@', 1)
    or nullif(btrim(profile.middle_name), '') is null
    or nullif(btrim(profile.last_name), '') is null
  );

with auth_identity as (
  select
    auth_user.id,
    auth_user.email,
    auth_user.raw_user_meta_data as metadata,
    nullif(btrim(coalesce(
      auth_user.raw_user_meta_data ->> 'full_name',
      auth_user.raw_user_meta_data ->> 'name'
    )), '') as full_name
  from auth.users as auth_user
),
name_parts as (
  select
    id,
    email,
    metadata,
    case when full_name is not null then regexp_split_to_array(full_name, '\s+') end as parts
  from auth_identity
)
insert into studos_v2.profiles (auth_user_id, first_name, middle_name, last_name)
select
  id,
  nullif(btrim(coalesce(metadata ->> 'given_name', metadata ->> 'first_name', parts[1], split_part(email, '@', 1))), ''),
  nullif(btrim(coalesce(
    metadata ->> 'middle_name',
    case when cardinality(parts) > 2 then array_to_string(parts[2:cardinality(parts) - 1], ' ') end
  )), ''),
  nullif(btrim(coalesce(
    metadata ->> 'family_name',
    metadata ->> 'last_name',
    case when cardinality(parts) > 1 then parts[cardinality(parts)] end
  )), '')
from name_parts
where exists (
  select 1 from studos_v2.conversation_members as member
  where member.user_id = name_parts.id
)
and not exists (
  select 1 from studos_v2.profiles as profile
  where profile.auth_user_id = name_parts.id
)
on conflict (auth_user_id) do nothing;

create or replace function public.sync_student_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, studos_v2
as $$
declare
  full_name text;
  name_parts text[];
begin
  full_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), '');
  name_parts := case when full_name is not null then regexp_split_to_array(full_name, '\s+') end;

  insert into studos_v2.profiles (
    auth_user_id,
    first_name,
    middle_name,
    last_name
  )
  values (
    new.id,
    nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'given_name',
      new.raw_user_meta_data ->> 'first_name',
      name_parts[1],
      split_part(new.email, '@', 1)
    )), ''),
    nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'middle_name',
      case when cardinality(name_parts) > 2
        then array_to_string(name_parts[2:cardinality(name_parts) - 1], ' ')
      end
    )), ''),
    nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'family_name',
      new.raw_user_meta_data ->> 'last_name',
      case when cardinality(name_parts) > 1 then name_parts[cardinality(name_parts)] end
    )), '')
  )
  on conflict (auth_user_id) do update
  set first_name = case
        when nullif(btrim(studos_v2.profiles.first_name), '') is null
          or studos_v2.profiles.first_name = split_part(new.email, '@', 1)
        then coalesce(excluded.first_name, studos_v2.profiles.first_name)
        else studos_v2.profiles.first_name
      end,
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
