-- Restore the private messaging request workflow with authenticated RPCs.
-- The underlying chat tables intentionally remain unreadable/writable outside
-- their existing RLS contract; these functions perform the atomic transitions.

create or replace function studos_v2.get_chat_request_preference()
returns boolean
language sql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
  select coalesce(
    (select allow_requests from studos_v2.user_chat_settings where user_id = auth.uid()),
    true
  );
$$;

create or replace function studos_v2.set_chat_request_preference(p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into studos_v2.user_chat_settings(user_id, allow_requests)
  values (auth.uid(), coalesce(p_enabled, true))
  on conflict (user_id) do update
    set allow_requests = excluded.allow_requests, updated_at = now();
  return coalesce(p_enabled, true);
end;
$$;

create or replace function studos_v2.create_message_request(
  p_recipient_id uuid,
  p_introductory_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
declare
  actor_id uuid := auth.uid();
  request_id uuid;
  clean_message text := nullif(btrim(coalesce(p_introductory_message, '')), '');
begin
  if actor_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_recipient_id is null or p_recipient_id = actor_id then raise exception 'INVALID_RECIPIENT'; end if;
  if not exists (select 1 from auth.users where id = p_recipient_id) then raise exception 'RECIPIENT_NOT_FOUND'; end if;
  if exists (
    select 1 from studos_v2.user_blocks
    where (blocker_id = actor_id and blocked_id = p_recipient_id)
       or (blocker_id = p_recipient_id and blocked_id = actor_id)
  ) then raise exception 'MESSAGING_BLOCKED'; end if;
  if not coalesce((select allow_requests from studos_v2.user_chat_settings where user_id = p_recipient_id), true) then
    raise exception 'REQUESTS_DISABLED';
  end if;
  if exists (
    select 1 from studos_v2.conversations
    where kind = 'direct'
      and direct_member_low = least(actor_id, p_recipient_id)
      and direct_member_high = greatest(actor_id, p_recipient_id)
  ) then raise exception 'CONVERSATION_EXISTS'; end if;

  insert into studos_v2.conversation_requests(requester_id, recipient_id, introductory_message)
  values (actor_id, p_recipient_id, left(clean_message, 1000))
  returning id into request_id;
  return request_id;
exception
  when unique_violation then
    select id into request_id from studos_v2.conversation_requests
    where status = 'pending'
      and least(requester_id, recipient_id) = least(actor_id, p_recipient_id)
      and greatest(requester_id, recipient_id) = greatest(actor_id, p_recipient_id)
    limit 1;
    if request_id is not null then return request_id; end if;
    raise;
end;
$$;

create or replace function studos_v2.review_message_request(p_request_id uuid, p_accept boolean)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
declare
  actor_id uuid := auth.uid();
  request_row studos_v2.conversation_requests%rowtype;
  conversation_id uuid;
begin
  if actor_id is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into request_row from studos_v2.conversation_requests
  where id = p_request_id and recipient_id = actor_id and status = 'pending' for update;
  if not found then raise exception 'REQUEST_NOT_PENDING'; end if;
  if not p_accept then
    update studos_v2.conversation_requests set status = 'declined', responded_at = now() where id = p_request_id;
    return null;
  end if;
  if exists (
    select 1 from studos_v2.user_blocks
    where (blocker_id = actor_id and blocked_id = request_row.requester_id)
       or (blocker_id = request_row.requester_id and blocked_id = actor_id)
  ) then raise exception 'MESSAGING_BLOCKED'; end if;

  insert into studos_v2.conversations(kind, conversation_type, created_by, direct_member_low, direct_member_high)
  values ('direct', 'direct', actor_id, least(actor_id, request_row.requester_id), greatest(actor_id, request_row.requester_id))
  on conflict (direct_member_low, direct_member_high) do update set kind = 'direct'
  returning id into conversation_id;
  insert into studos_v2.conversation_members(conversation_id, user_id)
  values (conversation_id, actor_id), (conversation_id, request_row.requester_id)
  on conflict (conversation_id, user_id) do nothing;
  update studos_v2.conversation_requests
  set status = 'accepted', conversation_id = conversation_id, responded_at = now()
  where id = p_request_id;
  return conversation_id;
end;
$$;

create or replace function studos_v2.cancel_message_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  update studos_v2.conversation_requests
  set status = 'cancelled', responded_at = now()
  where id = p_request_id and requester_id = auth.uid() and status = 'pending';
  return found;
end;
$$;

create or replace function studos_v2.block_user(p_blocked_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_blocked_id is null or p_blocked_id = auth.uid() then raise exception 'INVALID_RECIPIENT'; end if;
  insert into studos_v2.user_blocks(blocker_id, blocked_id) values (auth.uid(), p_blocked_id)
  on conflict (blocker_id, blocked_id) do nothing;
  update studos_v2.conversation_requests
  set status = 'cancelled', responded_at = now()
  where status = 'pending'
    and ((requester_id = auth.uid() and recipient_id = p_blocked_id)
      or (requester_id = p_blocked_id and recipient_id = auth.uid()));
  return true;
end;
$$;

create or replace function studos_v2.mark_conversation_read(p_conversation_id uuid, p_message_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  update studos_v2.conversation_members
  set last_read_at = now(), last_read_message_id = coalesce(p_message_id, last_read_message_id)
  where conversation_id = p_conversation_id and user_id = auth.uid();
  return found;
end;
$$;

revoke all on function studos_v2.get_chat_request_preference() from public;
revoke all on function studos_v2.set_chat_request_preference(boolean) from public;
revoke all on function studos_v2.create_message_request(uuid, text) from public;
revoke all on function studos_v2.review_message_request(uuid, boolean) from public;
revoke all on function studos_v2.cancel_message_request(uuid) from public;
revoke all on function studos_v2.block_user(uuid) from public;
revoke all on function studos_v2.mark_conversation_read(uuid, uuid) from public;
grant execute on function studos_v2.get_chat_request_preference() to authenticated;
grant execute on function studos_v2.set_chat_request_preference(boolean) to authenticated;
grant execute on function studos_v2.create_message_request(uuid, text) to authenticated;
grant execute on function studos_v2.review_message_request(uuid, boolean) to authenticated;
grant execute on function studos_v2.cancel_message_request(uuid) to authenticated;
grant execute on function studos_v2.block_user(uuid) to authenticated;
grant execute on function studos_v2.mark_conversation_read(uuid, uuid) to authenticated;
