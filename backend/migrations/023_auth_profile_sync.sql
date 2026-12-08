-- Keep the existing public.profiles rows and IDs. This migration extends the
-- current table in place, repairs missing Auth mappings without merging or
-- deleting profile data, and installs an idempotent Auth signup trigger.
begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'public.profiles is missing; refusing to create a replacement database/table';
  end if;
  if to_regclass('auth.users') is null then
    raise exception 'auth.users is missing; refusing to alter profile ownership';
  end if;
  if exists (
    select required.column_name
    from unnest(array['id','auth_user_id','first_name','middle_name','last_name','college','branch','degree','study_year','graduation_year','bio','skills','interests','avatar_url','github_url','linkedin_url','portfolio_url']) required(column_name)
    where not exists (select 1 from information_schema.columns c where c.table_schema='public' and c.table_name='profiles' and c.column_name=required.column_name)
  ) then raise exception 'public.profiles is missing a required profile column; no changes were made'; end if;
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='profiles' and column_name in ('id','auth_user_id') and data_type='uuid')<>2 then
    raise exception 'public.profiles.id and auth_user_id must be UUID columns';
  end if;
  if to_regclass('public.profile_private') is not null and not exists (
    select 1 from information_schema.columns where table_schema='public' and table_name='profile_private' and column_name='id' and data_type='uuid'
  ) then raise exception 'profile_private exists with an incompatible id column'; end if;
  if exists (
    select auth_user_id from public.profiles
    where auth_user_id is not null
    group by auth_user_id having count(*) > 1
  ) then
    raise exception 'Duplicate profiles.auth_user_id values exist; resolve manually before migration 023';
  end if;
  if exists (
    select 1 from public.profiles p
    left join auth.users u on u.id=p.auth_user_id
    where p.auth_user_id is not null and u.id is null
  ) then
    raise exception 'A profile points to a missing auth.users row; migration 023 made no changes';
  end if;
end;
$preflight$;

alter table public.profiles add column if not exists phone_number text;
alter table public.profiles add column if not exists open_to_teams boolean not null default false;
alter table public.profiles add column if not exists onboarding_completed boolean not null default false;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
update public.profiles set open_to_teams=false where open_to_teams is null;
update public.profiles set onboarding_completed=false where onboarding_completed is null;
alter table public.profiles alter column open_to_teams set default false;
alter table public.profiles alter column open_to_teams set not null;
alter table public.profiles alter column onboarding_completed set default false;
alter table public.profiles alter column onboarding_completed set not null;
update public.profiles set created_at=now() where created_at is null;
update public.profiles set updated_at=coalesce(created_at,now()) where updated_at is null;
alter table public.profiles alter column created_at set default now();
alter table public.profiles alter column created_at set not null;
alter table public.profiles alter column updated_at set default now();
alter table public.profiles alter column updated_at set not null;

create table if not exists public.profile_private (
  id uuid primary key references auth.users(id) on delete restrict,
  college_email text,
  date_of_birth date,
  phone_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profile_private add column if not exists phone_number text;
alter table public.profile_private add column if not exists college_email text;
alter table public.profile_private add column if not exists date_of_birth date;
alter table public.profile_private add column if not exists created_at timestamptz not null default now();
alter table public.profile_private add column if not exists updated_at timestamptz not null default now();

-- Reuse old rows that were keyed directly by the Auth UUID. Profile IDs are
-- referenced by existing content, so they are never regenerated or replaced.
update public.profiles p
set auth_user_id = u.id
from auth.users u
where p.id = u.id
  and p.auth_user_id is null
  and not exists (select 1 from public.profiles linked where linked.auth_user_id = u.id);

create unique index if not exists profiles_auth_user_id_signup_uidx
  on public.profiles(auth_user_id) where auth_user_id is not null;
do $index_check$
declare v_attnum smallint;
begin
  select attnum into v_attnum from pg_attribute where attrelid='public.profiles'::regclass and attname='auth_user_id' and not attisdropped;
  if not exists (
    select 1 from pg_index i
    where i.indrelid='public.profiles'::regclass and i.indisunique and i.indnkeyatts=1
      and i.indkey[0]=v_attnum and i.indpred is not null
      and pg_get_expr(i.indpred,i.indrelid) ilike '%auth_user_id%'
      and pg_get_expr(i.indpred,i.indrelid) ilike '%IS NOT NULL%'
  ) then raise exception 'No valid unique index enforces one linked profile per Auth user'; end if;
end;
$index_check$;

do $constraints$
begin
  if not exists (
    select 1 from pg_constraint c
    where c.conrelid='public.profiles'::regclass and c.contype='f'
      and c.conkey=array[(select attnum from pg_attribute where attrelid=c.conrelid and attname='auth_user_id' and not attisdropped)]::smallint[]
      and c.confrelid='auth.users'::regclass
  ) then
    alter table public.profiles add constraint profiles_auth_user_id_023_fkey
      foreign key (auth_user_id) references auth.users(id) on delete cascade not valid;
    alter table public.profiles validate constraint profiles_auth_user_id_023_fkey;
  end if;
end;
$constraints$;

-- Safely create profiles for existing Auth users who have no canonical link.
-- Values are initialized from Auth metadata only; later logins never replace
-- profile fields. Rows with existing profile IDs and their content references
-- remain untouched.
insert into public.profiles (
  id, auth_user_id, first_name, middle_name, last_name, college, branch,
  degree, study_year, graduation_year, bio, skills, interests, avatar_url,
  github_url, linkedin_url, portfolio_url, phone_number, open_to_teams,
  onboarding_completed, created_at, updated_at
)
select
  gen_random_uuid(), u.id,
  coalesce(nullif(u.raw_user_meta_data->>'first_name',''), nullif(u.raw_user_meta_data->>'given_name',''), split_part(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',''),' ',1), ''),
  nullif(u.raw_user_meta_data->>'middle_name',''),
  coalesce(nullif(u.raw_user_meta_data->>'last_name',''), nullif(u.raw_user_meta_data->>'family_name',''), nullif(trim(substr(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',''), length(split_part(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',''),' ',1))+1)),''), ''),
  nullif(u.raw_user_meta_data->>'college',''), nullif(u.raw_user_meta_data->>'branch',''),
  nullif(u.raw_user_meta_data->>'degree',''),
  academic.study_year, academic.graduation_year,
  nullif(u.raw_user_meta_data->>'bio',''), '{}'::text[], '{}'::text[],
  coalesce(nullif(u.raw_user_meta_data->>'avatar_url',''),nullif(u.raw_user_meta_data->>'picture','')),
  nullif(u.raw_user_meta_data->>'github_url',''), nullif(u.raw_user_meta_data->>'linkedin_url',''),
  nullif(u.raw_user_meta_data->>'portfolio_url',''), nullif(u.raw_user_meta_data->>'phone_number',''),
  false, false, now(), now()
from auth.users u
cross join lateral pg_catalog.jsonb_populate_record(null::public.profiles, pg_catalog.jsonb_build_object(
  'study_year',case when u.raw_user_meta_data->>'study_year' ~ '^[1-8]$' then u.raw_user_meta_data->>'study_year' end,
  'graduation_year',case when u.raw_user_meta_data->>'graduation_year' ~ '^(20[0-9]{2}|21[0-9]{2}|2200)$' then u.raw_user_meta_data->>'graduation_year' end
)) as academic
where not exists (select 1 from public.profiles p where p.auth_user_id=u.id)
on conflict do nothing;

-- Preserve phone values already collected in profile_private without making
-- them queryable by other authenticated users.
do $phone_sync$
begin
  if to_regclass('public.profile_private') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='profile_private' and column_name='phone_number') then
    execute 'update public.profiles p set phone_number=pp.phone_number from public.profile_private pp where pp.id=p.auth_user_id and p.phone_number is null and pp.phone_number is not null';
  end if;
end;
$phone_sync$;
insert into public.profile_private(id,phone_number)
select p.auth_user_id,p.phone_number from public.profiles p
where p.auth_user_id is not null
  and not exists (select 1 from public.profile_private pp where pp.id=p.auth_user_id)
on conflict (id) do nothing;

-- Maintain the onboarding invariant for legacy rows without changing user data.
update public.profiles
set onboarding_completed=false
where onboarding_completed is null
   or (onboarding_completed and (
     nullif(trim(first_name),'') is null or nullif(trim(college),'') is null
     or nullif(trim(branch),'') is null or nullif(trim(degree),'') is null
     or coalesce(study_year::text,'') !~ '^[1-8]$'
   ));

create or replace function public.studos_profile_touch_updated_at_023()
returns trigger language plpgsql set search_path = '' as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;
drop trigger if exists profiles_touch_updated_at_023 on public.profiles;
create trigger profiles_touch_updated_at_023 before update on public.profiles
for each row execute function public.studos_profile_touch_updated_at_023();

create or replace function public.studos_create_canonical_profile()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare
  v_full_name text := coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name','');
  v_academic public.profiles%rowtype;
begin
  select * into v_academic from pg_catalog.jsonb_populate_record(null::public.profiles, pg_catalog.jsonb_build_object(
    'study_year',case when new.raw_user_meta_data->>'study_year' ~ '^[1-8]$' then new.raw_user_meta_data->>'study_year' end,
    'graduation_year',case when new.raw_user_meta_data->>'graduation_year' ~ '^(20[0-9]{2}|21[0-9]{2}|2200)$' then new.raw_user_meta_data->>'graduation_year' end
  ));
  insert into public.profiles (
    id, auth_user_id, first_name, middle_name, last_name, college, branch,
    degree, study_year, graduation_year, bio, skills, interests, avatar_url,
    github_url, linkedin_url, portfolio_url, phone_number, open_to_teams,
    onboarding_completed
  ) values (
    pg_catalog.gen_random_uuid(), new.id,
    coalesce(nullif(new.raw_user_meta_data->>'first_name',''),nullif(new.raw_user_meta_data->>'given_name',''),nullif(split_part(v_full_name,' ',1),''),''),
    nullif(new.raw_user_meta_data->>'middle_name',''),
    coalesce(nullif(new.raw_user_meta_data->>'last_name',''),nullif(new.raw_user_meta_data->>'family_name',''),nullif(trim(substr(v_full_name,length(split_part(v_full_name,' ',1))+1)),''),''),
    nullif(new.raw_user_meta_data->>'college',''), nullif(new.raw_user_meta_data->>'branch',''),
    nullif(new.raw_user_meta_data->>'degree',''),
    v_academic.study_year, v_academic.graduation_year,
    nullif(new.raw_user_meta_data->>'bio',''),
    case when pg_catalog.jsonb_typeof(new.raw_user_meta_data->'skills')='array' then array(select pg_catalog.jsonb_array_elements_text(new.raw_user_meta_data->'skills')) else '{}'::text[] end,
    case when pg_catalog.jsonb_typeof(new.raw_user_meta_data->'interests')='array' then array(select pg_catalog.jsonb_array_elements_text(new.raw_user_meta_data->'interests')) else '{}'::text[] end,
    coalesce(nullif(new.raw_user_meta_data->>'avatar_url',''),nullif(new.raw_user_meta_data->>'picture','')),
    nullif(new.raw_user_meta_data->>'github_url',''), nullif(new.raw_user_meta_data->>'linkedin_url',''),
    nullif(new.raw_user_meta_data->>'portfolio_url',''), nullif(new.raw_user_meta_data->>'phone_number',''),
    false, false
  ) on conflict (auth_user_id) where auth_user_id is not null do nothing;
  return new;
end;
$function$;
revoke all on function public.studos_create_canonical_profile() from public, anon, authenticated;

-- Ensure the canonical trigger exists even when repairing an older deployment.
drop trigger if exists studos_create_canonical_profile_trigger on auth.users;
create trigger studos_create_canonical_profile_trigger
  after insert on auth.users for each row
  execute function public.studos_create_canonical_profile();

create or replace function public.ensure_student_profile()
returns uuid language plpgsql security definer set search_path = '' as $function$
declare v_user_id uuid := auth.uid(); v_profile_id uuid; v_meta jsonb := coalesce(auth.jwt()->'user_metadata','{}'::jsonb);
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select id into v_profile_id from public.profiles where auth_user_id=v_user_id;
  if v_profile_id is null then
    insert into public.profiles(id,auth_user_id,first_name,last_name,open_to_teams,onboarding_completed)
    values (gen_random_uuid(),v_user_id,coalesce(nullif(v_meta->>'first_name',''),nullif(v_meta->>'given_name',''),''),coalesce(nullif(v_meta->>'last_name',''),nullif(v_meta->>'family_name',''),''),false,false)
    on conflict (auth_user_id) where auth_user_id is not null do nothing;
    select id into v_profile_id from public.profiles where auth_user_id=v_user_id;
  end if;
  if v_profile_id is null then raise exception 'Could not create canonical student profile'; end if;
  return v_profile_id;
end;
$function$;
revoke all on function public.ensure_student_profile() from public, anon;
grant execute on function public.ensure_student_profile() to authenticated;

create or replace function public.save_student_profile(p_profile jsonb)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare
  v_user_id uuid := auth.uid(); v_id uuid;
  v_first text := nullif(trim(coalesce(p_profile->>'first_name','')),'');
  v_college text := nullif(trim(coalesce(p_profile->>'college','')),'');
  v_branch text := nullif(trim(coalesce(p_profile->>'branch','')),'');
  v_degree text := nullif(trim(coalesce(p_profile->>'degree','')),'');
  v_academic public.profiles%rowtype;
  v_onboarding boolean;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into v_academic from pg_catalog.jsonb_populate_record(null::public.profiles, pg_catalog.jsonb_build_object(
    'study_year',case when p_profile->>'study_year' ~ '^[1-8]$' then p_profile->>'study_year' end,
    'graduation_year',case when p_profile->>'graduation_year' ~ '^(20[0-9]{2}|21[0-9]{2}|2200)$' then p_profile->>'graduation_year' end
  ));
  v_onboarding := v_first is not null and v_college is not null and v_branch is not null and v_degree is not null and coalesce(v_academic.study_year::text,'') ~ '^[1-8]$';
  v_id := public.ensure_student_profile();
  update public.profiles set
    first_name=coalesce(v_first,''), middle_name=nullif(trim(coalesce(p_profile->>'middle_name','')),''),
    last_name=coalesce(nullif(trim(coalesce(p_profile->>'last_name','')),''),''),
    college=v_college, branch=v_branch, degree=v_degree, study_year=v_academic.study_year,
    graduation_year=v_academic.graduation_year,
    bio=nullif(trim(coalesce(p_profile->>'bio','')),''),
    skills=case when pg_catalog.jsonb_typeof(p_profile->'skills')='array' then array(select pg_catalog.jsonb_array_elements_text(p_profile->'skills')) else '{}'::text[] end,
    interests=case when pg_catalog.jsonb_typeof(p_profile->'interests')='array' then array(select pg_catalog.jsonb_array_elements_text(p_profile->'interests')) else '{}'::text[] end,
    avatar_url=nullif(trim(coalesce(p_profile->>'avatar_url','')),''),
    github_url=nullif(trim(coalesce(p_profile->>'github_url','')),''),
    linkedin_url=nullif(trim(coalesce(p_profile->>'linkedin_url','')),''),
    portfolio_url=nullif(trim(coalesce(p_profile->>'portfolio_url','')),''),
    phone_number=nullif(trim(coalesce(p_profile->>'phone_number','')),''),
    open_to_teams=coalesce((p_profile->>'open_to_teams')::boolean,false),
    onboarding_completed=v_onboarding
  where id=v_id and auth_user_id=v_user_id;
  if not found then raise exception 'Student profile ownership check failed' using errcode='42501'; end if;

  if to_regclass('public.profile_private') is not null then
    insert into public.profile_private(id,phone_number,updated_at)
      values(v_user_id,nullif(trim(coalesce(p_profile->>'phone_number','')),''),pg_catalog.now())
    on conflict(id) do update set phone_number=excluded.phone_number,updated_at=pg_catalog.now();
  end if;
  return true;
end;
$function$;
revoke all on function public.save_student_profile(jsonb) from public, anon;
grant execute on function public.save_student_profile(jsonb) to authenticated;

-- Authenticated users can read only the explicitly permitted public columns.
-- Updates/inserts stay behind the owner-checked SECURITY DEFINER RPC; phone is
-- never granted through the public profiles relation.
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
do $revoke_profile_columns$
declare v_column record;
begin
  for v_column in select attname from pg_attribute where attrelid='public.profiles'::regclass and attnum>0 and not attisdropped loop
    execute format('revoke select (%1$I), insert (%1$I), update (%1$I), references (%1$I) on public.profiles from public, anon, authenticated',v_column.attname);
  end loop;
end;
$revoke_profile_columns$;
grant select (
  id, auth_user_id, first_name, middle_name, last_name, college, branch, degree,
  study_year, graduation_year, bio, skills, interests, avatar_url, github_url,
  linkedin_url, portfolio_url, open_to_teams, onboarding_completed, created_at, updated_at
) on public.profiles to authenticated;
drop policy if exists profiles_023_authenticated_read on public.profiles;
create policy profiles_023_authenticated_read on public.profiles
  for select to authenticated using (true);

alter table public.profile_private enable row level security;
revoke all on public.profile_private from public, anon, authenticated;
grant select (id, college_email, date_of_birth, phone_number, created_at, updated_at), insert (id,phone_number), update (phone_number) on public.profile_private to authenticated;
drop policy if exists profile_private_phone_owner on public.profile_private;
drop policy if exists profile_private_self on public.profile_private;
create policy profile_private_023_self on public.profile_private
  for all to authenticated using (id=auth.uid()) with check (id=auth.uid());

notify pgrst, 'reload schema';
commit;
