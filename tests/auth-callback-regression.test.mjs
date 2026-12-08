import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const authScreen = await readFile(new URL('../src/components/auth/AuthScreen.tsx', import.meta.url), 'utf8');
const authCallback = await readFile(new URL('../src/app/auth-callback.tsx', import.meta.url), 'utf8');
const authService = await readFile(new URL('../src/services/authService.ts', import.meta.url), 'utf8');
const supabase = await readFile(new URL('../src/services/supabase.ts', import.meta.url), 'utf8');
const authContext = await readFile(new URL('../src/context/AuthContext.tsx', import.meta.url), 'utf8');
const appContext = await readFile(new URL('../src/context/AppContext.tsx', import.meta.url), 'utf8');
const callbackUrl = await readFile(new URL('../src/services/authCallbackUrl.ts', import.meta.url), 'utf8');

test('Google OAuth returns to the registered app callback route', () => {
  assert.match(authScreen, /const redirectTo = getAuthCallbackUrl\(\)/);
  assert.match(authService, /Platform\.OS === 'web' \? Linking\.createURL\('auth-callback'\) : 'studos:\/\/auth-callback'/);
  assert.match(authScreen, /signInWithGoogle\(redirectTo, Platform\.OS !== 'web'\)/);
});

test('central callback handles Supabase errors and exchanges PKCE authorization codes', () => {
  assert.match(callbackUrl, /error_code/);
  assert.match(callbackUrl, /error_description/);
  assert.match(authService, /if \(code\)[\s\S]*?completeOAuthSignIn\(code\)/);
  assert.match(authService, /exchangeCodeForSession\(code\)/);
  assert.match(authCallback, /processAuthCallback\(targetUrl\)/);
  assert.match(authCallback, /catch \(cause\)/);
  assert.match(authCallback, /router\.replace\(session \? '\/onboarding' : '\/login'\)/);
  assert.match(authScreen, /finally \{\s*setBusy\(false\)/);
});

test('PKCE is explicit and legacy implicit and token-hash callbacks remain supported', () => {
  assert.match(supabase, /detectSessionInUrl:\s*false/);
  assert.match(supabase, /flowType:\s*'pkce'/);
  assert.match(authService, /setSession\(\{ access_token: accessToken, refresh_token: refreshToken \}\)/);
  assert.match(authService, /verifyOtp\(\{ type:[\s\S]*token_hash: tokenHash \}\)/);
  assert.match(authService, /callbackRequests/);
});

test('callback URL is validated and both cold-start and warm-link events reach the shared handler', () => {
  assert.match(callbackUrl, /url\.protocol === 'studos:'/);
  assert.match(callbackUrl, /url\.origin === options\.webOrigin/);
  assert.match(authContext, /Linking\.addEventListener\('url'/);
  assert.match(authContext, /Linking\.getInitialURL\(\)/);
  assert.match(authCallback, /Linking\.getInitialURL\(\)/);
  assert.match(authCallback, /This verification link has expired or is incomplete/);
  assert.match(authCallback, /Resend verification email/);
  assert.match(authCallback, /Return to login/);
});

test('email signup uses the same callback and profile setup stays outside the code exchange', () => {
  assert.match(authScreen, /authService\.signUp\(payload, getAuthCallbackUrl\(\)\)/);
  assert.match(authService, /emailRedirectTo/);
  const completion = authService.match(/completeOAuthSignIn: \(code: string\) => \{([\s\S]*?)\n  \},/);
  assert.ok(completion, 'OAuth code exchange remains explicit');
  assert.doesNotMatch(completion[1], /rpc\(['"]ensure_student_profile/);
});

test('native session storage persists PKCE and refreshes with app foreground state', () => {
  assert.match(supabase, /Platform\.OS === 'web' \? \{\} : \{ storage: AsyncStorage \}/);
  assert.match(authContext, /AppState\.addEventListener\('change', syncAutoRefresh\)/);
  assert.match(authContext, /client\.auth\.startAutoRefresh\(\)/);
  assert.match(authContext, /client\.auth\.stopAutoRefresh\(\)/);
  assert.match(authContext, /active && !receivedAuthEvent/);
});

test('password recovery retains its redirect, while app profile loading routes incomplete users to onboarding', () => {
  assert.match(authScreen, /resetPassword\(fields\.email, getPasswordRecoveryUrl\(\)\)/);
  assert.match(authService, /Platform\.OS === 'web' \? Linking\.createURL\('reset-password'\) : 'studos:\/\/reset-password'/);
  assert.match(supabase, /expectedProjectRef = 'vkdviiwejdthsrgaxtsg'/);
  assert.match(authContext, /configurationError: supabaseConfigurationError/);
  assert.match(authContext, /profileRouteState === 'incomplete'/);
  assert.match(authContext, /router\.replace\('\/onboarding'\)/);
});

test('account-scoped app data is hidden until it has loaded for the current Auth user', () => {
  assert.match(appContext, /const hasCurrentSessionData = Boolean\(session && supabaseConfigured && readyOwnerId === session\.user\.id\)/);
  for (const property of ['conversations', 'notifications', 'communityPosts', 'ideas', 'teams']) {
    assert.match(appContext, new RegExp(`${property}: hasCurrentSessionData \\?`));
  }
});
