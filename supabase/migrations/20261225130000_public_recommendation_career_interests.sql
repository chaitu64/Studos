-- Expose portfolio career-interest signals only to authenticated viewers who
-- may see the profile and only when the owner has made the portfolio public.
create or replace function studos_v2.get_public_profile_career_interests(p_user_ids uuid[])
returns table(auth_user_id uuid, career_interests text[])
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.auth_user_id,
    case
      when coalesce(settings.profile_visibility, 'public') = 'public'
       and coalesce(settings.portfolio_public, false)
        then coalesce(details.career_interests, '{}'::text[])
      else '{}'::text[]
    end as career_interests
  from studos_v2.profiles p
  left join studos_v2.user_settings settings on settings.user_id = p.auth_user_id
  left join studos_v2.profile_portfolio_details details on details.user_id = p.auth_user_id
  where (select auth.uid()) is not null
    and p.auth_user_id = any(coalesce(p_user_ids, '{}'::uuid[]))
    and studos_profile_private.can_view_profile(p.auth_user_id)
    and not exists (
      select 1
      from studos_v2.user_blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.auth_user_id)
         or (b.blocker_id = p.auth_user_id and b.blocked_id = (select auth.uid()))
    );
$$;

revoke all on function studos_v2.get_public_profile_career_interests(uuid[]) from public, anon;
grant execute on function studos_v2.get_public_profile_career_interests(uuid[]) to authenticated;
