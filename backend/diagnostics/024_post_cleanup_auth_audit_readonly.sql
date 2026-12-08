-- Read-only snapshot after an account cleanup. This does not prove whether a
-- particular earlier SQL transaction committed; compare the counts with the
-- cleanup's intended result and Supabase SQL Editor history.
begin transaction read only;

select current_database() as database_name, current_timestamp as checked_at,
       to_regclass('auth.users') as auth_users_relation,
       to_regclass('auth.identities') as auth_identities_relation,
       to_regclass('public.profiles') as profiles_relation,
       to_regclass('public.profile_private') as profile_private_relation;

do $counts$
declare relation_name text; row_count bigint;
begin
  foreach relation_name in array array['auth.users','auth.identities','public.profiles','public.profile_private'] loop
    if to_regclass(relation_name) is null then
      raise notice 'post_cleanup_count relation=% state=missing', relation_name;
    else
      execute format('select count(*) from %s', to_regclass(relation_name)) into row_count;
      raise notice 'post_cleanup_count relation=% rows=%', relation_name, row_count;
    end if;
  end loop;
end;
$counts$;

-- Auth-to-profile cardinality, orphan links, and profiles without an Auth owner.
select count(*) as auth_users_without_profile
from auth.users u
where not exists (select 1 from public.profiles p where p.auth_user_id=u.id);

select auth_user_id, count(*) as profiles_per_auth_user
from public.profiles where auth_user_id is not null
group by auth_user_id having count(*) <> 1;

select p.id as preserved_profile_id, p.auth_user_id as orphan_auth_user_id
from public.profiles p
left join auth.users u on u.id=p.auth_user_id
where p.auth_user_id is not null and u.id is null;

-- Preserve the independent profile primary key and verify Auth mapping keys.
select i.indexname, i.indexdef
from pg_indexes i where i.schemaname='public' and i.tablename='profiles'
order by i.indexname;

select c.conname, c.contype, pg_get_constraintdef(c.oid) as definition, c.convalidated
from pg_constraint c
where c.conrelid in ('public.profiles'::regclass, to_regclass('public.profile_private'))
   or c.confrelid in ('public.profiles'::regclass, to_regclass('public.profile_private'))
order by c.conrelid::regclass::text, c.conname;

-- Any NOT NULL profile columns need safe values/defaults for a signup trigger.
select column_name, data_type, column_default
from information_schema.columns
where table_schema='public' and table_name='profiles' and is_nullable='NO'
order by ordinal_position;

-- Trigger definitions and backing functions, including all Auth user triggers.
select n.nspname as schema_name, r.relname as table_name, t.tgname,
       t.tgenabled, pg_get_triggerdef(t.oid) as trigger_definition,
       p.oid::regprocedure as trigger_function,
       pg_get_functiondef(p.oid) as function_definition
from pg_trigger t
join pg_class r on r.oid=t.tgrelid
join pg_namespace n on n.oid=r.relnamespace
join pg_proc p on p.oid=t.tgfoid
where not t.tgisinternal
  and ((n.nspname='auth' and r.relname='users')
       or (n.nspname='public' and r.relname in ('profiles','profile_private')))
order by n.nspname, r.relname, t.tgname;

-- RLS and policies on profile data and retained migration archive tables.
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='public' and c.relname in ('profiles','profile_private'))
   or n.nspname='studos_migration_archive'
order by n.nspname, c.relname;

select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where (schemaname='public' and tablename in ('profiles','profile_private'))
   or schemaname='studos_migration_archive'
order by schemaname, tablename, policyname;

rollback;
