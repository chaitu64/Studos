import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const authScreen = await readFile(new URL('../src/components/auth/AuthScreen.tsx', import.meta.url), 'utf8');
const authService = await readFile(new URL('../src/services/authService.ts', import.meta.url), 'utf8');
const supabase = await readFile(new URL('../src/services/supabase.ts', import.meta.url), 'utf8');
const appJson = await readFile(new URL('../app.json', import.meta.url), 'utf8');
const authCallback = await readFile(new URL('../src/app/auth-callback.tsx', import.meta.url), 'utf8');
const profileMigration = await readFile(new URL('../backend/migrations/023_auth_profile_sync.sql', import.meta.url), 'utf8');
const databaseAudit = await readFile(new URL('../backend/diagnostics/024_post_cleanup_auth_audit_readonly.sql', import.meta.url), 'utf8');
const callbackUrl = await readFile(new URL('../src/services/authCallbackUrl.ts', import.meta.url), 'utf8');
const verificationScreen = await readFile(new URL('../src/app/verify-email.tsx', import.meta.url), 'utf8');

test('Android source configuration is pinned to the STUDOS Supabase project', () => {
  assert.match(supabase, /expectedProjectRef = 'vkdviiwejdthsrgaxtsg'/);
  assert.match(supabase, /supabaseProjectMatches = configuredProjectRef === expectedProjectRef/);
  assert.match(supabase, /wrong Supabase project/);
});

test('email registration invokes Supabase Auth and handles API errors before reporting the result', () => {
  assert.match(authService, /auth\.signUp\(/);
  const flow = authScreen.slice(authScreen.indexOf('const submitSignup'), authScreen.indexOf('const submit ='));
  assert.match(flow, /authService\.signUp\(payload, getAuthCallbackUrl\(\)\)/);
  const errorHandling = flow.indexOf('if (authError)');
  const successHandling = flow.indexOf('if (data.user?.identities?.length === 0)');
  assert.ok(errorHandling >= 0 && successHandling > errorHandling, 'signup errors must be handled before success or duplicate-account routing');
  assert.match(flow, /data\.user\?\.identities\?\.length === 0/);
  assert.match(flow, /data\.session && data\.user\?\.email_confirmed_at/);
  assert.doesNotMatch(flow, /Confirmation email sent\./);
});

test('confirmation resend calls Supabase Auth and supports existing unconfirmed accounts', () => {
  assert.match(authService, /auth\.resend\(\{ type: 'signup', email: email\.trim\(\)\.toLowerCase\(\) \}\)/);
  assert.match(authScreen, /email_not_confirmed/);
  assert.match(verificationScreen, /Resend confirmation email/);
  assert.match(verificationScreen, /Resend email in \$\{seconds\}s/);
  assert.match(verificationScreen, /Change email/);
});

test('auth diagnostics log sanitized codes and messages without credentials or user inputs', () => {
  assert.match(authService, /operation,[\s\S]*projectRef: supabaseProjectRef/);
  assert.match(authService, /code: details\.code/);
  assert.match(authService, /message: redactAuthMessage/);
  assert.match(authService, /Bearer.*\[redacted\]/);
  assert.doesNotMatch(authService, /console\.error\([^\n]*(password|access_token|refresh_token|anonKey|service_role)/i);
});

test('SMTP delivery failures remain visible in diagnostics and use a safe non-success UI message', () => {
  assert.match(authService, /AuthRetryableFetchError\|error sending confirmation email/);
  assert.match(authService, /could not send the confirmation email/i);
  assert.match(authScreen, /authErrorMessage\(cause, 'Account creation failed/);
  assert.match(authScreen, /if \(\/AuthRetryableFetchError\|error sending confirmation email\/i\.test/);
  assert.match(authScreen, /setNeedsVerification\(true\)/);
});

test('Android confirmation links target the registered Expo Router callback', () => {
  assert.match(appJson, /"scheme":\s*"studos"/);
  assert.match(authScreen, /getAuthCallbackUrl\(\)/);
  assert.match(authService, /studos:\/\/auth-callback/);
  assert.match(authCallback, /processAuthCallback\(targetUrl\)/);
  assert.match(callbackUrl, /studos:/);
  assert.match(authService, /exchangeCodeForSession\(code\)/);
});

test('profile signup trigger creates a canonical profile linked to the Auth UUID', () => {
  assert.match(profileMigration, /create trigger studos_create_canonical_profile_trigger[\s\S]*after insert on auth\.users/);
  assert.match(profileMigration, /id, auth_user_id,[\s\S]*new\.id/);
  assert.match(profileMigration, /on conflict \(auth_user_id\) where auth_user_id is not null do nothing/);
});

test('post-cleanup audit is read-only and checks Auth/profile cardinality, constraints, triggers, and archive RLS', () => {
  assert.match(databaseAudit, /begin transaction read only/i);
  assert.match(databaseAudit, /auth\.identities/);
  assert.match(databaseAudit, /auth_users_without_profile/);
  assert.match(databaseAudit, /pg_get_triggerdef/);
  assert.match(databaseAudit, /pg_policies/);
  assert.match(databaseAudit, /studos_migration_archive/);
  assert.match(databaseAudit, /rollback;/i);
  assert.doesNotMatch(databaseAudit, /^\s*(?:insert|update|delete|drop|alter|create)\s/im);
});
