-- Storage-backed photo attachments for published V2 content.
-- The function may already exist from an earlier draft of this migration with
-- different parameter names. PostgreSQL cannot rename input parameters through
-- CREATE OR REPLACE, so remove only this exact function signature first.
drop function if exists studos_v2.add_storage_attachment(uuid, text, text, text, text, bigint);

create or replace function studos_v2.add_storage_attachment(
  p_id uuid,
  p_storage_bucket text,
  p_storage_path text,
  p_file_name text default null,
  p_mime_type text default null,
  p_file_size bigint default null
) returns uuid
language plpgsql security definer set search_path = studos_v2, public
as $$
declare attachment_id uuid;
begin
  if p_storage_bucket <> 'studos-media' or p_storage_path !~ ('^content/' || auth.uid()::text || '/') then
    raise exception 'INVALID_ATTACHMENT_PATH';
  end if;
  if p_mime_type not in ('image/jpeg', 'image/png', 'image/webp') then raise exception 'INVALID_ATTACHMENT_TYPE'; end if;
  if p_file_size is null or p_file_size <= 0 or p_file_size > 10485760 then raise exception 'INVALID_ATTACHMENT_SIZE'; end if;
  if not exists (select 1 from studos_v2.contents where id = p_id and author_id = auth.uid() and status = 'draft' and deleted_at is null) then
    raise exception 'CONTENT_NOT_OWNED';
  end if;
  insert into studos_v2.attachments (content_id, storage_bucket, storage_path, file_name, mime_type, file_size, position)
  values (p_id, p_storage_bucket, p_storage_path, left(p_file_name, 255), p_mime_type, p_file_size,
    coalesce((select max(position) + 1 from studos_v2.attachments where content_id = p_id), 0))
  returning id into attachment_id;
  return attachment_id;
end;
$$;

revoke all on function studos_v2.add_storage_attachment(uuid, text, text, text, text, bigint) from public;
grant execute on function studos_v2.add_storage_attachment(uuid, text, text, text, text, bigint) to authenticated;

drop policy if exists authenticated_insert_content_photos on storage.objects;
create policy authenticated_insert_content_photos on storage.objects for insert to authenticated
with check (bucket_id = 'studos-media' and name like ('content/' || auth.uid()::text || '/%'));

drop policy if exists authenticated_read_content_photos on storage.objects;
create policy authenticated_read_content_photos on storage.objects for select to authenticated
using (bucket_id = 'studos-media' and name like 'content/%' and exists (
  select 1 from studos_v2.attachments a
  join studos_v2.contents c on c.id = a.content_id
  where a.storage_bucket = bucket_id and a.storage_path = name
    and (c.status = 'published' or c.author_id = auth.uid())
));
