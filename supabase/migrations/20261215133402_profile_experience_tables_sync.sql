-- Repository sync for profile_experiences and profile_experience_attachments.
-- These definitions were inspected on the live STUDOS project on 2026-12-15.
-- The live objects already exist. This migration was not and must not be
-- applied to that project; it restores the deployed definitions to source.

create table studos_v2.profile_experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  title text not null,
  organization text,
  role_title text,
  description text,
  start_date date,
  end_date date,
  credential_id text,
  credential_url text,
  visibility text not null default 'private',
  verification_status text not null default 'self_reported',
  source_work_experience_id uuid references studos_v2.work_experience(id) on delete set null,
  source_content_id uuid references studos_v2.contents(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  constraint profile_experiences_category_check check (category in (
    'hackathon', 'competition', 'internship', 'employment', 'course', 'certification',
    'award', 'achievement', 'leadership', 'volunteering', 'workshop', 'event',
    'research', 'publication', 'other'
  )),
  constraint profile_experiences_title_check check (length(btrim(title)) between 1 and 180),
  constraint profile_experiences_organization_check check (organization is null or length(organization) <= 180),
  constraint profile_experiences_role_title_check check (role_title is null or length(role_title) <= 180),
  constraint profile_experiences_description_check check (description is null or length(description) <= 5000),
  constraint profile_experiences_credential_id_check check (credential_id is null or length(credential_id) <= 250),
  constraint profile_experiences_credential_url_check check (credential_url is null or length(credential_url) <= 2048),
  constraint profile_experiences_dates_check check (start_date is null or end_date is null or end_date >= start_date),
  constraint profile_experiences_visibility_check check (visibility in ('private', 'public')),
  constraint profile_experiences_verification_status_check check (verification_status in ('self_reported', 'verified'))
);

create index profile_experiences_owner_idx
  on studos_v2.profile_experiences (user_id, created_at desc) where removed_at is null;

create table studos_v2.profile_experience_attachments (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null references studos_v2.profile_experiences(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  attachment_kind text not null,
  storage_path text not null,
  original_filename text,
  mime_type text not null,
  file_size_bytes bigint not null,
  created_at timestamptz not null default now(),
  constraint profile_experience_attachments_attachment_kind_check check (attachment_kind in ('certificate', 'photo', 'document')),
  constraint profile_experience_attachments_storage_path_check check (length(btrim(storage_path)) between 1 and 1024),
  constraint profile_experience_attachments_original_filename_check check (original_filename is null or length(original_filename) <= 255),
  constraint profile_experience_attachments_mime_type_check check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  constraint profile_experience_attachments_file_size_bytes_check check (file_size_bytes > 0 and file_size_bytes <= 20971520),
  constraint profile_experience_attachments_experience_id_storage_path_key unique (experience_id, storage_path)
);

create index profile_experience_attachments_exp_idx
  on studos_v2.profile_experience_attachments (experience_id);

alter table studos_v2.profile_experiences enable row level security;
alter table studos_v2.profile_experience_attachments enable row level security;

revoke all on studos_v2.profile_experiences, studos_v2.profile_experience_attachments from anon, authenticated;
grant select on studos_v2.profile_experiences, studos_v2.profile_experience_attachments to authenticated;

create policy profile_experiences_owner_read on studos_v2.profile_experiences
  for select to authenticated using (user_id = (select auth.uid()));
create policy profile_experience_attachments_owner_read on studos_v2.profile_experience_attachments
  for select to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from studos_v2.profile_experiences e
      where e.id = profile_experience_attachments.experience_id and e.user_id = (select auth.uid())
    )
  );

grant all on studos_v2.profile_experiences, studos_v2.profile_experience_attachments to service_role;
