create policy "authenticated_users_read_current_profile_avatars"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'studos-media'
  and name like '%/avatars/%'
  and exists (
    select 1
    from studos_v2.profiles as profile
    where profile.auth_user_id::text = split_part(name, '/', 1)
      and profile.avatar_url = name
  )
);
