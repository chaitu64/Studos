-- Correct the deployed V2 team-creation RPC's target relation.
-- This migration changes only create_formal_team; other legacy team RPCs are
-- listed in the repair report and need their own reviewed corrections.
create or replace function studos_v2.create_formal_team(
  p_title text,
  p_visibility text default 'public',
  p_payload jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_title is null or length(btrim(p_title)) < 3 or length(p_title) > 160 then
    raise exception 'Invalid team title';
  end if;

  if p_visibility not in ('public', 'private') then
    raise exception 'Invalid team visibility';
  end if;

  if p_payload is null
     or jsonb_typeof(p_payload) <> 'object'
     or pg_column_size(p_payload) > 16384 then
    raise exception 'Invalid team metadata';
  end if;

  insert into studos_v2.teams (owner_id, title, visibility, payload)
  values (v_user, btrim(p_title), p_visibility, p_payload)
  returning id into v_id;

  insert into studos_v2.team_members (team_id, user_id, role)
  values (v_id, v_user, 'owner');

  return v_id;
end;
$function$;

revoke all on function studos_v2.create_formal_team(text, text, jsonb) from public, anon;
grant execute on function studos_v2.create_formal_team(text, text, jsonb) to authenticated;
