-- Read-only preflight for problem/help bookmark and discussion relations.
-- Run against the STUDOS project before applying migration 027.
begin read only;

select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('problems', 'help_requests', 'problem_votes', 'problem_saves', 'help_request_saves', 'problem_suggestions')
order by table_name, ordinal_position;

select tc.table_name, tc.constraint_name, tc.constraint_type,
       kcu.column_name, ccu.table_schema as foreign_schema,
       ccu.table_name as foreign_table, ccu.column_name as foreign_column
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
  on tc.constraint_name = kcu.constraint_name and tc.constraint_schema = kcu.constraint_schema
left join information_schema.constraint_column_usage ccu
  on tc.constraint_name = ccu.constraint_name and tc.constraint_schema = ccu.constraint_schema
where tc.constraint_schema = 'public'
  and tc.table_name in ('problems', 'help_requests', 'problem_votes', 'problem_saves', 'help_request_saves', 'problem_suggestions')
order by tc.table_name, tc.constraint_type, tc.constraint_name;

select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('problems', 'help_requests', 'problem_votes', 'problem_saves', 'help_request_saves', 'problem_suggestions')
order by tablename, policyname;

select c.relname as relation, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('problems', 'help_requests', 'problem_votes', 'problem_saves', 'help_request_saves', 'problem_suggestions')
order by c.relname;

select routine_name, routine_type, data_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('get_problem_engagement');

rollback;
