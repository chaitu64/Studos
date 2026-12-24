-- Private Study Hubs: small, owner-controlled study groups with shared
-- resources, discussion, tasks, and member progress.

create table if not exists studos_v2.study_hubs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'My Study Hub' check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists studos_v2.study_hub_members (
  hub_id uuid not null references studos_v2.study_hubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (hub_id, user_id)
);

create table if not exists studos_v2.study_hub_resources (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references studos_v2.study_hubs(id) on delete cascade,
  resource_id uuid not null references studos_v2.contents(id) on delete cascade,
  shared_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (hub_id, resource_id)
);

create table if not exists studos_v2.study_hub_tasks (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references studos_v2.study_hubs(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 1000),
  due_at date,
  created_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'completed', 'archived')),
  created_at timestamptz not null default now()
);

create table if not exists studos_v2.study_hub_task_progress (
  task_id uuid not null references studos_v2.study_hub_tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

create table if not exists studos_v2.study_hub_messages (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references studos_v2.study_hubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists study_hub_members_user_idx on studos_v2.study_hub_members(user_id, joined_at desc);
create index if not exists study_hub_resources_hub_idx on studos_v2.study_hub_resources(hub_id, created_at desc);
create index if not exists study_hub_tasks_hub_idx on studos_v2.study_hub_tasks(hub_id, created_at desc);
create index if not exists study_hub_messages_hub_idx on studos_v2.study_hub_messages(hub_id, created_at desc);

alter table studos_v2.study_hubs enable row level security;
alter table studos_v2.study_hub_members enable row level security;
alter table studos_v2.study_hub_resources enable row level security;
alter table studos_v2.study_hub_tasks enable row level security;
alter table studos_v2.study_hub_task_progress enable row level security;
alter table studos_v2.study_hub_messages enable row level security;

create or replace function studos_v2.is_study_hub_member(p_hub_id uuid, p_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path = studos_v2, public as $$
  select exists (select 1 from studos_v2.study_hub_members where hub_id = p_hub_id and user_id = p_user_id);
$$;

create or replace function studos_v2.is_study_hub_owner(p_hub_id uuid, p_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path = studos_v2, public as $$
  select exists (select 1 from studos_v2.study_hubs where id = p_hub_id and owner_id = p_user_id);
$$;

create policy study_hubs_member_read on studos_v2.study_hubs for select using (studos_v2.is_study_hub_member(id));
create policy study_hubs_owner_update on studos_v2.study_hubs for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy study_hub_members_member_read on studos_v2.study_hub_members for select using (studos_v2.is_study_hub_member(hub_id));
create policy study_hub_resources_member_read on studos_v2.study_hub_resources for select using (studos_v2.is_study_hub_member(hub_id));
create policy study_hub_resources_member_insert on studos_v2.study_hub_resources for insert with check (studos_v2.is_study_hub_member(hub_id) and shared_by = auth.uid());
create policy study_hub_resources_member_delete on studos_v2.study_hub_resources for delete using (shared_by = auth.uid() or studos_v2.is_study_hub_owner(hub_id));
create policy study_hub_tasks_member_read on studos_v2.study_hub_tasks for select using (studos_v2.is_study_hub_member(hub_id));
create policy study_hub_tasks_member_insert on studos_v2.study_hub_tasks for insert with check (studos_v2.is_study_hub_member(hub_id) and created_by = auth.uid());
create policy study_hub_tasks_owner_update on studos_v2.study_hub_tasks for update using (created_by = auth.uid() or studos_v2.is_study_hub_owner(hub_id));
create policy study_hub_task_progress_member_read on studos_v2.study_hub_task_progress for select using (exists (select 1 from studos_v2.study_hub_tasks t where t.id = task_id and studos_v2.is_study_hub_member(t.hub_id)));
create policy study_hub_task_progress_self_write on studos_v2.study_hub_task_progress for all using (user_id = auth.uid()) with check (user_id = auth.uid() and exists (select 1 from studos_v2.study_hub_tasks t where t.id = task_id and studos_v2.is_study_hub_member(t.hub_id)));
create policy study_hub_messages_member_read on studos_v2.study_hub_messages for select using (studos_v2.is_study_hub_member(hub_id));
create policy study_hub_messages_member_insert on studos_v2.study_hub_messages for insert with check (studos_v2.is_study_hub_member(hub_id) and user_id = auth.uid());

create or replace function studos_v2.get_or_create_study_hub(p_name text default 'My Study Hub')
returns uuid language plpgsql security definer set search_path = studos_v2, public as $$
declare hub uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into studos_v2.study_hubs(owner_id, name)
  values (auth.uid(), coalesce(nullif(btrim(p_name), ''), 'My Study Hub'))
  on conflict (owner_id) do update set updated_at = now()
  returning id into hub;
  insert into studos_v2.study_hub_members(hub_id, user_id, role)
  values (hub, auth.uid(), 'owner') on conflict do nothing;
  return hub;
end;
$$;

create or replace function studos_v2.add_study_hub_member(p_hub_id uuid, p_user_id uuid)
returns boolean language plpgsql security definer set search_path = studos_v2, public as $$
begin
  if not studos_v2.is_study_hub_owner(p_hub_id) then raise exception 'Only the hub owner can add members'; end if;
  if not exists (select 1 from studos_v2.follows f where (f.follower_id = auth.uid() and f.following_id = p_user_id) or (f.follower_id = p_user_id and f.following_id = auth.uid())) then
    raise exception 'Only people connected to the hub owner can join';
  end if;
  insert into studos_v2.study_hub_members(hub_id, user_id, role) values (p_hub_id, p_user_id, 'member') on conflict do nothing;
  return true;
end;
$$;

grant usage on schema studos_v2 to authenticated;
grant select, insert, update, delete on studos_v2.study_hubs, studos_v2.study_hub_members, studos_v2.study_hub_resources, studos_v2.study_hub_tasks, studos_v2.study_hub_task_progress, studos_v2.study_hub_messages to authenticated;
grant execute on function studos_v2.is_study_hub_member(uuid, uuid), studos_v2.is_study_hub_owner(uuid, uuid), studos_v2.get_or_create_study_hub(text), studos_v2.add_study_hub_member(uuid, uuid) to authenticated;
