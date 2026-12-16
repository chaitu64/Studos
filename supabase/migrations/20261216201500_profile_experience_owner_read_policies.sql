grant usage on schema studos_v2 to authenticated, service_role;

alter table studos_v2.profile_experiences enable row level security;
alter table studos_v2.profile_experience_attachments enable row level security;

revoke all on studos_v2.profile_experiences, studos_v2.profile_experience_attachments from anon, authenticated;
grant select on studos_v2.profile_experiences, studos_v2.profile_experience_attachments to authenticated;
grant all on studos_v2.profile_experiences, studos_v2.profile_experience_attachments to service_role;

drop policy if exists profile_experiences_owner_read on studos_v2.profile_experiences;
create policy profile_experiences_owner_read on studos_v2.profile_experiences
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists profile_experience_attachments_owner_read on studos_v2.profile_experience_attachments;
create policy profile_experience_attachments_owner_read on studos_v2.profile_experience_attachments
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (
      select 1
      from studos_v2.profile_experiences as experience
      where experience.id = profile_experience_attachments.experience_id
        and experience.user_id = (select auth.uid())
    )
  );
