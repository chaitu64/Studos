-- Run in the existing STUDOS project after the 011 request architecture.
begin;
do $$
declare guard record;
begin
  for guard in select * from (values
    ('messages','messages_member_guard_011'), ('messages','messages_insert_consent_guard_011'),
    ('conversations','conversations_member_guard_011'), ('conversation_members','conversation_members_member_guard_011')
  ) g(relation, policy_name) loop
    if not exists(select 1 from pg_policies p join pg_class c on c.oid=to_regclass('public.'||guard.relation)
      where p.schemaname='public' and p.tablename=guard.relation and p.policyname=guard.policy_name
        and p.permissive='RESTRICTIVE' and c.relrowsecurity) then
      raise exception 'Review live messaging RLS before applying 028: missing %', guard.policy_name;
    end if;
  end loop;
end $$;

alter table public.conversation_members add column if not exists last_read_at timestamptz;
alter table public.conversation_members add column if not exists last_read_message_id uuid;
create index if not exists messages_chat_cursor_idx on public.messages(conversation_id,created_at desc,id desc);

create or replace function public.mark_chat_read(target_conversation uuid, through_message uuid)
returns void language plpgsql security definer set search_path='' as $$
declare stamp timestamptz;
begin
  if not public.is_chat_conversation_member_011(target_conversation) then
    raise exception 'Conversation unavailable' using errcode='42501';
  end if;
  select created_at into strict stamp from public.messages where id=through_message and conversation_id=target_conversation;
  update public.conversation_members set last_read_at=stamp,last_read_message_id=through_message
  where user_id=auth.uid() and conversation_id=target_conversation
    and (last_read_at is null or (last_read_at,coalesce(last_read_message_id,'00000000-0000-0000-0000-000000000000'::uuid)) < (stamp,through_message));
end $$;

create or replace function public.chat_inbox_activity()
returns table(conversation_id uuid, latest_text text, latest_at timestamptz, unread bigint)
language sql stable security invoker set search_path='' as $$
  select mine.conversation_id, latest.content, latest.created_at, (
    select count(*) from public.messages m where m.conversation_id=mine.conversation_id
      and m.sender_id<>auth.uid() and (mine.last_read_at is null or
        (m.created_at,m.id)>(mine.last_read_at,coalesce(mine.last_read_message_id,'00000000-0000-0000-0000-000000000000'::uuid)))
  ) from public.conversation_members mine
  left join lateral (select coalesce(m.content,m.body) as content,m.created_at from public.messages m
    where m.conversation_id=mine.conversation_id order by m.created_at desc,m.id desc limit 1) latest on true
  where mine.user_id=auth.uid();
$$;

create or replace function public.direct_chat_contact_status(target_user_id uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
  if caller is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if target_user_id=caller or not exists(select 1 from public.profiles where auth_user_id=target_user_id)
    or exists(select 1 from public.user_blocks where (blocker_id,blocked_id) in ((caller,target_user_id),(target_user_id,caller))) then return 'unavailable'; end if;
  if exists(select 1 from public.conversations where kind='direct' and direct_member_low=least(caller,target_user_id)
    and direct_member_high=greatest(caller,target_user_id)) then return 'conversation'; end if;
  if exists(select 1 from public.conversation_requests where status='pending'
    and (requester_id,recipient_id) in ((caller,target_user_id),(target_user_id,caller))) then return 'pending'; end if;
  if exists(select 1 from public.user_chat_settings where user_id=target_user_id and not allow_requests)
    or exists(select 1 from public.conversation_requests where requester_id=caller and recipient_id=target_user_id and status='declined')
    then return 'unavailable'; end if;
  return 'available';
end $$;

create or replace function public.request_direct_conversation(target_user_id uuid,request_message text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); result uuid;
begin
  if caller is null or not exists(select 1 from public.profiles where auth_user_id=caller)
    then raise exception 'Student profile required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  perform pg_advisory_xact_lock(hashtextextended(least(caller::text,target_user_id::text)||':'||greatest(caller::text,target_user_id::text),0));
  if public.direct_chat_contact_status(target_user_id)<>'available' then raise exception 'Contact unavailable'; end if;
  if length(trim(request_message))>1000 then raise exception 'Introduction too long'; end if;
  if (select count(*) from public.conversation_requests where requester_id=caller and created_at>now()-interval '24 hours')>=10
    then raise exception 'Request limit reached'; end if;
  insert into public.conversation_requests(requester_id,recipient_id,introductory_message)
    values(caller,target_user_id,nullif(trim(request_message),'')) returning id into result;
  return result;
end $$;
revoke all on function public.mark_chat_read(uuid,uuid),public.chat_inbox_activity(),public.direct_chat_contact_status(uuid),
  public.request_direct_conversation(uuid,text) from public,anon;
grant execute on function public.mark_chat_read(uuid,uuid),public.chat_inbox_activity(),public.direct_chat_contact_status(uuid),
  public.request_direct_conversation(uuid,text) to authenticated;
do $$ declare t text; begin
  foreach t in array array['messages','conversation_members','conversation_requests','conversations'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
