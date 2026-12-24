-- Approval-based Study Hub invitations.

create table if not exists studos_v2.study_hub_join_requests (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references studos_v2.study_hubs(id) on delete cascade,
  invited_user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  message text not null default '' check (char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (hub_id, invited_user_id, status)
);

create index if not exists study_hub_join_requests_user_idx on studos_v2.study_hub_join_requests(invited_user_id, status, created_at desc);
alter table studos_v2.study_hub_join_requests enable row level security;

create policy study_hub_join_requests_owner_read on studos_v2.study_hub_join_requests for select using (invited_by = auth.uid() or invited_user_id = auth.uid());
create policy study_hub_join_requests_owner_insert on studos_v2.study_hub_join_requests for insert with check (invited_by = auth.uid() and studos_v2.is_study_hub_owner(hub_id));
create policy study_hub_join_requests_recipient_update on studos_v2.study_hub_join_requests for update using (invited_user_id = auth.uid()) with check (invited_user_id = auth.uid());

create or replace function studos_v2.create_study_hub_join_request(p_hub_id uuid, p_user_id uuid, p_message text default '')
returns uuid language plpgsql security definer set search_path = studos_v2, public as $$
declare request_id uuid;
begin
  if auth.uid() is null or not studos_v2.is_study_hub_owner(p_hub_id) then raise exception 'Only the hub owner can invite people'; end if;
  if p_user_id = auth.uid() then raise exception 'The hub owner is already a member'; end if;
  if exists (select 1 from studos_v2.study_hub_members where hub_id = p_hub_id and user_id = p_user_id) then return null; end if;
  update studos_v2.study_hub_join_requests set status = 'cancelled', responded_at = now()
    where hub_id = p_hub_id and invited_user_id = p_user_id and status = 'pending';
  insert into studos_v2.study_hub_join_requests(hub_id, invited_user_id, invited_by, message)
  values (p_hub_id, p_user_id, auth.uid(), coalesce(left(btrim(p_message), 500), ''))
  returning id into request_id;
  return request_id;
end;
$$;

create or replace function studos_v2.respond_study_hub_join_request(p_request_id uuid, p_accept boolean)
returns uuid language plpgsql security definer set search_path = studos_v2, public as $$
declare request_row studos_v2.study_hub_join_requests%rowtype;
begin
  select * into request_row from studos_v2.study_hub_join_requests where id = p_request_id and invited_user_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'This Study Hub request is unavailable'; end if;
  update studos_v2.study_hub_join_requests set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = p_request_id;
  if p_accept then
    insert into studos_v2.study_hub_members(hub_id, user_id, role) values (request_row.hub_id, auth.uid(), 'member') on conflict do nothing;
    return request_row.hub_id;
  end if;
  return null;
end;
$$;

grant select, insert, update on studos_v2.study_hub_join_requests to authenticated;
grant execute on function studos_v2.create_study_hub_join_request(uuid, uuid, text), studos_v2.respond_study_hub_join_request(uuid, boolean) to authenticated;
