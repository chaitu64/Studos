-- Tighten the V2 profile directory and follow graph after the profile module
-- started using the public portfolio authorization contract.

drop policy if exists authenticated_read_public_profile_directory on studos_v2.profiles;
drop policy if exists v2_profiles_read on studos_v2.profiles;

create or replace function studos_v2.can_view_profile(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select studos_profile_private.can_view_profile(p_user_id);
$$;

revoke all on function studos_v2.can_view_profile(uuid) from public;
grant execute on function studos_v2.can_view_profile(uuid) to authenticated;

drop policy if exists follows_read_authenticated on studos_v2.follows;
drop policy if exists follows_insert_self on studos_v2.follows;

create or replace function studos_v2.get_follow_counts(p_user_id uuid)
returns table(follower_count bigint, following_count bigint, is_following boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from studos_v2.follows f where f.following_id = p_user_id),
    (select count(*) from studos_v2.follows f where f.follower_id = p_user_id),
    exists (select 1 from studos_v2.follows f where f.follower_id = auth.uid() and f.following_id = p_user_id)
  where auth.uid() is not null
    and exists (select 1 from studos_v2.profiles p where p.auth_user_id = p_user_id)
    and (p_user_id = auth.uid() or studos_profile_private.can_view_profile(p_user_id));
$$;

create or replace function studos_v2.set_follow(p_user_id uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_user_id is null or p_user_id = actor_id then raise exception 'INVALID_RECIPIENT'; end if;
  if not exists (select 1 from studos_v2.profiles p where p.auth_user_id = p_user_id) then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  if coalesce(p_enabled, false) then
    if not studos_profile_private.can_view_profile(p_user_id) then raise exception 'PROFILE_NOT_AVAILABLE'; end if;
    insert into studos_v2.follows(follower_id, following_id)
    values (actor_id, p_user_id)
    on conflict (follower_id, following_id) do nothing;
  else
    delete from studos_v2.follows f
    where f.follower_id = actor_id and f.following_id = p_user_id;
  end if;
  return true;
end;
$$;

create or replace function studos_v2.list_profile_connections(
  p_profile_user_id uuid,
  p_direction text,
  p_limit integer default 25,
  p_offset integer default 0,
  p_search text default null
)
returns table(
  id uuid,
  auth_user_id uuid,
  first_name text,
  middle_name text,
  last_name text,
  college text,
  branch text,
  degree text,
  avatar_url text,
  is_following boolean,
  follows_viewer boolean,
  mutual_count bigint,
  mutual_names text[],
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := auth.uid();
  search_term text := nullif(left(btrim(coalesce(p_search, '')), 100), '');
begin
  if viewer_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_profile_user_id is null or p_direction is null or p_direction not in ('followers', 'following') then
    raise exception 'INVALID_CONNECTION_QUERY';
  end if;
  if p_profile_user_id <> viewer_id
     and not studos_profile_private.can_view_profile(p_profile_user_id) then
    raise exception 'PROFILE_NOT_AVAILABLE';
  end if;

  return query
  with candidates as (
    select p.id, p.auth_user_id, p.first_name, p.middle_name, p.last_name,
           p.college, p.branch, p.degree, p.avatar_url, f.created_at as relation_created_at
    from studos_v2.follows f
    join studos_v2.profiles p
      on p.auth_user_id = case when p_direction = 'followers' then f.follower_id else f.following_id end
    where ((p_direction = 'followers' and f.following_id = p_profile_user_id)
        or (p_direction = 'following' and f.follower_id = p_profile_user_id))
      and studos_profile_private.can_view_profile(p.auth_user_id)
      and not exists (
        select 1 from studos_v2.user_blocks b
        where (b.blocker_id = viewer_id and b.blocked_id = p.auth_user_id)
           or (b.blocker_id = p.auth_user_id and b.blocked_id = viewer_id)
           or (b.blocker_id = p_profile_user_id and b.blocked_id = p.auth_user_id)
           or (b.blocker_id = p.auth_user_id and b.blocked_id = p_profile_user_id)
      )
      and (search_term is null or position(lower(search_term) in lower(concat_ws(' ', p.first_name, p.middle_name, p.last_name, p.college))) > 0)
  ),
  counted as (
    select c.*, count(*) over() as total_count
    from candidates c
  )
  select c.id, c.auth_user_id, c.first_name, c.middle_name, c.last_name,
         c.college, c.branch, c.degree, c.avatar_url,
         exists (select 1 from studos_v2.follows vf where vf.follower_id = viewer_id and vf.following_id = c.auth_user_id),
         exists (select 1 from studos_v2.follows vf where vf.follower_id = c.auth_user_id and vf.following_id = viewer_id),
         mutuals.mutual_count,
         mutuals.mutual_names,
         c.total_count
  from counted c
  cross join lateral (
    select count(*)::bigint as mutual_count,
           (array_agg(m.display_name order by m.display_name))[1:2] as mutual_names
    from (
      select distinct mp.auth_user_id,
             nullif(btrim(concat_ws(' ', mp.first_name, mp.middle_name, mp.last_name)), '') as display_name
      from studos_v2.follows viewer_follow
      join studos_v2.follows connection_follow
        on connection_follow.following_id = viewer_follow.following_id
       and connection_follow.follower_id = c.auth_user_id
      join studos_v2.profiles mp on mp.auth_user_id = viewer_follow.following_id
      where viewer_follow.follower_id = viewer_id
        and mp.auth_user_id not in (viewer_id, p_profile_user_id, c.auth_user_id)
        and studos_profile_private.can_view_profile(mp.auth_user_id)
        and not exists (
          select 1 from studos_v2.user_blocks b
          where (b.blocker_id = c.auth_user_id and b.blocked_id = mp.auth_user_id)
             or (b.blocker_id = mp.auth_user_id and b.blocked_id = c.auth_user_id)
        )
    ) m
  ) mutuals
  order by c.relation_created_at desc, c.auth_user_id
  limit least(greatest(coalesce(p_limit, 25), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function studos_v2.get_follow_counts(uuid) from public;
revoke all on function studos_v2.set_follow(uuid, boolean) from public;
revoke all on function studos_v2.list_profile_connections(uuid, text, integer, integer, text) from public;
grant execute on function studos_v2.get_follow_counts(uuid) to authenticated;
grant execute on function studos_v2.set_follow(uuid, boolean) to authenticated;
grant execute on function studos_v2.list_profile_connections(uuid, text, integer, integer, text) to authenticated;

drop policy if exists profile_private_resume_owner_insert on storage.objects;
create policy profile_private_resume_owner_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'studos-media'
  and name = (select auth.uid())::text || '/profile-private/resume.pdf'
);

drop policy if exists profile_private_resume_owner_update on storage.objects;
create policy profile_private_resume_owner_update
on storage.objects for update to authenticated
using (
  bucket_id = 'studos-media'
  and name = (select auth.uid())::text || '/profile-private/resume.pdf'
)
with check (
  bucket_id = 'studos-media'
  and name = (select auth.uid())::text || '/profile-private/resume.pdf'
);

drop policy if exists profile_private_resume_owner_delete on storage.objects;
create policy profile_private_resume_owner_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'studos-media'
  and name = (select auth.uid())::text || '/profile-private/resume.pdf'
);
