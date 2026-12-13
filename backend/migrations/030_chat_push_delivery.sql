-- Optional Android delivery. Install after 028. Text messaging works independently.
begin;
create schema if not exists studos_chat_private;
revoke all on schema studos_chat_private from public,anon,authenticated;

create table if not exists studos_chat_private.push_devices (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade
);
create index if not exists chat_push_devices_owner on studos_chat_private.push_devices(user_id);
create table if not exists studos_chat_private.push_jobs (
  message_id uuid not null references public.messages(id) on delete cascade,
  device_id uuid not null references studos_chat_private.push_devices(id) on delete cascade,
  recipient_id uuid not null,
  available_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '23 hours',
  ticket text,
  lease uuid,
  primary key(message_id,device_id)
);
create index if not exists chat_push_due on studos_chat_private.push_jobs(available_at);
-- A pre-existing relation must match the private device and job contracts.
-- Abort the transaction before replacing any functions when it does not.
do $$
begin
  if (select count(*) from information_schema.columns
      where table_schema='studos_chat_private' and table_name='push_devices'
        and ((column_name='id' and udt_name='uuid')
          or (column_name='token' and udt_name='text')
          or (column_name='user_id' and udt_name='uuid')
          or (column_name='session_id' and udt_name='uuid'))) <> 4
    or (select count(*) from information_schema.columns
      where table_schema='studos_chat_private' and table_name='push_jobs'
        and ((column_name in ('message_id','device_id','recipient_id','lease') and udt_name='uuid')
          or (column_name in ('available_at','expires_at') and udt_name='timestamptz')
          or (column_name='ticket' and udt_name='text'))) <> 7 then
    raise exception 'Existing push tables have a different column layout; review them before applying 030';
  end if;
  if not exists(select 1 from pg_constraint where conrelid='studos_chat_private.push_devices'::regclass and contype='p')
    or not exists(select 1 from pg_constraint where conrelid='studos_chat_private.push_devices'::regclass and contype='u')
    or not exists(select 1 from pg_constraint where conrelid='studos_chat_private.push_devices'::regclass
      and confrelid='auth.users'::regclass and contype='f')
    or not exists(select 1 from pg_constraint where conrelid='studos_chat_private.push_devices'::regclass
      and confrelid='auth.sessions'::regclass and contype='f')
    or not exists(select 1 from pg_constraint where conrelid='studos_chat_private.push_jobs'::regclass and contype='p')
    or not exists(select 1 from pg_constraint where conrelid='studos_chat_private.push_jobs'::regclass
      and confrelid='public.messages'::regclass and contype='f')
    or not exists(select 1 from pg_constraint where conrelid='studos_chat_private.push_jobs'::regclass
      and confrelid='studos_chat_private.push_devices'::regclass and contype='f') then
    raise exception 'Existing push tables are missing ownership or uniqueness constraints; review them before applying 030';
  end if;
end $$;
alter table studos_chat_private.push_devices enable row level security;
alter table studos_chat_private.push_jobs enable row level security;
revoke all on all tables in schema studos_chat_private from public,anon,authenticated;

create or replace function public.register_chat_device(device_token text) returns void
language plpgsql security definer set search_path='' as $$
declare sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
  if auth.uid() is null or not exists(select 1 from auth.sessions where id=sid and user_id=auth.uid()) then
    raise exception 'Current session required' using errcode='42501'; end if;
  if device_token is null or device_token !~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{8,200}\]$' then raise exception 'Invalid device token'; end if;
  insert into studos_chat_private.push_devices(token,user_id,session_id) values(device_token,auth.uid(),sid)
    on conflict(token) do update set user_id=excluded.user_id,session_id=excluded.session_id;
end $$;
revoke all on function public.register_chat_device(text) from public,anon;
grant execute on function public.register_chat_device(text) to authenticated;

create or replace function studos_chat_private.queue_chat_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into studos_chat_private.push_jobs(message_id,device_id,recipient_id)
    select new.id,d.id,d.user_id from public.conversation_members m
    join studos_chat_private.push_devices d on d.user_id=m.user_id
    where m.conversation_id=new.conversation_id and m.user_id<>new.sender_id
    and exists(select 1 from public.conversation_members s where s.conversation_id=m.conversation_id and s.user_id=new.sender_id)
    and not exists(select 1 from public.user_blocks b where (b.blocker_id,b.blocked_id)
      in ((m.user_id,new.sender_id),(new.sender_id,m.user_id)))
    on conflict do nothing;
  return new;
end $$;
do $$
begin
  if exists(select 1 from pg_trigger where tgrelid='public.messages'::regclass
      and tgname='queue_chat_push' and not tgisinternal) then
    if not exists(select 1 from pg_trigger where tgrelid='public.messages'::regclass
      and tgname='queue_chat_push' and tgfoid='studos_chat_private.queue_chat_push()'::regprocedure
      and not tgisinternal) then
      raise exception 'Existing queue_chat_push trigger uses another function';
    end if;
  else
    create trigger queue_chat_push after insert on public.messages
      for each row execute function studos_chat_private.queue_chat_push();
  end if;
end $$;

-- Each worker gets a lease. Retry/receipt processing uses the same job.
create or replace function public.claim_chat_push() returns table(message_id uuid,device_id uuid,lease uuid,
  device_token text,conversation_id uuid,recipient_id uuid,ticket text)
language plpgsql security definer set search_path='' as $$
begin
  delete from studos_chat_private.push_jobs j where j.expires_at<=now();
  return query with due as (
    select j.message_id,j.device_id,m.conversation_id,d.token from studos_chat_private.push_jobs j
    join studos_chat_private.push_devices d on d.id=j.device_id and d.user_id=j.recipient_id
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
    join public.messages m on m.id=j.message_id and m.sender_id<>j.recipient_id
    join public.conversation_members sender on sender.user_id=m.sender_id and sender.conversation_id=m.conversation_id
    join public.conversation_members receiver on receiver.user_id=j.recipient_id and receiver.conversation_id=m.conversation_id
    where j.available_at<=now()
      and (j.ticket is not null or receiver.last_read_at is null or
        (m.created_at,m.id)>(receiver.last_read_at,coalesce(receiver.last_read_message_id,'00000000-0000-0000-0000-000000000000'::uuid)))
      and not exists(select 1 from public.user_blocks b where (b.blocker_id,b.blocked_id)
        in ((m.sender_id,j.recipient_id),(j.recipient_id,m.sender_id)))
    order by j.available_at limit 50 for update of j skip locked
  ) update studos_chat_private.push_jobs j set available_at=now()+interval '5 minutes',lease=gen_random_uuid()
    from due where (j.message_id,j.device_id)=(due.message_id,due.device_id)
    returning j.message_id,j.device_id,j.lease,due.token,due.conversation_id,j.recipient_id,j.ticket;
end $$;

create or replace function public.finish_chat_push(job_message uuid,job_device uuid,job_lease uuid,outcome text,expo_ticket text default null)
returns void language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
  select j.recipient_id into recipient from studos_chat_private.push_jobs j
    where (j.message_id,j.device_id,j.lease)=(job_message,job_device,job_lease) for update;
  if not found then return; end if;
  if outcome='invalid' then delete from studos_chat_private.push_devices where id=job_device and user_id=recipient;
  elsif outcome='done' then delete from studos_chat_private.push_jobs where message_id=job_message and device_id=job_device;
  elsif outcome='ticket' and expo_ticket is not null then
    update studos_chat_private.push_jobs set ticket=expo_ticket,lease=null,available_at=now()+interval '15 minutes'
      where message_id=job_message and device_id=job_device;
  end if;
end $$;
revoke all on function public.claim_chat_push(),public.finish_chat_push(uuid,uuid,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.claim_chat_push(),public.finish_chat_push(uuid,uuid,uuid,text,text) to service_role;
notify pgrst,'reload schema';
commit;
