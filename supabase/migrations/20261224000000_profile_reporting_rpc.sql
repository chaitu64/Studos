-- Add authenticated reporting and blocked-account RPCs to the existing V2 schema.

do $$
declare
  required_relations text[] := array[
    'studos_v2.user_blocks',
    'studos_v2.profiles',
    'studos_v2.reports',
    'studos_v2.contents',
    'studos_v2.comments',
    'studos_v2.attachments',
    'studos_v2.tools',
    'studos_v2.tool_reviews',
    'studos_v2.problem_solutions',
    'public.profiles',
    'public.messages',
    'public.conversation_members'
  ];
  missing_relations text[];
begin
  select array_agg(relation_name order by relation_name)
  into missing_relations
  from unnest(required_relations) as required(relation_name)
  where to_regclass(relation_name) is null;

  if missing_relations is not null then
    raise exception 'Required relations are missing for profile reporting RPCs: %',
      array_to_string(missing_relations, ', ');
  end if;

  if to_regprocedure('studos_v2.can_read_content(uuid)') is null then
    raise exception 'Required function studos_v2.can_read_content(uuid) is missing';
  end if;
end;
$$;

create or replace function studos_v2.list_my_blocked_accounts()
returns table (
  blocked_id uuid,
  display_name text,
  avatar_url text,
  blocked_at timestamp with time zone
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.blocked_id,
    coalesce(nullif(concat_ws(' ', p.first_name, p.last_name), ''), 'Student'),
    p.avatar_url,
    b.created_at
  from studos_v2.user_blocks as b
  left join studos_v2.profiles as p on p.auth_user_id = b.blocked_id
  where b.blocker_id = auth.uid()
    and auth.uid() is not null
$$;

create or replace function studos_v2.unblock_user(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  delete from studos_v2.user_blocks
  where blocker_id = auth.uid()
    and blocked_id = p_user_id;

  return found;
end;
$$;

create or replace function studos_v2.submit_report(
  p_target_type text,
  p_target_id uuid,
  p_reason text,
  p_details text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean := false;
  report_id uuid;
begin
  if auth.uid() is null
     or p_target_id is null
     or p_reason is null
     or length(btrim(p_reason)) not between 1 and 200
     or length(coalesce(p_details, '')) > 5000 then
    raise exception 'Invalid report';
  end if;

  case p_target_type
    when 'content' then
      allowed := studos_v2.can_read_content(p_target_id);
    when 'user' then
      select exists (
        select 1
        from public.profiles
        where auth_user_id = p_target_id
          and auth_user_id <> auth.uid()
      ) into allowed;
    when 'comment' then
      select exists (
        select 1
        from studos_v2.comments
        where id = p_target_id
          and status = 'active'
          and studos_v2.can_read_content(content_id)
      ) into allowed;
    when 'attachment' then
      select exists (
        select 1
        from studos_v2.attachments
        where id = p_target_id
          and studos_v2.can_read_content(content_id)
      ) into allowed;
    when 'message' then
      select exists (
        select 1
        from public.messages as m
        join public.conversation_members as cm on cm.conversation_id = m.conversation_id
        where m.id = p_target_id
          and cm.user_id = auth.uid()
      ) into allowed;
    when 'tool' then
      select exists (
        select 1
        from studos_v2.tools
        where id = p_target_id
          and verification_status = 'verified'
      ) into allowed;
    when 'tool_review' then
      select exists (
        select 1
        from studos_v2.tool_reviews as tr
        join studos_v2.tools as t on t.id = tr.tool_id
        where tr.id = p_target_id
          and tr.status = 'approved'
          and t.verification_status = 'verified'
      ) into allowed;
    when 'solution' then
      select exists (
        select 1
        from studos_v2.problem_solutions
        where id = p_target_id
          and status = 'active'
          and studos_v2.can_read_content(problem_id)
      ) into allowed;
    else
      raise exception 'Invalid target type';
  end case;

  if not allowed then
    raise exception 'Target unavailable';
  end if;

  insert into studos_v2.reports (
    reporter_id,
    content_id,
    reported_user_id,
    comment_id,
    attachment_id,
    message_id,
    tool_id,
    tool_review_id,
    solution_id,
    reason,
    details
  )
  values (
    auth.uid(),
    case when p_target_type = 'content' then p_target_id end,
    case when p_target_type = 'user' then p_target_id end,
    case when p_target_type = 'comment' then p_target_id end,
    case when p_target_type = 'attachment' then p_target_id end,
    case when p_target_type = 'message' then p_target_id end,
    case when p_target_type = 'tool' then p_target_id end,
    case when p_target_type = 'tool_review' then p_target_id end,
    case when p_target_type = 'solution' then p_target_id end,
    btrim(p_reason),
    p_details
  )
  returning id into report_id;

  return report_id;
end;
$$;

revoke all on function studos_v2.list_my_blocked_accounts() from public, anon;
revoke all on function studos_v2.unblock_user(uuid) from public, anon;
revoke all on function studos_v2.submit_report(text, uuid, text, text) from public, anon;

grant execute on function studos_v2.list_my_blocked_accounts() to authenticated;
grant execute on function studos_v2.unblock_user(uuid) to authenticated;
grant execute on function studos_v2.submit_report(text, uuid, text, text) to authenticated;
