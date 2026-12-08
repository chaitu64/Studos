-- Stores only the student's featured public GitHub repository IDs and ordering.
-- Repository details remain sourced from the public GitHub API.
create table if not exists public.profile_featured_repositories (
  user_id uuid not null references auth.users(id) on delete restrict,
  repository_id bigint not null,
  repository_full_name text not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, repository_id)
);

alter table public.profile_featured_repositories enable row level security;

drop policy if exists "Students read own featured repositories" on public.profile_featured_repositories;
create policy "Students read own featured repositories"
  on public.profile_featured_repositories for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Students add own featured repositories" on public.profile_featured_repositories;
create policy "Students add own featured repositories"
  on public.profile_featured_repositories for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Students update own featured repositories" on public.profile_featured_repositories;
create policy "Students update own featured repositories"
  on public.profile_featured_repositories for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Students remove own featured repositories" on public.profile_featured_repositories;
create policy "Students remove own featured repositories"
  on public.profile_featured_repositories for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.profile_featured_repositories to authenticated;
