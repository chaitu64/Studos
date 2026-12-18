-- Authenticated follow relationships for student profiles.
-- Idempotent so it can safely be applied when the live table/functions already exist.

create table if not exists studos_v2.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create index if not exists follows_following_id_idx on studos_v2.follows(following_id, created_at desc);
create index if not exists follows_follower_id_idx on studos_v2.follows(follower_id, created_at desc);

alter table studos_v2.follows enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'studos_v2' and tablename = 'follows' and policyname = 'follows_read_authenticated') then
    create policy follows_read_authenticated on studos_v2.follows
      for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'studos_v2' and tablename = 'follows' and policyname = 'follows_insert_self') then
    create policy follows_insert_self on studos_v2.follows
      for insert to authenticated with check (follower_id = auth.uid() and follower_id <> following_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'studos_v2' and tablename = 'follows' and policyname = 'follows_delete_self') then
    create policy follows_delete_self on studos_v2.follows
      for delete to authenticated using (follower_id = auth.uid());
  end if;
end
$$;

create or replace function studos_v2.get_follow_counts(p_user_id uuid)
returns table(follower_count bigint, following_count bigint, is_following boolean)
language sql
security invoker
stable
set search_path = pg_catalog, studos_v2
as $$
  select
    (select count(*) from studos_v2.follows where following_id = p_user_id),
    (select count(*) from studos_v2.follows where follower_id = p_user_id),
    exists (select 1 from studos_v2.follows where follower_id = auth.uid() and following_id = p_user_id);
$$;

create or replace function studos_v2.set_follow(p_user_id uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, studos_v2
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_user_id is null or p_user_id = actor_id then raise exception 'INVALID_RECIPIENT'; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then raise exception 'PROFILE_NOT_FOUND'; end if;

  if coalesce(p_enabled, false) then
    insert into studos_v2.follows(follower_id, following_id)
    values (actor_id, p_user_id)
    on conflict (follower_id, following_id) do nothing;
  else
    delete from studos_v2.follows
    where follower_id = actor_id and following_id = p_user_id;
  end if;
  return true;
end;
$$;

revoke all on function studos_v2.get_follow_counts(uuid) from public;
revoke all on function studos_v2.set_follow(uuid, boolean) from public;
grant execute on function studos_v2.get_follow_counts(uuid) to authenticated;
grant execute on function studos_v2.set_follow(uuid, boolean) to authenticated;
