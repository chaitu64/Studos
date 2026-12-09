# Home feed persistence audit

**Audit date:** 2026-12-09
**Repository status:** Not fully aligned
**Deployed database status:** User reports successful preflight and migration; not independently verified

This audit compares the Home feed's Supabase calls with the SQL files in this
directory. It does not inspect the live database. The user reports that both
the read-only preflight and compatibility migration completed successfully;
this has not been independently verified. Functional persistence still needs
to be tested in the app. No application code or existing migration was changed.

## Findings

| Home feed action | Application write/read path | Tracked migration status |
|---|---|---|
| Post like | `postService.toggleLike()` writes `post_likes` | Present in `002_studos_application.sql`; indexes, RLS, and grants are reconciled by `008_post_engagement.sql`. |
| Problem upvote | `problemInteractionService.toggleVote()` writes `problem_votes`; counts use `get_problem_engagement()` | Present in `027_problem_interactions.sql`. |
| Poll vote | `pollService.vote()` inserts into `poll_votes` | Present in `017_community_publishing.sql`. |
| Post comments | `postService` reads and writes `post_comments.body` | **Mismatch:** `002_studos_application.sql` creates `post_comments.content`; no tracked migration renames it to `body`. |
| Idea comments | `ideasService` reads and writes `idea_comments.body` | **Mismatch:** `002_studos_application.sql` creates `idea_comments.content`; no tracked migration renames it to `body`. |
| Idea Spark | `ideasService` reads and writes `idea_sparks` | **Mismatch:** `007_student_idea_live_spark_ownership.sql` references `student_idea_live_sparks`; `016_rename_student_public_relations.sql` renames that prefix to `idea_live_sparks`, not `idea_sparks`. |
| Idea bookmark | `studentIdeaBookmarksService` reads and writes `idea_saves` | **Mismatch:** `009_secure_chat_groups_and_idea_saves.sql` creates `student_idea_live_saves`; migration 016 renames it to `idea_live_saves`. No tracked migration creates `idea_saves`. |

The post Like and problem/poll vote paths are wired to database writes in the
application. Their migrations already define the required tables, so creating
duplicate tables for these actions is not recommended. Their actual operation
still depends on the corresponding migrations being applied to the deployed
database.

The comment-column and idea-interaction relation mismatches can make the
frontend action fail even though a button is visible. The frontend reports
write errors; it should not be treated as saved when the database call fails.
The Home feed's post-like UI updates optimistically and rolls back if its
database request fails; a temporary icon/count change is not proof of a
committed write.

Migration 031 also refers to `student_idea_live_saves` after migration 016
renames that relation. The app's bookmark service uses `idea_saves` directly;
the legacy `toggle_student_idea_save` RPC should be reviewed separately if
anything still calls it.

## Read-only checks for the deployed database

Run these first in the Supabase SQL editor. They only read schema metadata.

```sql
select
  to_regclass('public.post_likes') as post_likes,
  to_regclass('public.post_comments') as post_comments,
  to_regclass('public.idea_comments') as idea_comments,
  to_regclass('public.idea_sparks') as idea_sparks,
  to_regclass('public.idea_live_sparks') as idea_live_sparks,
  to_regclass('public.student_idea_live_sparks') as student_idea_live_sparks,
  to_regclass('public.idea_saves') as idea_saves,
  to_regclass('public.idea_live_saves') as idea_live_saves,
  to_regclass('public.student_idea_live_saves') as student_idea_live_saves,
  to_regclass('public.problem_votes') as problem_votes,
  to_regclass('public.poll_votes') as poll_votes;

select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in ('post_comments', 'idea_comments')
order by table_name, ordinal_position;

select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in (
    'post_likes', 'post_comments', 'idea_comments', 'idea_sparks',
    'idea_live_sparks', 'idea_saves', 'idea_live_saves',
    'problem_votes', 'poll_votes'
  )
order by tablename, policyname;
```

Compare these results with the migration history before applying anything. If
the app's expected relations and columns already exist in production, the issue
may be an RLS/grant error or a failed request rather than missing tables.

## Compatibility migration (user-reported applied)

The following PostgreSQL/Supabase SQL aligns the comment column names and the
idea Spark/bookmark relation names with the current app. It preserves rows by
renaming existing relations where possible and creates a relation only if no
known old or current name exists. It deliberately stops if both old and new
names exist, since automatically merging those tables could lose or duplicate
user data.

Before applying, compare the read-only checks with the migration history and
confirm migrations 016, 017, and 031. The user reports that the preflight and
this script ran successfully; execution and database state have **not** been
independently verified.

```sql
begin;

-- The current app uses `body`; the original schema created `content`.
-- Fail rather than guess if both columns exist or neither is present.
do $$
declare
  v_table text;
  v_has_body boolean;
  v_has_content boolean;
begin
  foreach v_table in array array['post_comments', 'idea_comments'] loop
    if to_regclass(format('public.%I', v_table)) is null then
      raise exception 'Required table public.% is missing; inspect migration history first', v_table;
    end if;

    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = v_table and column_name = 'body'
    ) into v_has_body;

    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = v_table and column_name = 'content'
    ) into v_has_content;

    if v_has_content and not v_has_body then
      execute format('alter table public.%I rename column content to body', v_table);
    elsif v_has_content and v_has_body then
      raise exception 'Both content and body exist on public.%; reconcile values before migrating', v_table;
    elsif not v_has_body then
      raise exception 'Neither content nor body exists on public.%; inspect the table before migrating', v_table;
    end if;
  end loop;
end
$$;

-- Normalize legacy idea interaction names to the names used by the app.
-- Do not merge if both a legacy and current relation exist.
do $$
declare
  item record;
  has_target boolean;
  has_live boolean;
  has_student_live boolean;
begin
  for item in
    select * from (values
      ('idea_sparks', 'idea_live_sparks', 'student_idea_live_sparks'),
      ('idea_saves', 'idea_live_saves', 'student_idea_live_saves')
    ) as names(target_name, live_name, student_live_name)
  loop
    has_target := to_regclass(format('public.%I', item.target_name)) is not null;
    has_live := to_regclass(format('public.%I', item.live_name)) is not null;
    has_student_live := to_regclass(format('public.%I', item.student_live_name)) is not null;

    if has_target and (has_live or has_student_live) then
      raise exception 'Both current and legacy relations exist for %; inspect and reconcile them manually', item.target_name;
    elsif has_live and has_student_live then
      raise exception 'Both legacy relation names exist for %; inspect and reconcile them manually', item.target_name;
    elsif not has_target and has_live then
      execute format('alter table public.%I rename to %I', item.live_name, item.target_name);
    elsif not has_target and has_student_live then
      execute format('alter table public.%I rename to %I', item.student_live_name, item.target_name);
    elsif not has_target then
      execute format(
        'create table public.%I (
          idea_id uuid not null references public.ideas(id) on delete cascade,
          user_id uuid not null references auth.users(id) on delete cascade,
          created_at timestamptz not null default now(),
          primary key (idea_id, user_id)
        )',
        item.target_name
      );
    end if;
  end loop;
end
$$;

-- Ensure ON CONFLICT (idea_id, user_id) has a matching unique index without
-- adding a duplicate if a renamed legacy table already has one.
do $$
declare
  v_relation text;
begin
  foreach v_relation in array array['idea_sparks', 'idea_saves'] loop
    if not exists (
      select 1
      from pg_index i
      where i.indrelid = to_regclass(format('public.%I', v_relation))
        and i.indisunique
        and i.indisvalid
        and i.indpred is null
        and i.indexprs is null
        and i.indnkeyatts = 2
        and (
          select array_agg(a.attname::text order by k.ordinality)
          from unnest(i.indkey::smallint[]) with ordinality as k(attnum, ordinality)
          join pg_attribute a
            on a.attrelid = i.indrelid and a.attnum = k.attnum
          where k.ordinality <= i.indnkeyatts
        ) = array['idea_id', 'user_id']::text[]
    ) then
      execute format(
        'create unique index %I on public.%I (idea_id, user_id)',
        v_relation || '_idea_user_uidx',
        v_relation
      );
    end if;
  end loop;
end
$$;

alter table public.idea_sparks enable row level security;
alter table public.idea_saves enable row level security;

-- Remove known old policies; restrictive policies below also constrain any
-- other permissive legacy policies that may remain on renamed relations.
drop policy if exists student_idea_live_sparks_insert_self on public.idea_sparks;
drop policy if exists student_idea_live_sparks_delete_self on public.idea_sparks;
drop policy if exists student_idea_live_saves_select_own on public.idea_saves;
drop policy if exists student_idea_live_saves_insert_own on public.idea_saves;
drop policy if exists student_idea_live_saves_delete_own on public.idea_saves;

drop policy if exists idea_sparks_read_authenticated on public.idea_sparks;
drop policy if exists idea_sparks_read_visible on public.idea_sparks;
drop policy if exists idea_sparks_insert_self on public.idea_sparks;
drop policy if exists idea_sparks_insert_visible on public.idea_sparks;
drop policy if exists idea_sparks_delete_self on public.idea_sparks;
drop policy if exists idea_sparks_delete_owner_only on public.idea_sparks;

create policy idea_sparks_read_authenticated
  on public.idea_sparks for select to authenticated using (true);
create policy idea_sparks_read_visible
  on public.idea_sparks as restrictive for select to authenticated using (
    exists (
      select 1 from public.ideas i
      where i.id = idea_sparks.idea_id
        and (i.visibility = 'public' or i.author_id = (select auth.uid()))
    )
  );
create policy idea_sparks_insert_self
  on public.idea_sparks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy idea_sparks_insert_visible
  on public.idea_sparks as restrictive for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.ideas i
      where i.id = idea_sparks.idea_id
        and (i.visibility = 'public' or i.author_id = (select auth.uid()))
    )
  );
create policy idea_sparks_delete_self
  on public.idea_sparks for delete to authenticated
  using (user_id = (select auth.uid()));
create policy idea_sparks_delete_owner_only
  on public.idea_sparks as restrictive for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists idea_saves_read_self on public.idea_saves;
drop policy if exists idea_saves_read_visible on public.idea_saves;
drop policy if exists idea_saves_insert_self on public.idea_saves;
drop policy if exists idea_saves_insert_visible on public.idea_saves;
drop policy if exists idea_saves_delete_self on public.idea_saves;
drop policy if exists idea_saves_delete_owner_only on public.idea_saves;

create policy idea_saves_read_self
  on public.idea_saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy idea_saves_read_visible
  on public.idea_saves as restrictive for select to authenticated using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.ideas i
      where i.id = idea_saves.idea_id
        and (i.visibility = 'public' or i.author_id = (select auth.uid()))
    )
  );
create policy idea_saves_insert_self
  on public.idea_saves for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy idea_saves_insert_visible
  on public.idea_saves as restrictive for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.ideas i
      where i.id = idea_saves.idea_id
        and (i.visibility = 'public' or i.author_id = (select auth.uid()))
    )
  );
create policy idea_saves_delete_self
  on public.idea_saves for delete to authenticated
  using (user_id = (select auth.uid()));
create policy idea_saves_delete_owner_only
  on public.idea_saves as restrictive for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.idea_sparks, public.idea_saves from anon;
revoke update on table public.idea_sparks, public.idea_saves from authenticated;
grant select, insert, delete on table public.idea_sparks, public.idea_saves to authenticated;

notify pgrst, 'reload schema';
commit;
```

## After applying

Confirm the comments columns are `body`, the app-named idea relations exist,
each idea relation has a unique key on `(idea_id, user_id)`, and RLS policies
are present. Then test with a signed-in test account:

1. Like and unlike a public post; confirm one `post_likes` row appears/disappears.
2. Add and read a post comment; confirm it is stored in `post_comments.body`.
3. Add and read an idea comment; confirm it is stored in `idea_comments.body`.
4. Spark/unspark and save/unsave an idea; confirm the matching rows appear/disappear.
5. Upvote a problem and vote in a poll; confirm rows in `problem_votes` and
   `poll_votes`.

Do not test bulk actions against real user data. If a click still fails after
the schema is aligned, inspect the Supabase request's status and RLS error;
adding another table will not fix an authorization or frontend error-handling
problem.
