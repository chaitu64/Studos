-- Return only the identity fields needed by Chat. This does not change the
-- profiles table, its RLS policy, or any private profile columns.
create or replace function studos_v2.get_chat_profile_directory(p_user_ids uuid[])
returns table (
  id uuid,
  auth_user_id uuid,
  first_name text,
  middle_name text,
  last_name text,
  college text,
  branch text,
  degree text,
  study_year text,
  avatar_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.auth_user_id,
    p.first_name,
    p.middle_name,
    p.last_name,
    p.college,
    p.branch,
    p.degree,
    p.study_year,
    p.avatar_url
  from studos_v2.profiles p
  where (select auth.uid()) is not null
    and p.auth_user_id = any(coalesce(p_user_ids, '{}'::uuid[]))
    and (
      p.auth_user_id = (select auth.uid())
      or coalesce((
        select s.profile_visibility
        from studos_v2.user_settings s
        where s.user_id = p.auth_user_id
      ), 'public') = 'public'
      or exists (
        select 1
        from studos_v2.conversation_members mine
        join studos_v2.conversation_members peer
          on peer.conversation_id = mine.conversation_id
        where mine.user_id = (select auth.uid())
          and peer.user_id = p.auth_user_id
      )
    )
    and not exists (
      select 1
      from studos_v2.user_blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.auth_user_id)
         or (b.blocker_id = p.auth_user_id and b.blocked_id = (select auth.uid()))
    );
$$;

revoke all on function studos_v2.get_chat_profile_directory(uuid[]) from public, anon;
grant execute on function studos_v2.get_chat_profile_directory(uuid[]) to authenticated;
