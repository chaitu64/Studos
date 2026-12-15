-- Reconciled from the live StudOS project migration catalog and schema.
-- Migration version 20261214190221 is already applied remotely; this file
-- restores the migration source to the repository and must not be replayed.

create table studos_v2.github_portfolio_cache (
  user_id uuid primary key references auth.users(id) on delete cascade,
  github_username text not null check (length(github_username) between 1 and 39),
  github_account_id bigint not null,
  analytics jsonb not null check (jsonb_typeof(analytics) = 'object'),
  fetched_at timestamptz not null default now(),
  published boolean not null default false
);

create table studos_v2.work_completions (
  id uuid primary key default gen_random_uuid(),
  content_id uuid references studos_v2.contents(id) on delete restrict,
  team_id uuid references studos_v2.teams(id) on delete restrict,
  service_request_id uuid references studos_v2.service_interest_requests(id) on delete restrict,
  participant_a uuid not null references auth.users(id) on delete cascade,
  participant_b uuid not null references auth.users(id) on delete cascade,
  confirmed_a_at timestamptz,
  confirmed_b_at timestamptz,
  created_at timestamptz not null default now(),
  check (participant_a < participant_b),
  check (num_nonnulls(content_id, team_id, service_request_id) = 1),
  unique nulls not distinct (content_id, team_id, service_request_id, participant_a, participant_b)
);

create index work_completions_a_idx on studos_v2.work_completions (participant_a);
create index work_completions_b_idx on studos_v2.work_completions (participant_b);

create table studos_v2.work_reviews (
  id uuid primary key default gen_random_uuid(),
  completion_id uuid not null references studos_v2.work_completions(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  reviewee_id uuid not null references auth.users(id) on delete cascade,
  overall_rating smallint not null check (overall_rating between 1 and 5),
  technical_rating smallint check (technical_rating between 1 and 5),
  communication_rating smallint check (communication_rating between 1 and 5),
  reliability_rating smallint check (reliability_rating between 1 and 5),
  teamwork_rating smallint check (teamwork_rating between 1 and 5),
  review_text text not null check (length(btrim(review_text)) between 1 and 2000),
  response_text text check (length(response_text) <= 2000),
  status text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reviewer_id <> reviewee_id),
  unique (completion_id, reviewer_id)
);

create index work_reviews_reviewee_idx on studos_v2.work_reviews (reviewee_id, status, created_at desc);

create table studos_v2.work_review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references studos_v2.work_reviews(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (review_id, reporter_id)
);

create index work_review_reports_reporter_idx on studos_v2.work_review_reports (reporter_id);

create or replace function studos_v2.validate_work_review_completion()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if not exists (
    select 1
    from studos_v2.work_completions c
    where c.id = new.completion_id
      and c.confirmed_a_at is not null
      and c.confirmed_b_at is not null
      and (
        (c.participant_a = new.reviewer_id and c.participant_b = new.reviewee_id)
        or (c.participant_b = new.reviewer_id and c.participant_a = new.reviewee_id)
      )
  ) then
    raise exception 'Review requires mutually confirmed work between participants';
  end if;
  return new;
end;
$function$;

create trigger validate_work_review_completion
before insert or update on studos_v2.work_reviews
for each row execute function studos_v2.validate_work_review_completion();

alter table studos_v2.github_portfolio_cache enable row level security;
alter table studos_v2.work_completions enable row level security;
alter table studos_v2.work_reviews enable row level security;
alter table studos_v2.work_review_reports enable row level security;

revoke all on studos_v2.github_portfolio_cache, studos_v2.work_completions,
  studos_v2.work_reviews, studos_v2.work_review_reports from anon, authenticated;
grant select on studos_v2.github_portfolio_cache, studos_v2.work_completions,
  studos_v2.work_reviews, studos_v2.work_review_reports to authenticated;

create policy github_cache_owner_read on studos_v2.github_portfolio_cache
  for select to authenticated using (user_id = (select auth.uid()));
create policy work_completion_participant_read on studos_v2.work_completions
  for select to authenticated using ((select auth.uid()) in (participant_a, participant_b));
create policy work_review_participant_read on studos_v2.work_reviews
  for select to authenticated using ((select auth.uid()) in (reviewer_id, reviewee_id));
create policy work_review_report_owner_read on studos_v2.work_review_reports
  for select to authenticated using (reporter_id = (select auth.uid()));
