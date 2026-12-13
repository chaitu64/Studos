create table if not exists public.app_issue_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  title text not null,
  description text not null,
  screen text not null,
  status text not null default 'open',
  priority text not null default 'normal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_issue_reports_category_check
    check (category in ('Design Issue', 'Bug / Working Issue', 'Suggestion', 'Other')),
  constraint app_issue_reports_title_length_check
    check (char_length(btrim(title)) between 1 and 120),
  constraint app_issue_reports_description_length_check
    check (char_length(btrim(description)) between 1 and 3000),
  constraint app_issue_reports_screen_check
    check (screen in ('Home', 'Study Resources', 'Explore', 'Connect', 'Profile', 'Messaging', 'Authentication', 'Other')),
  constraint app_issue_reports_status_check
    check (status in ('open', 'in_progress', 'resolved', 'closed')),
  constraint app_issue_reports_priority_check
    check (priority in ('low', 'normal', 'high', 'urgent'))
);

create index if not exists app_issue_reports_user_created_idx
  on public.app_issue_reports (user_id, created_at desc);
create index if not exists app_issue_reports_status_created_idx
  on public.app_issue_reports (status, created_at desc);

create or replace function public.app_issue_reports_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

revoke all on function public.app_issue_reports_touch_updated_at() from public, anon, authenticated;
drop trigger if exists app_issue_reports_touch_updated_at on public.app_issue_reports;
create trigger app_issue_reports_touch_updated_at
  before update on public.app_issue_reports
  for each row execute function public.app_issue_reports_touch_updated_at();

alter table public.app_issue_reports enable row level security;

drop policy if exists app_issue_reports_insert_self on public.app_issue_reports;
create policy app_issue_reports_insert_self
  on public.app_issue_reports
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists app_issue_reports_select_self on public.app_issue_reports;
create policy app_issue_reports_select_self
  on public.app_issue_reports
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.app_issue_reports from public, anon, authenticated;
grant select on table public.app_issue_reports to authenticated;
grant insert (user_id, category, title, description, screen)
  on table public.app_issue_reports to authenticated;
grant all on table public.app_issue_reports to service_role;

notify pgrst, 'reload schema';
