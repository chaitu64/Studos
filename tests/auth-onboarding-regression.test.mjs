import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const authScreen = await readFile(new URL('../src/components/auth/AuthScreen.tsx', import.meta.url), 'utf8');
const onboarding = await readFile(new URL('../src/app/onboarding.tsx', import.meta.url), 'utf8');
const profileService = await readFile(new URL('../src/services/profileService.ts', import.meta.url), 'utf8');
const profileScreen = await readFile(new URL('../src/app/(tabs)/profile.tsx', import.meta.url), 'utf8');
const saveMigration = await readFile(new URL('../backend/migrations/019_fix_save_student_profile.sql', import.meta.url), 'utf8');
const profileSyncMigration = await readFile(new URL('../backend/migrations/023_auth_profile_sync.sql', import.meta.url), 'utf8');

test('email signup submits credentials only and validates before account creation', () => {
  assert.match(authScreen, /fieldValue\('password'\) !== fieldValue\('confirmPassword'\)/);
  assert.match(authScreen, /fieldValue\('password'\)\.length < 8/);
  assert.match(authScreen, /authService\.signUp\(payload, getAuthCallbackUrl\(\)\)/);
  assert.match(authScreen, /signupInFlight\.current/);
  assert.match(authScreen, /router\.replace\(\{ pathname: '\/verify-email'/);
  assert.match(authScreen, /const payload: SignupInput = \{ email, password: fieldValue\('password'\) \}/);
});

test('signup shows email credentials before Google without a selection step', () => {
  assert.ok(authScreen.indexOf("input('email', 'Email address'") < authScreen.indexOf("input('password', 'Password'"));
  assert.ok(authScreen.indexOf("input('password', 'Password'") < authScreen.indexOf("input('confirmPassword', 'Confirm password'"));
  assert.ok(authScreen.indexOf('Create account') < authScreen.indexOf('or continue with'));
  assert.ok(authScreen.indexOf('or continue with') < authScreen.indexOf('Continue with Google'));
  assert.doesNotMatch(authScreen, /emailEnabled|Continue with email/);
  assert.match(authScreen, /Show \$\{label\.toLowerCase\(\)\}/);
});

test('onboarding profile completion covers academic, personal and professional fields', () => {
  for (const field of ['college', 'degree', 'branch', 'studyYear', 'gradYear', 'middleName', 'phoneNumber', 'shortBio', 'skills', 'interests', 'githubUrl', 'linkedinUrl', 'portfolioUrl']) {
    assert.ok(onboarding.includes(field) || profileService.includes(field), `Missing field mapping for ${field}`);
  }
  assert.match(onboarding, /updateProfile\(/);
  assert.match(profileService, /db\.rpc\('save_student_profile'/);
  assert.match(profileService, /middle_name:/);
});

test('profile updates use the authenticated profile RPC and onboarding can skip optional fields', () => {
  assert.match(onboarding, /Skip optional fields/);
  assert.match(onboarding, /updateProfile\(/);
  assert.match(profileService, /db\.rpc\('save_student_profile'/);
  assert.match(profileService, /auth_user_id/);
});

test('profile editor exposes private phone and graduation fields and validates HTTPS links', () => {
  assert.match(profileScreen, /Phone number \(private\)/);
  assert.match(profileScreen, /Graduation year/);
  assert.match(profileScreen, /Profile image URL/);
  assert.match(profileScreen, /must use HTTPS/);
});

test('phone is read from private storage and omitted from public directory profile selection', () => {
  assert.match(profileService, /from\('profile_private'\)\.select\('college_email,date_of_birth,phone_number'\)/);
  assert.match(profileService, /from\('profiles'\)[\s\S]*?\.select\('id,auth_user_id,first_name,middle_name,last_name,college,branch,degree,study_year,graduation_year,bio,skills,interests,avatar_url,github_url,linkedin_url,portfolio_url,open_to_teams,onboarding_completed,created_at,updated_at'\)/);
});

test('forward profile sync migration preserves rows and IDs while enforcing canonical Auth links', () => {
  assert.match(profileSyncMigration, /alter table public\.profiles add column if not exists phone_number text/);
  assert.match(profileSyncMigration, /alter table public\.profiles add column if not exists open_to_teams boolean not null default false/);
  assert.match(profileSyncMigration, /create unique index if not exists profiles_auth_user_id_signup_uidx[\s\S]*on public\.profiles\(auth_user_id\)/);
  assert.match(profileSyncMigration, /foreign key \(auth_user_id\) references auth\.users\(id\)/);
  assert.match(profileSyncMigration, /on conflict \(auth_user_id\) where auth_user_id is not null do nothing/);
  assert.match(profileSyncMigration, /create trigger studos_create_canonical_profile_trigger[\s\S]*after insert on auth\.users/);
  assert.doesNotMatch(profileSyncMigration, /\b(drop table|delete from public\.profiles|truncate)\b/i);
});

test('profile save validates only required onboarding fields and clears optional values safely', () => {
  const body = profileSyncMigration.split('create or replace function public.save_student_profile')[1];
  assert.match(body, /v_onboarding := v_first is not null and v_college is not null and v_branch is not null and v_degree is not null and coalesce\(v_academic\.study_year::text,''\) ~ '\^\[1-8\]\$'/);
  assert.match(body, /graduation_year=v_academic\.graduation_year/);
  assert.match(body, /avatar_url=nullif\(trim\(coalesce\(p_profile->>'avatar_url',''\)\),''\)/);
  assert.match(body, /skills=case when pg_catalog\.jsonb_typeof\(p_profile->'skills'\)='array'/);
  assert.match(body, /open_to_teams=coalesce\(\(p_profile->>'open_to_teams'\)::boolean,false\)/);
  assert.match(profileSyncMigration, /revoke select \(%1\$I\).*from public, anon, authenticated/);
  assert.doesNotMatch(profileSyncMigration, /grant select \([^)]*phone_number[^)]*\) on public\.profiles to authenticated/i);
});

test('profile save RPC writes to the renamed canonical relation with owner checks and preserved contract', () => {
  const executableFunction = saveMigration.split('as $$')[1]?.split('$$;')[0] ?? '';
  assert.match(saveMigration, /function public\.save_student_profile\(p_profile jsonb\)/);
  assert.match(saveMigration, /security definer set search_path = ''/);
  assert.match(saveMigration, /auth\.uid\(\)/);
  assert.match(saveMigration, /public\.ensure_student_profile\(\)/);
  assert.match(saveMigration, /update public\.profiles[\s\S]*where id=v_id and auth_user_id=v_user_id/);
  assert.doesNotMatch(executableFunction, /public\.student_profiles/);
  assert.match(saveMigration, /grant execute on function public\.save_student_profile\(jsonb\) to authenticated/);
  assert.match(saveMigration, /notify pgrst, 'reload schema'/);
});
