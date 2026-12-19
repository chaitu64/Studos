-- Owner-controlled group chat for accepted collaborators on a V2 idea/project.
create table if not exists studos_v2.content_group_conversations (
  content_id uuid primary key references studos_v2.contents(id) on delete cascade,
  conversation_id uuid not null unique references studos_v2.conversations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table studos_v2.content_group_conversations enable row level security;
revoke all on studos_v2.content_group_conversations from anon, authenticated;
grant select on studos_v2.content_group_conversations to authenticated;

create or replace function studos_v2.open_collaboration_group(p_content_id uuid, p_content_type text)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, studos_v2, public
as $$
declare
  actor_id uuid := auth.uid();
  owner_id uuid;
  content_title text;
  group_id uuid;
begin
  if actor_id is null then raise exception 'AUTH_REQUIRED'; end if;
  select c.author_id, c.title into owner_id, content_title
  from studos_v2.contents c
  where c.id = p_content_id and c.content_type::text = p_content_type and c.deleted_at is null;
  if owner_id is null then raise exception 'CONTENT_NOT_FOUND'; end if;
  if actor_id <> owner_id and not exists (
    select 1 from studos_v2.collaboration_requests r
    where r.content_id = p_content_id and r.content_type::text = p_content_type
      and r.applicant_id = actor_id and r.status = 'accepted'
  ) then raise exception 'COLLABORATION_NOT_ACCEPTED'; end if;

  select conversation_id into group_id from studos_v2.content_group_conversations where content_id = p_content_id;
  if group_id is null and actor_id = owner_id then
    insert into studos_v2.conversations(kind, conversation_type, created_by, title)
    values ('group', 'group', actor_id, left(coalesce(content_title, 'Collaboration') || ' · collaboration', 180))
    returning id into group_id;
    insert into studos_v2.content_group_conversations(content_id, conversation_id, owner_id)
    values (p_content_id, group_id, owner_id);
  end if;
  if group_id is null then return null; end if;
  if actor_id = owner_id then
    insert into studos_v2.conversation_members(conversation_id, user_id)
    values (group_id, owner_id) on conflict (conversation_id, user_id) do nothing;
    insert into studos_v2.conversation_members(conversation_id, user_id)
    select group_id, r.applicant_id from studos_v2.collaboration_requests r
    where r.content_id = p_content_id and r.content_type::text = p_content_type and r.status = 'accepted'
    on conflict (conversation_id, user_id) do nothing;
  end if;
  if exists (select 1 from studos_v2.conversation_members where conversation_id = group_id and user_id = actor_id) then return group_id; end if;
  return null;
end;
$$;

create or replace function studos_v2.sync_accepted_collaboration_group()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, studos_v2, public
as $$
declare group_id uuid;
begin
  if new.status <> 'accepted' then return new; end if;
  select conversation_id into group_id from studos_v2.content_group_conversations where content_id = new.content_id;
  if group_id is not null then
    insert into studos_v2.conversation_members(conversation_id, user_id)
    values (group_id, new.applicant_id) on conflict (conversation_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_accepted_collaboration_group on studos_v2.collaboration_requests;
create trigger sync_accepted_collaboration_group
after insert or update of status on studos_v2.collaboration_requests
for each row execute function studos_v2.sync_accepted_collaboration_group();

revoke all on function studos_v2.open_collaboration_group(uuid, text) from public;
grant execute on function studos_v2.open_collaboration_group(uuid, text) to authenticated;
revoke all on function studos_v2.sync_accepted_collaboration_group() from public;
grant execute on function studos_v2.sync_accepted_collaboration_group() to authenticated;
