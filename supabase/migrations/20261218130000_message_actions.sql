-- Message actions: edit, delete-for-me, delete-for-everyone, stars, pins,
-- likes, and emoji reactions.

alter table studos_v2.messages
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

create table if not exists studos_v2.message_user_deletions (
  message_id uuid not null references studos_v2.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  deleted_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists studos_v2.message_stars (
  message_id uuid not null references studos_v2.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists studos_v2.message_reactions (
  message_id uuid not null references studos_v2.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('like', 'heart', 'laugh', 'wow', 'sad', 'celebrate')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, reaction)
);

create table if not exists studos_v2.message_pins (
  message_id uuid not null references studos_v2.messages(id) on delete cascade,
  conversation_id uuid not null references studos_v2.conversations(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, conversation_id)
);

create index if not exists message_user_deletions_user_idx on studos_v2.message_user_deletions(user_id);
create index if not exists message_stars_user_idx on studos_v2.message_stars(user_id);
create index if not exists message_reactions_message_idx on studos_v2.message_reactions(message_id);
create index if not exists message_pins_conversation_idx on studos_v2.message_pins(conversation_id);

alter table studos_v2.message_user_deletions enable row level security;
alter table studos_v2.message_stars enable row level security;
alter table studos_v2.message_reactions enable row level security;
alter table studos_v2.message_pins enable row level security;

grant select on studos_v2.message_user_deletions, studos_v2.message_stars, studos_v2.message_reactions, studos_v2.message_pins to authenticated;

drop policy if exists message_user_deletions_read_own on studos_v2.message_user_deletions;
create policy message_user_deletions_read_own on studos_v2.message_user_deletions
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists message_stars_read_member on studos_v2.message_stars;
create policy message_stars_read_member on studos_v2.message_stars
for select to authenticated using (exists (
  select 1 from studos_v2.messages m join studos_v2.conversation_members cm on cm.conversation_id = m.conversation_id
  where m.id = message_stars.message_id and cm.user_id = (select auth.uid())
));

drop policy if exists message_reactions_read_member on studos_v2.message_reactions;
create policy message_reactions_read_member on studos_v2.message_reactions
for select to authenticated using (exists (
  select 1 from studos_v2.messages m join studos_v2.conversation_members cm on cm.conversation_id = m.conversation_id
  where m.id = message_reactions.message_id and cm.user_id = (select auth.uid())
));

drop policy if exists message_pins_read_member on studos_v2.message_pins;
create policy message_pins_read_member on studos_v2.message_pins
for select to authenticated using (exists (
  select 1 from studos_v2.conversation_members cm where cm.conversation_id = message_pins.conversation_id and cm.user_id = (select auth.uid())
));

create or replace function studos_v2.edit_message(p_message_id uuid, p_body text)
returns boolean language plpgsql security definer set search_path = pg_catalog, studos_v2 as $$
begin
  if auth.uid() is null or nullif(btrim(p_body), '') is null or length(btrim(p_body)) > 4000 then raise exception 'INVALID_MESSAGE'; end if;
  update studos_v2.messages set body = btrim(p_body), content = btrim(p_body), edited_at = now()
  where id = p_message_id and sender_id = auth.uid() and deleted_at is null;
  return found;
end;
$$;

create or replace function studos_v2.delete_message_for_everyone(p_message_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, studos_v2 as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  update studos_v2.messages set body = '[Message deleted]', content = '[Message deleted]', deleted_at = now(), edited_at = null
  where id = p_message_id and sender_id = auth.uid() and deleted_at is null;
  return found;
end;
$$;

create or replace function studos_v2.delete_message_for_me(p_message_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, studos_v2 as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists (select 1 from studos_v2.messages m join studos_v2.conversation_members cm on cm.conversation_id = m.conversation_id where m.id = p_message_id and cm.user_id = auth.uid()) then return false; end if;
  insert into studos_v2.message_user_deletions(message_id, user_id) values (p_message_id, auth.uid()) on conflict do nothing;
  return true;
end;
$$;

create or replace function studos_v2.toggle_message_star(p_message_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, studos_v2 as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists (select 1 from studos_v2.messages m join studos_v2.conversation_members cm on cm.conversation_id = m.conversation_id where m.id = p_message_id and cm.user_id = auth.uid()) then return false; end if;
  if exists (select 1 from studos_v2.message_stars where message_id = p_message_id and user_id = auth.uid()) then delete from studos_v2.message_stars where message_id = p_message_id and user_id = auth.uid(); return false; end if;
  insert into studos_v2.message_stars(message_id, user_id) values (p_message_id, auth.uid()); return true;
end;
$$;

create or replace function studos_v2.toggle_message_reaction(p_message_id uuid, p_reaction text)
returns boolean language plpgsql security definer set search_path = pg_catalog, studos_v2 as $$
begin
  if auth.uid() is null or p_reaction not in ('like', 'heart', 'laugh', 'wow', 'sad', 'celebrate') then raise exception 'INVALID_REACTION'; end if;
  if not exists (select 1 from studos_v2.messages m join studos_v2.conversation_members cm on cm.conversation_id = m.conversation_id where m.id = p_message_id and cm.user_id = auth.uid()) then return false; end if;
  if exists (select 1 from studos_v2.message_reactions where message_id = p_message_id and user_id = auth.uid() and reaction = p_reaction) then delete from studos_v2.message_reactions where message_id = p_message_id and user_id = auth.uid() and reaction = p_reaction; return false; end if;
  insert into studos_v2.message_reactions(message_id, user_id, reaction) values (p_message_id, auth.uid(), p_reaction); return true;
end;
$$;

create or replace function studos_v2.toggle_message_pin(p_message_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, studos_v2 as $$
declare conversation uuid;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select m.conversation_id into conversation from studos_v2.messages m join studos_v2.conversation_members cm on cm.conversation_id = m.conversation_id where m.id = p_message_id and cm.user_id = auth.uid();
  if conversation is null then return false; end if;
  if exists (select 1 from studos_v2.message_pins where message_id = p_message_id and conversation_id = conversation) then delete from studos_v2.message_pins where message_id = p_message_id and conversation_id = conversation; return false; end if;
  insert into studos_v2.message_pins(message_id, conversation_id, pinned_by) values (p_message_id, conversation, auth.uid()); return true;
end;
$$;

revoke all on function studos_v2.edit_message(uuid, text), studos_v2.delete_message_for_everyone(uuid), studos_v2.delete_message_for_me(uuid), studos_v2.toggle_message_star(uuid), studos_v2.toggle_message_reaction(uuid, text), studos_v2.toggle_message_pin(uuid) from public;
grant execute on function studos_v2.edit_message(uuid, text), studos_v2.delete_message_for_everyone(uuid), studos_v2.delete_message_for_me(uuid), studos_v2.toggle_message_star(uuid), studos_v2.toggle_message_reaction(uuid, text), studos_v2.toggle_message_pin(uuid) to authenticated;
