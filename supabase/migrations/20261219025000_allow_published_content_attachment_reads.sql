-- Let every authenticated viewer read attachment metadata for published
-- content. Without this, the feed can load the post but cannot resolve its
-- storage_path into an image URL for anyone except the owner.
alter table studos_v2.attachments enable row level security;
grant select on studos_v2.attachments to authenticated;

drop policy if exists authenticated_read_published_content_attachments on studos_v2.attachments;
create policy authenticated_read_published_content_attachments
on studos_v2.attachments
for select to authenticated
using (
  exists (
    select 1
    from studos_v2.contents c
    where c.id = attachments.content_id
      and c.status = 'published'
      and c.deleted_at is null
      and c.visibility = 'public'
  )
  or exists (
    select 1
    from studos_v2.contents c
    where c.id = attachments.content_id
      and c.author_id = auth.uid()
  )
);
