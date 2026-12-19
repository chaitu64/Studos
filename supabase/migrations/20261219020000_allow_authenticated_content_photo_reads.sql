-- Allow other authenticated StudOS users to resolve photos attached to feed
-- content. The content path contains an unguessable account/content/filename
-- sequence; profile avatar access is governed by separate policies.
drop policy if exists authenticated_read_content_photos on storage.objects;
create policy authenticated_read_content_photos on storage.objects
for select to authenticated
using (
  bucket_id = 'studos-media'
  and name like 'content/%'
);
