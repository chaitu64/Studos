-- Private profile follow requests are separate from accepted follows:
-- follows remains the authoritative accepted relationship graph.
create table if not exists studos_v2.follow_requests (
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (requester_id, recipient_id),
  check (requester_id <> recipient_id)
);

create index if not exists follow_requests_inbox_idx
  on studos_v2.follow_requests(recipient_id, created_at desc) where status = 'pending';
create index if not exists follow_requests_outbox_idx
  on studos_v2.follow_requests(requester_id, created_at desc) where status = 'pending';
alter table studos_v2.follow_requests enable row level security;
revoke all on studos_v2.follow_requests from anon, authenticated;

create or replace function studos_v2.get_follow_status(p_user_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from studos_v2.follows f where f.follower_id = auth.uid() and f.following_id = p_user_id) then 'following'
    when exists (select 1 from studos_v2.follow_requests r where r.requester_id = auth.uid() and r.recipient_id = p_user_id and r.status = 'pending') then 'requested'
    else 'not_following'
  end
  where auth.uid() is not null and p_user_id is not null
    and exists (select 1 from studos_v2.profiles p where p.auth_user_id = p_user_id)
    and (p_user_id = auth.uid() or not exists (
      select 1 from studos_v2.user_blocks b where (b.blocker_id = auth.uid() and b.blocked_id = p_user_id) or (b.blocker_id = p_user_id and b.blocked_id = auth.uid())
    ));
$$;

create or replace function studos_v2.read_profile_preview(p_user_id uuid)
returns table(auth_user_id uuid, first_name text, middle_name text, last_name text, college text, branch text, degree text, avatar_url text, profile_visibility text)
language sql stable security definer set search_path = ''
as $$
  select p.auth_user_id, p.first_name, p.middle_name, p.last_name, p.college, p.branch, p.degree, p.avatar_url,
         coalesce(s.profile_visibility, 'public')
  from studos_v2.profiles p
  left join studos_v2.user_settings s on s.user_id = p.auth_user_id
  where p.auth_user_id = p_user_id and auth.uid() is not null and p_user_id <> auth.uid()
    and coalesce(s.profile_visibility, 'public') = 'private'
    and not exists (select 1 from studos_v2.user_blocks b where (b.blocker_id = auth.uid() and b.blocked_id = p_user_id) or (b.blocker_id = p_user_id and b.blocked_id = auth.uid()));
$$;

create or replace function studos_v2.set_follow(p_user_id uuid, p_enabled boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare actor_id uuid := auth.uid(); visibility text;
begin
  if actor_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_user_id is null or p_user_id = actor_id then raise exception 'INVALID_RECIPIENT'; end if;
  if not exists (select 1 from studos_v2.profiles p where p.auth_user_id = p_user_id) then raise exception 'PROFILE_NOT_FOUND'; end if;
  if exists (select 1 from studos_v2.user_blocks b where (b.blocker_id = actor_id and b.blocked_id = p_user_id) or (b.blocker_id = p_user_id and b.blocked_id = actor_id)) then raise exception 'PROFILE_NOT_AVAILABLE'; end if;

  if coalesce(p_enabled, false) then
    select coalesce(s.profile_visibility, 'public') into visibility from studos_v2.user_settings s where s.user_id = p_user_id;
    visibility := coalesce(visibility, 'public');
    if visibility = 'private' then
      insert into studos_v2.follow_requests(requester_id, recipient_id, status, created_at, updated_at)
      values (actor_id, p_user_id, 'pending', now(), now())
      on conflict (requester_id, recipient_id) do update set status = 'pending', created_at = now(), updated_at = now();
    else
      insert into studos_v2.follows(follower_id, following_id) values (actor_id, p_user_id) on conflict do nothing;
      delete from studos_v2.follow_requests where requester_id = actor_id and recipient_id = p_user_id;
    end if;
  else
    delete from studos_v2.follows where follower_id = actor_id and following_id = p_user_id;
    update studos_v2.follow_requests set status = 'cancelled', updated_at = now()
      where requester_id = actor_id and recipient_id = p_user_id and status = 'pending';
  end if;
  return true;
end;
$$;

create or replace function studos_v2.list_my_follow_requests()
returns table(requester_id uuid, first_name text, middle_name text, last_name text, college text, branch text, degree text, avatar_url text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.requester_id, p.first_name, p.middle_name, p.last_name, p.college, p.branch, p.degree, p.avatar_url, r.created_at
  from studos_v2.follow_requests r join studos_v2.profiles p on p.auth_user_id = r.requester_id
  where r.recipient_id = auth.uid() and r.status = 'pending'
    and not exists (select 1 from studos_v2.user_blocks b where (b.blocker_id = auth.uid() and b.blocked_id = r.requester_id) or (b.blocker_id = r.requester_id and b.blocked_id = auth.uid()))
  order by r.created_at desc limit 100;
$$;

create or replace function studos_v2.respond_to_follow_request(p_requester_id uuid, p_accept boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_requester_id is null or p_requester_id = auth.uid() then raise exception 'INVALID_REQUEST'; end if;
  if not exists (select 1 from studos_v2.follow_requests r where r.requester_id = p_requester_id and r.recipient_id = auth.uid() and r.status = 'pending') then raise exception 'REQUEST_NOT_FOUND'; end if;
  if exists (select 1 from studos_v2.user_blocks b where (b.blocker_id = auth.uid() and b.blocked_id = p_requester_id) or (b.blocker_id = p_requester_id and b.blocked_id = auth.uid())) then raise exception 'PROFILE_NOT_AVAILABLE'; end if;
  if p_accept then
    insert into studos_v2.follows(follower_id, following_id) values (p_requester_id, auth.uid()) on conflict do nothing;
    update studos_v2.follow_requests set status = 'accepted', updated_at = now() where requester_id = p_requester_id and recipient_id = auth.uid();
  else
    update studos_v2.follow_requests set status = 'declined', updated_at = now() where requester_id = p_requester_id and recipient_id = auth.uid();
  end if;
  return true;
end;
$$;

revoke all on function studos_v2.get_follow_status(uuid) from public;
revoke all on function studos_v2.read_profile_preview(uuid) from public;
revoke all on function studos_v2.list_my_follow_requests() from public;
revoke all on function studos_v2.respond_to_follow_request(uuid, boolean) from public;
grant execute on function studos_v2.get_follow_status(uuid) to authenticated;
grant execute on function studos_v2.read_profile_preview(uuid) to authenticated;
grant execute on function studos_v2.list_my_follow_requests() to authenticated;
grant execute on function studos_v2.respond_to_follow_request(uuid, boolean) to authenticated;
