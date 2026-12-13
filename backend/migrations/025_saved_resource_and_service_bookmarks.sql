-- Persistent bookmarks for Study Hub resources and student services.
-- Existing idea_saves and saved_posts tables already cover their content.
create table if not exists public.saved_resources (
  user_id uuid not null references auth.users(id) on delete cascade,
  resource_id uuid not null references public.study_resources(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, resource_id)
);
alter table public.saved_resources enable row level security;
drop policy if exists saved_resources_select_own on public.saved_resources;
create policy saved_resources_select_own on public.saved_resources for select to authenticated using (user_id = auth.uid());
drop policy if exists saved_resources_insert_own on public.saved_resources;
create policy saved_resources_insert_own on public.saved_resources for insert to authenticated with check (user_id = auth.uid());
drop policy if exists saved_resources_delete_own on public.saved_resources;
create policy saved_resources_delete_own on public.saved_resources for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.saved_resources to authenticated;

create table if not exists public.service_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, service_id)
);
alter table public.service_saves enable row level security;
drop policy if exists service_saves_select_own on public.service_saves;
create policy service_saves_select_own on public.service_saves for select to authenticated using (user_id = auth.uid());
drop policy if exists service_saves_insert_own on public.service_saves;
create policy service_saves_insert_own on public.service_saves for insert to authenticated with check (user_id = auth.uid());
drop policy if exists service_saves_delete_own on public.service_saves;
create policy service_saves_delete_own on public.service_saves for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.service_saves to authenticated;
