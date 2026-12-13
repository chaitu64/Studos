-- Make student authored content explicitly public or private.
-- Existing data and media are retained. Private rows remain readable to their
-- owner, while restrictive RLS policies limit every other authenticated read.
begin;

do $$
declare
  item record;
  owner_expr text;
  table_oid oid;
  visibility_attnum smallint;
  check_row record;
  visibility_type text;
begin
  for item in
    select * from (values
      ('posts', 'author_id'),
      ('ideas', 'author_id'),
      ('problems', 'author_id'),
      ('help_requests', 'author_id'),
      ('services', 'provider_id'),
      ('student_services', 'provider_id'),
      ('polls', 'author_id'),
      ('study_resources', 'user_id'),
      ('projects', 'owner_id'),
      ('teams', 'owner_id'),
      ('team_openings', 'author_id')
    ) as content_table(table_name, owner_column)
  loop
    table_oid := to_regclass(format('public.%I', item.table_name));
    if table_oid is null or not exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name=item.table_name and column_name=item.owner_column
    ) then
      continue;
    end if;
    if (select relkind from pg_class where oid=table_oid) not in ('r','p') then
      continue;
    end if;

    execute format('alter table public.%I add column if not exists visibility text', item.table_name);
    select c.data_type into visibility_type
      from information_schema.columns c
      where c.table_schema='public' and c.table_name=item.table_name and c.column_name='visibility';
    if visibility_type not in ('text', 'character varying', 'character') then
      execute format('alter table public.%I alter column visibility drop default', item.table_name);
      execute format('alter table public.%I alter column visibility type text using visibility::text', item.table_name);
    end if;

    select a.attnum into visibility_attnum
      from pg_attribute a where a.attrelid=table_oid and a.attname='visibility' and not a.attisdropped;
    for check_row in
      select conname from pg_constraint
      where conrelid=table_oid and contype='c' and visibility_attnum = any(conkey)
    loop
      execute format('alter table public.%I drop constraint %I', item.table_name, check_row.conname);
    end loop;

    execute format($sql$
      update public.%I
         set visibility = case lower(coalesce(visibility::text, 'public'))
           when 'public' then 'public'
           when 'private' then 'private'
           else 'private'
         end
    $sql$, item.table_name);
    execute format('alter table public.%I alter column visibility set default %L', item.table_name, 'public');
    execute format('alter table public.%I alter column visibility set not null', item.table_name);
    execute format('alter table public.%I drop constraint if exists %I', item.table_name, item.table_name || '_visibility_allowed');
    execute format('alter table public.%I add constraint %I check (visibility in (''public'',''private''))', item.table_name, item.table_name || '_visibility_allowed');
    execute format('alter table public.%I enable row level security', item.table_name);
    execute format('revoke all on table public.%I from anon', item.table_name);

    owner_expr := format('%I = (select auth.uid())', item.owner_column);
    if item.table_name = 'posts' and exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name='posts' and column_name='user_id'
    ) then
      owner_expr := owner_expr || ' and user_id = (select auth.uid())';
    end if;

    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_read_owner_or_public', item.table_name);
    execute format('create policy %I on public.%I for select to authenticated using (visibility = ''public'' or %I = (select auth.uid()))', item.table_name || '_visibility_read_owner_or_public', item.table_name, item.owner_column);
    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_insert_owner', item.table_name);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', item.table_name || '_visibility_insert_owner', item.table_name, owner_expr);
    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_update_owner', item.table_name);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', item.table_name || '_visibility_update_owner', item.table_name, owner_expr, owner_expr);
    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_delete_owner', item.table_name);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', item.table_name || '_visibility_delete_owner', item.table_name, owner_expr);

    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_select', item.table_name);
    execute format('create policy %I on public.%I as restrictive for select to authenticated using (visibility = ''public'' or %I = (select auth.uid()))', item.table_name || '_visibility_select', item.table_name, item.owner_column);
    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_insert', item.table_name);
    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (%s)', item.table_name || '_visibility_insert', item.table_name, owner_expr);
    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_update', item.table_name);
    execute format('create policy %I on public.%I as restrictive for update to authenticated using (%s) with check (%s)', item.table_name || '_visibility_update', item.table_name, owner_expr, owner_expr);
    execute format('drop policy if exists %I on public.%I', item.table_name || '_visibility_delete', item.table_name);
    execute format('create policy %I on public.%I as restrictive for delete to authenticated using (%s)', item.table_name || '_visibility_delete', item.table_name, owner_expr);
  end loop;
end $$;

-- Related rows such as comments, votes, poll choices and team applications
-- must not disclose or permit interaction with a private parent record.
do $$
declare
  item record;
  parent_owner text;
  relation_oid oid;
  parent_oid oid;
begin
  for item in select * from (values
    ('post_likes','post_id','posts','author_id'),
    ('post_comments','post_id','posts','author_id'),
    ('saved_posts','post_id','posts','author_id'),
    ('post_collaborations','post_id','posts','author_id'),
    ('idea_votes','idea_id','ideas','author_id'),
    ('idea_comments','idea_id','ideas','author_id'),
    ('saved_ideas','idea_id','ideas','author_id'),
    ('student_idea_live_saves','idea_id','ideas','author_id'),
    ('idea_requests','idea_id','ideas','author_id'),
    ('idea_collaborators','idea_id','ideas','author_id'),
    ('problem_votes','problem_id','problems','author_id'),
    ('problem_saves','problem_id','problems','author_id'),
    ('problem_suggestions','problem_id','problems','author_id'),
    ('help_request_saves','help_request_id','help_requests','author_id'),
    ('service_saves','service_id','services','provider_id'),
    ('saved_resources','resource_id','study_resources','user_id'),
    ('resource_reports','resource_id','study_resources','user_id'),
    ('poll_options','poll_id','polls','author_id'),
    ('poll_votes','poll_id','polls','author_id'),
    ('team_members','team_id','teams','owner_id'),
    ('team_applications','team_id','teams','owner_id')
  ) as related(table_name, foreign_key, parent_table, parent_owner)
  loop
    relation_oid := to_regclass(format('public.%I', item.table_name));
    parent_oid := to_regclass(format('public.%I', item.parent_table));
    if relation_oid is null or parent_oid is null
      or not exists (select 1 from information_schema.columns where table_schema='public' and table_name=item.table_name and column_name=item.foreign_key)
      or not exists (select 1 from information_schema.columns where table_schema='public' and table_name=item.parent_table and column_name='visibility') then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', item.table_name);
    execute format('revoke all on table public.%I from anon', item.table_name);
    execute format('drop policy if exists %I on public.%I', item.table_name || '_parent_visibility_read', item.table_name);
    execute format(
      'create policy %I on public.%I as restrictive for select to authenticated using (exists (select 1 from public.%I parent where parent.id = %I and (parent.visibility = ''public'' or parent.%I = (select auth.uid()))))',
      item.table_name || '_parent_visibility_read', item.table_name, item.parent_table, item.foreign_key, item.parent_owner
    );
    execute format('drop policy if exists %I on public.%I', item.table_name || '_parent_visibility_insert', item.table_name);
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated with check (exists (select 1 from public.%I parent where parent.id = %I and (parent.visibility = ''public'' or parent.%I = (select auth.uid()))))',
      item.table_name || '_parent_visibility_insert', item.table_name, item.parent_table, item.foreign_key, item.parent_owner
    );
  end loop;
end $$;

-- This existing RPC is SECURITY DEFINER and otherwise bypasses services RLS.
create or replace function public.submit_student_contact_request(
  target_user_id uuid,
  target_service_id uuid,
  request_message text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  request_id uuid;
begin
  if caller_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if target_user_id is null or target_user_id = caller_id then raise exception 'Invalid recipient' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(request_message, ''))) < 1 or char_length(btrim(request_message)) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = target_user_id) then
    raise exception 'This provider is not linked to a contactable STUDOS account' using errcode = 'P0002';
  end if;
  if target_service_id is not null and not exists (
    select 1 from public.student_services s
    where s.id = target_service_id and s.provider_id = target_user_id and s.is_active = true and s.visibility = 'public'
  ) then raise exception 'This active service is not owned by that account' using errcode = '42501'; end if;
  insert into public.student_contact_requests(requester_id, recipient_id, service_id, message)
    values(caller_id, target_user_id, target_service_id, btrim(request_message)) returning id into request_id;
  return request_id;
end;
$$;
revoke all on function public.submit_student_contact_request(uuid, uuid, text) from public, anon;
grant execute on function public.submit_student_contact_request(uuid, uuid, text) to authenticated;

-- The poll detail RPC is SECURITY DEFINER, so it must repeat the private
-- visibility check that RLS applies to direct table reads.
drop function if exists public.create_community_poll(text, text, text[], text, timestamptz);
create function public.create_community_poll(
  poll_title text,
  poll_description text,
  option_values text[],
  poll_external_url text default null,
  poll_closes_at timestamptz default null,
  poll_visibility text default 'public'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  caller uuid := auth.uid();
  created_id uuid;
  option_value text;
  option_position integer := 0;
  normalized_options text[];
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if poll_visibility not in ('public','private') then raise exception 'Invalid visibility' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(poll_title,''))) not between 5 and 180 then raise exception 'Poll title must be 5 to 180 characters' using errcode = '22023'; end if;
  if char_length(coalesce(poll_description,'')) > 6000 then raise exception 'Poll description is too long' using errcode = '22023'; end if;
  if poll_closes_at is not null and poll_closes_at <= now() then raise exception 'Poll close time must be in the future' using errcode = '22023'; end if;
  if poll_external_url is not null and (poll_external_url !~ '^https://' or length(poll_external_url) > 2048) then raise exception 'Survey links must use HTTPS' using errcode = '22023'; end if;
  select array_agg(btrim(item.value)) into normalized_options
  from unnest(coalesce(option_values, '{}')) as item(value) where btrim(item.value) <> '';
  if poll_external_url is null and coalesce(cardinality(normalized_options),0) not between 2 and 8 then
    raise exception 'Native polls require 2 to 8 options' using errcode = '22023';
  end if;
  if poll_external_url is null and (select count(distinct lower(item.value)) from unnest(normalized_options) as item(value)) <> cardinality(normalized_options) then
    raise exception 'Poll options must be unique' using errcode = '22023';
  end if;
  insert into public.polls(author_id,title,description,external_url,closes_at,visibility)
    values(caller,btrim(poll_title),btrim(coalesce(poll_description,'')),nullif(btrim(poll_external_url),''),poll_closes_at,poll_visibility)
    returning id into created_id;
  foreach option_value in array coalesce(normalized_options,'{}') loop
    insert into public.poll_options(poll_id,option_text,position) values(created_id,option_value,option_position);
    option_position := option_position + 1;
  end loop;
  return created_id;
end;
$$;
revoke all on function public.create_community_poll(text,text,text[],text,timestamptz,text) from public, anon;
grant execute on function public.create_community_poll(text,text,text[],text,timestamptz,text) to authenticated;

create or replace function public.get_community_poll(target_poll_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  caller uuid := auth.uid();
  result jsonb;
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'id', p.id, 'author_id', p.author_id, 'title', p.title,
    'description', p.description, 'external_url', p.external_url,
    'closes_at', p.closes_at, 'created_at', p.created_at,
    'visibility', p.visibility,
    'closed', p.closes_at is not null and p.closes_at <= now(),
    'has_voted', exists(select 1 from public.poll_votes v where v.poll_id=p.id and v.user_id=caller),
    'options', coalesce(jsonb_agg(jsonb_build_object('id',o.id,'text',o.option_text,'votes',coalesce(vote_counts.total,0)) order by o.position) filter (where o.id is not null),'[]'::jsonb)
  ) into result
  from public.polls p
  left join public.poll_options o on o.poll_id=p.id
  left join lateral (select count(*)::integer as total from public.poll_votes v where v.poll_id=p.id and v.option_id=o.id) vote_counts on true
  where p.id=target_poll_id and (p.visibility='public' or p.author_id=caller)
  group by p.id;
  if result is null then raise exception 'Poll not found' using errcode = 'P0002'; end if;
  return result;
end;
$$;
revoke all on function public.get_community_poll(uuid) from public, anon;
grant execute on function public.get_community_poll(uuid) to authenticated;

-- Existing SECURITY DEFINER counters must still honor parent visibility.
-- Some deployments have not installed the optional problem-interactions tables.
-- Keep this migration applicable there, while returning real counters whenever
-- the complete interaction schema is present.
do $$
begin
  if to_regclass('public.problem_votes') is not null
     and to_regclass('public.problem_saves') is not null
     and to_regclass('public.problem_suggestions') is not null then
    execute $function$
      create or replace function public.get_problem_engagement(target_problem_ids uuid[])
      returns table(problem_id uuid, vote_count bigint, has_upvoted boolean, is_saved boolean, suggestion_count bigint)
      language sql stable security definer set search_path = public, pg_temp
      as $body$
        select p.id,
               (select count(*) from public.problem_votes v where v.problem_id = p.id),
               exists(select 1 from public.problem_votes v where v.problem_id = p.id and v.user_id = auth.uid()),
               exists(select 1 from public.problem_saves s where s.problem_id = p.id and s.user_id = auth.uid()),
               (select count(*) from public.problem_suggestions d where d.problem_id = p.id)
        from public.problems p
        where auth.uid() is not null and p.id = any(target_problem_ids)
          and (p.visibility = 'public' or p.author_id = auth.uid());
      $body$
    $function$;
  else
    execute $function$
      create or replace function public.get_problem_engagement(target_problem_ids uuid[])
      returns table(problem_id uuid, vote_count bigint, has_upvoted boolean, is_saved boolean, suggestion_count bigint)
      language sql stable security definer set search_path = public, pg_temp
      as $body$
        select p.id, 0::bigint, false, false, 0::bigint
        from public.problems p
        where auth.uid() is not null and p.id = any(target_problem_ids)
          and (p.visibility = 'public' or p.author_id = auth.uid());
      $body$
    $function$;
  end if;
  execute 'revoke all on function public.get_problem_engagement(uuid[]) from public, anon';
  execute 'grant execute on function public.get_problem_engagement(uuid[]) to authenticated';
end $$;

-- The legacy bookmark RPC bypasses RLS, so explicitly reject private ideas from
-- every caller except the idea owner.
create or replace function public.toggle_student_idea_save(target_idea_id uuid)
returns boolean
language plpgsql security definer set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  inserted_count integer;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if target_idea_id is null then raise exception 'Idea not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.ideas i where i.id = target_idea_id and (i.visibility = 'public' or i.author_id = current_user_id)) then
    raise exception 'Idea not found' using errcode = 'P0002';
  end if;
  insert into public.student_idea_live_saves(idea_id, user_id)
    values (target_idea_id, current_user_id) on conflict (idea_id, user_id) do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count = 1 then return true; end if;
  delete from public.student_idea_live_saves where idea_id = target_idea_id and user_id = current_user_id;
  return false;
end;
$$;
revoke all on function public.toggle_student_idea_save(uuid) from public, anon;
grant execute on function public.toggle_student_idea_save(uuid) to authenticated;

create or replace function public.sync_community_poll_visibility()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  poll_id_value uuid;
begin
  if auth.uid() is not null and auth.uid() <> new.author_id then
    raise exception 'Cannot change another user''s poll visibility' using errcode = '42501';
  end if;
  if coalesce(new.metadata->>'pollId','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    poll_id_value := (new.metadata->>'pollId')::uuid;
    update public.polls p set visibility = new.visibility
      where p.id = poll_id_value and p.author_id = new.author_id and p.visibility is distinct from new.visibility;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_community_poll_visibility() from public, anon, authenticated;
drop trigger if exists sync_community_poll_visibility_trigger on public.posts;
create trigger sync_community_poll_visibility_trigger
  after insert or update of visibility, metadata, author_id on public.posts
  for each row execute function public.sync_community_poll_visibility();

create or replace function public.sync_poll_feed_visibility()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and auth.uid() <> new.author_id then
    raise exception 'Cannot change another user''s poll visibility' using errcode = '42501';
  end if;
  update public.posts p set visibility = new.visibility
    where p.author_id = new.author_id
      and p.metadata->>'pollId' = new.id::text
      and p.visibility is distinct from new.visibility;
  return new;
end;
$$;
revoke all on function public.sync_poll_feed_visibility() from public, anon, authenticated;
drop trigger if exists sync_poll_feed_visibility_trigger on public.polls;
create trigger sync_poll_feed_visibility_trigger
  after update of visibility on public.polls
  for each row execute function public.sync_poll_feed_visibility();

commit;
