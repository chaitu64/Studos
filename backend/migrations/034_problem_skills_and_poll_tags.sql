begin;

alter table public.problems
  add column if not exists skills_needed text[] not null default '{}';

alter table public.polls
  add column if not exists tags text[] not null default '{}';

drop function if exists public.create_community_poll(text, text, text[], text, timestamptz, text);

create function public.create_community_poll(
  poll_title text,
  poll_description text,
  option_values text[],
  poll_external_url text default null,
  poll_closes_at timestamptz default null,
  poll_visibility text default 'public',
  poll_tags text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  caller uuid := auth.uid();
  created_id uuid;
  option_value text;
  option_position integer := 0;
  normalized_options text[];
  normalized_tags text[];
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if coalesce(poll_visibility, '') not in ('public','private') then raise exception 'Invalid visibility' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(poll_title,''))) not between 5 and 180 then raise exception 'Poll title must be 5 to 180 characters' using errcode = '22023'; end if;
  if char_length(coalesce(poll_description,'')) > 6000 then raise exception 'Poll description is too long' using errcode = '22023'; end if;
  if poll_closes_at is not null and poll_closes_at <= now() then raise exception 'Poll close time must be in the future' using errcode = '22023'; end if;
  if poll_external_url is not null and (poll_external_url !~ '^https://' or length(poll_external_url) > 2048) then raise exception 'Survey links must use HTTPS' using errcode = '22023'; end if;

  select array_agg(btrim(item.value))
    into normalized_options
    from unnest(coalesce(option_values, '{}')) as item(value)
    where btrim(item.value) <> '';
  if poll_external_url is null and coalesce(cardinality(normalized_options),0) not between 2 and 8 then
    raise exception 'Native polls require 2 to 8 options' using errcode = '22023';
  end if;
  if poll_external_url is null and (select count(distinct lower(item.value)) from unnest(normalized_options) as item(value)) <> cardinality(normalized_options) then
    raise exception 'Poll options must be unique' using errcode = '22023';
  end if;

  select coalesce(array_agg(tag order by ordinal), '{}')
    into normalized_tags
    from (
      select distinct on (lower(btrim(item.value))) btrim(item.value) as tag, item.ordinality as ordinal
      from unnest(coalesce(poll_tags, '{}')) with ordinality as item(value, ordinality)
      where btrim(item.value) <> ''
      order by lower(btrim(item.value)), item.ordinality
    ) deduplicated;
  if coalesce(cardinality(normalized_tags), 0) > 20
     or exists (select 1 from unnest(normalized_tags) as item(value) where char_length(item.value) > 48) then
    raise exception 'Poll topics must be 20 tags or fewer, each no longer than 48 characters' using errcode = '22023';
  end if;

  insert into public.polls(author_id,title,description,external_url,closes_at,visibility,tags)
    values(caller,btrim(poll_title),btrim(coalesce(poll_description,'')),nullif(btrim(poll_external_url),''),poll_closes_at,poll_visibility,normalized_tags)
    returning id into created_id;
  foreach option_value in array coalesce(normalized_options,'{}') loop
    insert into public.poll_options(poll_id,option_text,position) values(created_id,option_value,option_position);
    option_position := option_position + 1;
  end loop;
  return created_id;
end;
$$;
revoke all on function public.create_community_poll(text,text,text[],text,timestamptz,text,text[]) from public, anon;
grant execute on function public.create_community_poll(text,text,text[],text,timestamptz,text,text[]) to authenticated;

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
    'visibility', p.visibility, 'tags', p.tags,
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

commit;
