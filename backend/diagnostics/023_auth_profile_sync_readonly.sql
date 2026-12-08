-- Read-only audit for migration 023. No rows are changed by this script.
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name='profiles'
order by ordinal_position;

select indexname, indexdef
from pg_indexes
where schemaname='public' and tablename='profiles'
order by indexname;

select c.conname, c.contype, pg_get_constraintdef(c.oid) as definition, c.convalidated
from pg_constraint c
where c.conrelid='public.profiles'::regclass
   or c.confrelid='public.profiles'::regclass
order by c.conrelid::regclass::text, c.conname;

select t.tgname, pg_get_triggerdef(t.oid) as definition, p.oid::regprocedure as function_name, t.tgenabled
from pg_trigger t
join pg_proc p on p.oid=t.tgfoid
where not t.tgisinternal
  and (t.tgrelid='public.profiles'::regclass or t.tgrelid='auth.users'::regclass)
order by t.tgrelid::regclass::text, t.tgname;

select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where (schemaname='public' and tablename in ('profiles','profile_private'))
order by tablename, policyname;

select grantee, table_name, column_name, privilege_type
from information_schema.column_privileges
where table_schema='public' and table_name='profiles'
order by grantee, column_name, privilege_type;

select
  (select count(*) from auth.users) as auth_user_count,
  (select count(distinct auth_user_id) from public.profiles where auth_user_id is not null) as linked_profile_user_count,
  (select count(*) from auth.users u where not exists (select 1 from public.profiles p where p.auth_user_id=u.id)) as users_missing_profiles,
  (select count(*) from (select auth_user_id from public.profiles where auth_user_id is not null group by auth_user_id having count(*)<>1) d) as duplicate_auth_mappings,
  (select count(*) from public.profiles p left join auth.users u on u.id=p.auth_user_id where p.auth_user_id is not null and u.id is null) as orphan_auth_mappings;

select count(*) as phone_column_grants
from information_schema.column_privileges
where table_schema='public' and table_name='profiles' and column_name='phone_number'
  and grantee in ('PUBLIC','anon','authenticated') and privilege_type='SELECT';
