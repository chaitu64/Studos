-- Deliver reaction changes to open chat threads.
-- The guard keeps this safe to apply when the table is already published.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'studos_v2'
         and tablename = 'message_reactions'
     ) then
    execute 'alter publication supabase_realtime add table studos_v2.message_reactions';
  end if;
end;
$$;
