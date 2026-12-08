import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAuthCallbackUrl } from '../src/services/authCallbackUrl.ts';

const native = { platform: 'android', isDev: false };

test('parses PKCE callback code from the Android scheme URL', () => {
  const result = parseAuthCallbackUrl('studos://auth-callback?code=one-time-code', native);
  assert.equal(result?.route, 'auth-callback');
  assert.equal(result?.code, 'one-time-code');
});

test('parses implicit access and refresh tokens from the fragment', () => {
  const result = parseAuthCallbackUrl('studos://auth-callback#access_token=access-value&refresh_token=refresh-value&type=signup', native);
  assert.equal(result?.accessToken, 'access-value');
  assert.equal(result?.refreshToken, 'refresh-value');
  assert.equal(result?.type, 'signup');
});

test('parses token-hash verification and Supabase expiry parameters', () => {
  const tokenHash = parseAuthCallbackUrl('studos://auth-callback?token_hash=hash-value&type=signup', native);
  const expired = parseAuthCallbackUrl('studos://auth-callback?error=access_denied&error_code=otp_expired&error_description=Link+expired', native);
  assert.equal(tokenHash?.tokenHash, 'hash-value');
  assert.equal(tokenHash?.type, 'signup');
  assert.equal(expired?.errorCode, 'otp_expired');
  assert.equal(expired?.errorDescription, 'Link expired');
});

test('accepts the reset route and Expo development links, rejecting unrelated origins', () => {
  assert.equal(parseAuthCallbackUrl('studos://reset-password#access_token=a&refresh_token=b', native)?.route, 'reset-password');
  assert.equal(parseAuthCallbackUrl('exp://127.0.0.1:8081/--/auth-callback?code=x', { platform: 'android', isDev: true })?.code, 'x');
  assert.equal(parseAuthCallbackUrl('https://attacker.example/auth-callback?code=x', { platform: 'web', isDev: false, webOrigin: 'https://studos.example' }), null);
  assert.equal(parseAuthCallbackUrl('https://studos.example/auth-callback?code=x', { platform: 'web', isDev: false, webOrigin: 'https://studos.example' })?.code, 'x');
  assert.equal(parseAuthCallbackUrl('https://studos.example/other?code=x', { platform: 'web', isDev: false, webOrigin: 'https://studos.example' }), null);
});
