begin;

create table if not exists public.help_request_comments (
  id uuid primary key default gen_random_uuid(),
  help_request_id uuid not null references public.help_requests(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists help_request_comments_thread_idx
  on public.help_request_comments(help_request_id, created_at asc);
create index if not exists help_request_comments_author_idx
  on public.help_request_comments(author_id);

alter table public.help_request_comments enable row level security;
revoke all on table public.help_request_comments from anon;

drop policy if exists help_request_comments_read_visible
  on public.help_request_comments;
create policy help_request_comments_read_visible
  on public.help_request_comments for select to authenticated
  using (exists (
    select 1
    from public.help_requests request
    where request.id = help_request_comments.help_request_id
      and (request.visibility = 'public' or request.author_id = (select auth.uid()))
  ));

drop policy if exists help_request_comments_insert_self_visible
  on public.help_request_comments;
create policy help_request_comments_insert_self_visible
  on public.help_request_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.help_requests request
      where request.id = help_request_comments.help_request_id
        and (request.visibility = 'public' or request.author_id = (select auth.uid()))
    )
  );

drop policy if exists help_request_comments_update_own_visible
  on public.help_request_comments;
create policy help_request_comments_update_own_visible
  on public.help_request_comments for update to authenticated
  using (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.help_requests request
      where request.id = help_request_comments.help_request_id
        and (request.visibility = 'public' or request.author_id = (select auth.uid()))
    )
  )
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.help_requests request
      where request.id = help_request_comments.help_request_id
        and (request.visibility = 'public' or request.author_id = (select auth.uid()))
    )
  );

drop policy if exists help_request_comments_delete_own_visible
  on public.help_request_comments;
create policy help_request_comments_delete_own_visible
  on public.help_request_comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.help_requests request
      where request.id = help_request_comments.help_request_id
        and (request.visibility = 'public' or request.author_id = (select auth.uid()))
    )
  );

grant select, insert, update, delete
  on table public.help_request_comments to authenticated;

notify pgrst, 'reload schema';
commit;
