-- Add authenticated problem votes, private saves, and a public discussion thread.
-- This migration adds relations only; existing problem rows and ownership are unchanged.
begin;

create table if not exists public.problem_votes (
  problem_id uuid not null references public.problems(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (problem_id, user_id)
);

create table if not exists public.problem_saves (
  problem_id uuid not null references public.problems(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (problem_id, user_id)
);

create table if not exists public.help_request_saves (
  help_request_id uuid not null references public.help_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (help_request_id, user_id)
);

create table if not exists public.problem_suggestions (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(trim(body)) between 2 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists problem_suggestions_thread_idx
  on public.problem_suggestions(problem_id, created_at asc);

alter table public.problem_votes enable row level security;
alter table public.problem_saves enable row level security;
alter table public.help_request_saves enable row level security;
alter table public.problem_suggestions enable row level security;

drop policy if exists problem_votes_read_own on public.problem_votes;
create policy problem_votes_read_own on public.problem_votes
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists problem_votes_insert_own on public.problem_votes;
create policy problem_votes_insert_own on public.problem_votes
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists problem_votes_delete_own on public.problem_votes;
create policy problem_votes_delete_own on public.problem_votes
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists problem_saves_read_own on public.problem_saves;
create policy problem_saves_read_own on public.problem_saves
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists problem_saves_insert_own on public.problem_saves;
create policy problem_saves_insert_own on public.problem_saves
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists problem_saves_delete_own on public.problem_saves;
create policy problem_saves_delete_own on public.problem_saves
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists help_request_saves_read_own on public.help_request_saves;
create policy help_request_saves_read_own on public.help_request_saves
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists help_request_saves_insert_own on public.help_request_saves;
create policy help_request_saves_insert_own on public.help_request_saves
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists help_request_saves_delete_own on public.help_request_saves;
create policy help_request_saves_delete_own on public.help_request_saves
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists problem_suggestions_read_published on public.problem_suggestions;
create policy problem_suggestions_read_published on public.problem_suggestions
  for select to authenticated using (exists (
    select 1 from public.problems p where p.id = problem_suggestions.problem_id
  ));
drop policy if exists problem_suggestions_insert_own on public.problem_suggestions;
create policy problem_suggestions_insert_own on public.problem_suggestions
  for insert to authenticated with check (
    author_id = (select auth.uid()) and exists (
      select 1 from public.problems p where p.id = problem_suggestions.problem_id
    )
  );
drop policy if exists problem_suggestions_delete_own on public.problem_suggestions;
create policy problem_suggestions_delete_own on public.problem_suggestions
  for delete to authenticated using (author_id = (select auth.uid()));

grant select, insert, delete on public.problem_votes to authenticated;
grant select, insert, delete on public.problem_saves to authenticated;
grant select, insert, delete on public.help_request_saves to authenticated;
grant select, insert, delete on public.problem_suggestions to authenticated;
revoke all on public.problem_votes, public.problem_saves, public.help_request_saves, public.problem_suggestions from anon;

create or replace function public.get_problem_engagement(target_problem_ids uuid[])
returns table(problem_id uuid, vote_count bigint, has_upvoted boolean, is_saved boolean, suggestion_count bigint)
language sql stable security definer set search_path = public, pg_temp
as $$
  select p.id,
         (select count(*) from public.problem_votes v where v.problem_id = p.id),
         exists(select 1 from public.problem_votes v where v.problem_id = p.id and v.user_id = auth.uid()),
         exists(select 1 from public.problem_saves s where s.problem_id = p.id and s.user_id = auth.uid()),
         (select count(*) from public.problem_suggestions d where d.problem_id = p.id)
  from public.problems p
  where auth.uid() is not null and p.id = any(target_problem_ids);
$$;
revoke all on function public.get_problem_engagement(uuid[]) from public, anon;
grant execute on function public.get_problem_engagement(uuid[]) to authenticated;

notify pgrst, 'reload schema';

commit;
