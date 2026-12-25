-- Resumes are public only when the owning profile is public. Upload, replace,
-- and delete remain owner-only under the existing profile-private policies.
create or replace function studos_v2.can_read_public_resume(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from studos_v2.profiles p
    left join studos_v2.user_settings settings on settings.user_id = p.auth_user_id
    where p.auth_user_id = p_user_id
      and coalesce(settings.profile_visibility, 'public') = 'public'
  );
$$;

revoke all on function studos_v2.can_read_public_resume(uuid) from public;
grant execute on function studos_v2.can_read_public_resume(uuid) to anon, authenticated;

drop policy if exists profile_public_resume_read on storage.objects;
create policy profile_public_resume_read
on storage.objects for select
to anon, authenticated
using (
  bucket_id = 'studos-media'
  and name ~ '^[0-9a-fA-F-]{36}/profile-private/resume[.]pdf$'
  and studos_v2.can_read_public_resume(split_part(name, '/', 1)::uuid)
);
