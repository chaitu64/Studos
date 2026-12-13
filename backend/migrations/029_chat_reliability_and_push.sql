-- Extends the existing direct/group chat system with idempotent sends and notifications.
-- Safe to rerun after a committed deployment. Existing message rows are preserved.
begin;

do $$
begin
  if to_regclass('public.conversations') is null
     or to_regclass('public.conversation_members') is null
     or to_regclass('public.messages') is null
     or to_regclass('public.notifications') is null
     or to_regprocedure('public.is_chat_conversation_member_011(uuid)') is null
     or to_regprocedure('public.can_send_chat_message_011(uuid)') is null
     or to_regprocedure('public.mark_chat_read(uuid,uuid)') is null then
    raise exception 'Migration 029 requires the reviewed direct chat and inbox schema';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.messages'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.conversation_members'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.notifications'::regclass) then
    raise exception 'Migration 029 requires RLS to remain enabled on existing messaging tables';
  end if;
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='notifications'
      and column_name in ('recipient_id','event_type','title','body','target_path','is_read','created_at')) <> 7 then
    raise exception 'Migration 029 requires the current notification column set';
  end if;
end $$;

alter table public.messages add column if not exists client_message_id uuid;
create unique index if not exists messages_sender_client_id_029_uidx
  on public.messages(sender_id,client_message_id) where client_message_id is not null;

create or replace function public.send_chat_message_029(
  target_conversation uuid,
  message_text text,
  client_message_id uuid
) returns table(id uuid,created_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare
  caller uuid:=auth.uid();
  cleaned text:=btrim(coalesce(message_text,''));
  saved public.messages%rowtype;
begin
  if caller is null then raise exception 'Sign in to send a message' using errcode='42501'; end if;
  if target_conversation is null or client_message_id is null then raise exception 'Message request is incomplete'; end if;
  if cleaned='' or char_length(cleaned)>4000 then raise exception 'Messages must contain 1 to 4000 characters'; end if;
  if not public.is_chat_conversation_member_011(target_conversation)
     or not public.can_send_chat_message_011(target_conversation) then
    raise exception 'You cannot send messages in this conversation' using errcode='42501';
  end if;
  select m.* into saved from public.messages m
    where m.sender_id=caller and m.client_message_id=send_chat_message_029.client_message_id;
  if found then
    if saved.conversation_id<>target_conversation or saved.content<>cleaned then raise exception 'Message request key is already in use'; end if;
    return query select saved.id,saved.created_at;
    return;
  end if;
  insert into public.messages(conversation_id,sender_id,content,client_message_id)
    values(target_conversation,caller,cleaned,send_chat_message_029.client_message_id)
    on conflict do nothing
    returning * into saved;
  if not found then
    select m.* into strict saved from public.messages m
      where m.sender_id=caller and m.client_message_id=send_chat_message_029.client_message_id;
    if saved.conversation_id<>target_conversation or saved.content<>cleaned then raise exception 'Message request key is already in use'; end if;
  end if;
  return query select saved.id,saved.created_at;
end $$;
revoke all on function public.send_chat_message_029(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.send_chat_message_029(uuid,text,uuid) to authenticated;

create or replace function public.mark_chat_read(target_conversation uuid,through_message uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  caller uuid:=auth.uid();
  stamp timestamptz;
begin
  if caller is null or not public.is_chat_conversation_member_011(target_conversation) then
    raise exception 'Conversation unavailable' using errcode='42501';
  end if;
  select m.created_at into strict stamp from public.messages m
    where m.id=through_message and m.conversation_id=target_conversation;
  update public.conversation_members cm set last_read_at=stamp,last_read_message_id=through_message
    where cm.user_id=caller and cm.conversation_id=target_conversation
      and (cm.last_read_at is null or (cm.last_read_at,coalesce(cm.last_read_message_id,'00000000-0000-0000-0000-000000000000'::uuid)) < (stamp,through_message));
  update public.notifications n set is_read=true
    where n.recipient_id=caller and n.event_type='message'
      and n.target_path='/chat/'||target_conversation::text and n.is_read=false and n.created_at<=stamp;
end $$;
revoke all on function public.mark_chat_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mark_chat_read(uuid,uuid) to authenticated;

create or replace function public.notify_chat_message_029()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.notifications(recipient_id,event_type,title,body,target_path)
  select cm.user_id,'message','New message','You received a new message.','/chat/'||new.conversation_id::text
    from public.conversation_members cm
    where cm.conversation_id=new.conversation_id and cm.user_id<>new.sender_id
      and exists(select 1 from public.conversation_members sender where sender.conversation_id=cm.conversation_id and sender.user_id=new.sender_id)
      and not exists(select 1 from public.user_blocks b where (b.blocker_id,b.blocked_id) in ((cm.user_id,new.sender_id),(new.sender_id,cm.user_id)));
  return new;
end $$;
revoke all on function public.notify_chat_message_029() from public,anon,authenticated;
drop trigger if exists on_message_created_studos on public.messages;
drop trigger if exists messages_notify_participants_029 on public.messages;
create trigger messages_notify_participants_029 after insert on public.messages
  for each row execute function public.notify_chat_message_029();

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

notify pgrst,'reload schema';
commit;
