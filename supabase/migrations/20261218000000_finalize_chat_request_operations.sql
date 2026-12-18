-- Finalize authenticated message-request transitions.
-- This replaces the earlier implementation whose conversation_id assignment
-- could resolve to the column itself instead of the newly created conversation.

create or replace function studos_v2.review_message_request(p_request_id uuid, p_accept boolean)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
declare
  actor_id uuid := auth.uid();
  request_row studos_v2.conversation_requests%rowtype;
  new_conversation_id uuid;
begin
  if actor_id is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into request_row
  from studos_v2.conversation_requests
  where id = p_request_id
    and recipient_id = actor_id
    and status = 'pending'
  for update;
  if not found then raise exception 'REQUEST_NOT_PENDING'; end if;

  if not coalesce(p_accept, false) then
    update studos_v2.conversation_requests
    set status = 'declined', responded_at = now()
    where id = p_request_id and recipient_id = actor_id and status = 'pending';
    return null;
  end if;

  if exists (
    select 1 from studos_v2.user_blocks
    where (blocker_id = actor_id and blocked_id = request_row.requester_id)
       or (blocker_id = request_row.requester_id and blocked_id = actor_id)
  ) then raise exception 'MESSAGING_BLOCKED'; end if;

  insert into studos_v2.conversations(kind, conversation_type, created_by, direct_member_low, direct_member_high)
  values ('direct', 'direct', actor_id, least(actor_id, request_row.requester_id), greatest(actor_id, request_row.requester_id))
  on conflict (direct_member_low, direct_member_high) do update
    set kind = 'direct'
  returning id into new_conversation_id;

  insert into studos_v2.conversation_members(conversation_id, user_id)
  values (new_conversation_id, actor_id), (new_conversation_id, request_row.requester_id)
  on conflict (conversation_id, user_id) do nothing;

  update studos_v2.conversation_requests AS pending_request
  set status = 'accepted', conversation_id = new_conversation_id, responded_at = now()
  where pending_request.id = p_request_id
    and pending_request.recipient_id = actor_id
    and pending_request.status = 'pending';
  if not found then raise exception 'REQUEST_NOT_PENDING'; end if;
  return new_conversation_id;
end;
$$;

revoke all on function studos_v2.review_message_request(uuid, boolean) from public;
grant execute on function studos_v2.review_message_request(uuid, boolean) to authenticated;
