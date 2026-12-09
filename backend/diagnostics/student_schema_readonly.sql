-- Read-only schema diagnostics for the consolidated STUDOS Supabase schema.
-- Run in the Supabase SQL editor as a schema-inspection role. This script
-- returns metadata and aggregate counts only; it does not alter any objects.

with target(table_name) as (
  values
    ('services'), ('ideas'), ('ideas_feed'),
    ('profiles'), ('idea_actors'), ('idea_sparks'),
    ('idea_comments'), ('idea_requests'),
    ('idea_collaborators'), ('idea_saves'),
    ('study_resources'), ('notifications')
)
select c.table_name, c.column_name, c.data_type, c.udt_name, c.is_nullable, c.column_default
from information_schema.columns c
join target t on t.table_name = c.table_name
where c.table_schema = 'public'
order by c.table_name, c.ordinal_position;

with target(table_name) as (
  values
    ('services'), ('ideas'), ('ideas_feed'),
    ('profiles'), ('idea_actors'), ('idea_sparks'),
    ('idea_comments'), ('idea_requests'),
    ('idea_collaborators'), ('idea_saves'),
    ('study_resources'), ('notifications')
)
select tc.table_name, tc.constraint_name, tc.constraint_type,
       kcu.column_name, ccu.table_schema as foreign_table_schema,
       ccu.table_name as foreign_table_name, ccu.column_name as foreign_column_name
from information_schema.table_constraints tc
join target t on t.table_name = tc.table_name
left join information_schema.key_column_usage kcu
  on kcu.constraint_schema = tc.constraint_schema
 and kcu.constraint_name = tc.constraint_name
 and kcu.table_name = tc.table_name
left join information_schema.constraint_column_usage ccu
  on ccu.constraint_schema = tc.constraint_schema
 and ccu.constraint_name = tc.constraint_name
where tc.table_schema = 'public'
order by tc.table_name, tc.constraint_type, tc.constraint_name;

with target(table_name) as (
  values
    ('services'), ('ideas'), ('ideas_feed'),
    ('profiles'), ('idea_actors'), ('idea_sparks'),
    ('idea_comments'), ('idea_requests'),
    ('idea_collaborators'), ('idea_saves'),
    ('study_resources'), ('notifications')
)
select c.relname as relation_name, c.relkind, c.relrowsecurity as rls_enabled,
       pg_get_viewdef(c.oid, true) as view_definition
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
join target t on t.table_name = c.relname
where n.nspname = 'public'
order by c.relname;

with target(table_name) as (
  values
    ('services'), ('ideas'), ('ideas_feed'),
    ('profiles'), ('idea_actors'), ('idea_sparks'),
    ('idea_comments'), ('idea_requests'),
    ('idea_collaborators'), ('idea_saves'),
    ('study_resources'), ('notifications')
)
select p.schemaname, p.tablename, p.policyname, p.permissive, p.roles,
       p.cmd, p.qual, p.with_check
from pg_policies p
join target t on t.table_name = p.tablename
where p.schemaname = 'public'
order by p.tablename, p.policyname;

with target(table_name) as (
  values
    ('services'), ('ideas'), ('ideas_feed'),
    ('profiles'), ('idea_actors'), ('idea_sparks'),
    ('idea_comments'), ('idea_requests'),
    ('idea_collaborators'), ('idea_saves'),
    ('study_resources'), ('notifications')
)
select table_schema, table_name, grantee, privilege_type
from information_schema.role_table_grants g
join target t using (table_name)
where table_schema = 'public' and grantee in ('anon', 'authenticated')
order by table_name, grantee, privilege_type;

-- Aggregate data presence. Missing relations are reported with a NULL count
-- instead of aborting the whole diagnostic. A SQL editor role may see more
-- rows than anon/authenticated; compare with PostgREST behavior for RLS.
with target(table_name) as (
  values
    ('services'), ('ideas'), ('profiles'), ('idea_actors'), ('idea_sparks'),
    ('idea_comments'), ('idea_requests'), ('idea_collaborators'), ('idea_saves'),
    ('study_resources')
)
select t.table_name,
       to_regclass(format('public.%I', t.table_name)) is not null as relation_exists,
       case
         when to_regclass(format('public.%I', t.table_name)) is null then null
         else (
           xpath(
             '/table/row/row_count/text()',
             query_to_xml(
               format('select count(*) as row_count from public.%I', t.table_name),
               false,
               false,
               ''
             )
           )
         )[1]::text::bigint
       end as row_count
from target t
order by t.table_name;
