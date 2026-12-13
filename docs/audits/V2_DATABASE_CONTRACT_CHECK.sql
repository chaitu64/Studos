-- StudOS V2 catalog verification (read-only; run manually in Supabase SQL Editor)
-- No application RPCs are invoked. Run each SELECT separately and save results.
-- The script inspects catalog metadata only; it does not prove authenticated API behavior.

-- 1. Exposed schema settings and PostgreSQL version
SELECT version() AS postgres_version,
       current_setting('pgrst.db_schemas', true) AS postgrest_schemas,
       current_setting('pgrst.db_extra_search_path', true) AS postgrest_extra_search_path;

-- 2. V2 tables, columns, types, nullability and defaults
SELECT c.table_schema, c.table_name, c.ordinal_position, c.column_name,
       c.data_type, c.udt_name, c.is_nullable, c.column_default
FROM information_schema.columns AS c
WHERE c.table_schema = 'studos_v2'
ORDER BY c.table_name, c.ordinal_position;

-- 3. V2 constraints and definitions
SELECT n.nspname AS schema_name, r.relname AS table_name,
       con.conname, con.contype, pg_get_constraintdef(con.oid, true) AS definition
FROM pg_constraint AS con
JOIN pg_class AS r ON r.oid = con.conrelid
JOIN pg_namespace AS n ON n.oid = r.relnamespace
WHERE n.nspname = 'studos_v2'
ORDER BY r.relname, con.conname;

-- 4. V2 enum labels
SELECT n.nspname AS schema_name, t.typname AS enum_name,
       e.enumsortorder, e.enumlabel
FROM pg_type AS t
JOIN pg_namespace AS n ON n.oid = t.typnamespace
JOIN pg_enum AS e ON e.enumtypid = t.oid
WHERE n.nspname = 'studos_v2'
ORDER BY t.typname, e.enumsortorder;

-- 5. V2 routines: identity arguments, return type, security mode, search path and effective grants
SELECT n.nspname AS schema_name, p.proname,
       pg_get_function_identity_arguments(p.oid) AS identity_arguments,
       pg_get_function_result(p.oid) AS result_type,
       CASE WHEN p.prosecdef THEN 'DEFINER' ELSE 'INVOKER' END AS security_mode,
       p.proconfig AS function_settings,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
       pg_get_userbyid(p.proowner) AS owner
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'studos_v2'
ORDER BY p.proname, identity_arguments;

-- 6. RLS state, relation kind, and relation ACL
SELECT n.nspname AS schema_name, c.relname AS relation_name,
       c.relkind, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced,
       c.relacl AS relation_acl
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'studos_v2'
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
ORDER BY c.relname;

-- 7. V2 policies
SELECT schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'studos_v2'
ORDER BY tablename, policyname;

-- 8. V2 indexes
SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'studos_v2'
ORDER BY tablename, indexname;

-- 9. V2 triggers and definitions
SELECT n.nspname AS schema_name, r.relname AS table_name,
       t.tgname, pg_get_triggerdef(t.oid, true) AS definition,
       t.tgenabled
FROM pg_trigger AS t
JOIN pg_class AS r ON r.oid = t.tgrelid
JOIN pg_namespace AS n ON n.oid = r.relnamespace
WHERE n.nspname = 'studos_v2' AND NOT t.tgisinternal
ORDER BY r.relname, t.tgname;

-- 10. Storage bucket metadata and Storage policies (shared infrastructure)
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
ORDER BY id;

SELECT schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'storage'
ORDER BY tablename, policyname;

-- 11. Relevant shared public schema tables/functions: use results to check retained contracts
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type IN ('BASE TABLE', 'VIEW')
ORDER BY table_name;

SELECT n.nspname AS schema_name, p.proname,
       pg_get_function_identity_arguments(p.oid) AS identity_arguments,
       pg_get_function_result(p.oid) AS result_type,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname, identity_arguments;
