-- Standardize post/idea media on the `contents` bucket while preserving
-- compatibility with older rows stored in `studos-media`.
insert into storage.buckets (id, name, public)
values ('contents', 'contents', false)
on conflict (id) do nothing;

drop function if exists studos_v2.add_storage_attachment(uuid, text, text, text, text, bigint);
create function studos_v2.add_storage_attachment(
  p_id uuid,
  p_bucket text,
  p_path text,
  p_name text default null,
  p_mime_type text default null,
  p_file_size bigint default null
) returns uuid
language plpgsql security definer set search_path = studos_v2, public
as $$
declare attachment_id uuid;
begin
  if p_bucket not in ('contents', 'studos-media') or p_path !~ ('^content/' || auth.uid()::text || '/') then
    raise exception 'INVALID_ATTACHMENT_PATH';
  end if;
  if p_mime_type not in ('image/jpeg', 'image/png', 'image/webp') then raise exception 'INVALID_ATTACHMENT_TYPE'; end if;
  if p_file_size is null or p_file_size <= 0 or p_file_size > 10485760 then raise exception 'INVALID_ATTACHMENT_SIZE'; end if;
  if not exists (select 1 from studos_v2.contents where id = p_id and author_id = auth.uid() and status = 'draft' and deleted_at is null) then
    raise exception 'CONTENT_NOT_OWNED';
  end if;
  insert into studos_v2.attachments (content_id, storage_bucket, storage_path, file_name, mime_type, file_size, position)
  values (p_id, p_bucket, p_path, left(p_name, 255), p_mime_type, p_file_size,
    coalesce((select max(position) + 1 from studos_v2.attachments where content_id = p_id), 0))
  returning id into attachment_id;
  return attachment_id;
end;
$$;
revoke all on function studos_v2.add_storage_attachment(uuid, text, text, text, text, bigint) from public;
grant execute on function studos_v2.add_storage_attachment(uuid, text, text, text, text, bigint) to authenticated;

drop policy if exists authenticated_insert_content_photos on storage.objects;
create policy authenticated_insert_content_photos on storage.objects for insert to authenticated
with check (bucket_id in ('contents', 'studos-media') and name like ('content/' || auth.uid()::text || '/%'));

drop policy if exists authenticated_read_content_photos on storage.objects;
create policy authenticated_read_content_photos on storage.objects for select to authenticated
using (bucket_id in ('contents', 'studos-media') and name like 'content/%');

alter table studos_v2.attachments enable row level security;
grant select on studos_v2.attachments to authenticated;
drop policy if exists authenticated_read_published_content_attachments on studos_v2.attachments;
create policy authenticated_read_published_content_attachments on studos_v2.attachments
for select to authenticated
using (
  exists (
    select 1 from studos_v2.contents c
    where c.id = attachments.content_id and c.status = 'published'
      and c.deleted_at is null and c.visibility = 'public'
  )
  or exists (
    select 1 from studos_v2.contents c
    where c.id = attachments.content_id and c.author_id = auth.uid()
  )
);
