import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getAuthSessionTransition,
  isCurrentProfileRequest,
  shouldBlockAuthenticatedTree,
} from '../src/context/authLifecycle.ts';

test('same-user token refresh updates the session without restarting profile restoration', () => {
  assert.equal(getAuthSessionTransition('TOKEN_REFRESHED', 'student-1', 'student-1', 'student-1'), 'session-updated');
  assert.equal(shouldBlockAuthenticatedTree(false, 'student-1', 'student-1'), false);
});

test('initial sessions and account switches restore the new identity profile', () => {
  assert.equal(getAuthSessionTransition('INITIAL_SESSION', null, 'student-1', null), 'identity-changed');
  assert.equal(getAuthSessionTransition('SIGNED_IN', 'student-1', 'student-2', 'student-1'), 'identity-changed');
  assert.equal(shouldBlockAuthenticatedTree(false, 'student-2', null), true);
});

test('user updates refresh profile while preserving the resolved authenticated tree', () => {
  assert.equal(getAuthSessionTransition('USER_UPDATED', 'student-1', 'student-1', 'student-1'), 'refresh-profile');
  assert.equal(shouldBlockAuthenticatedTree(false, 'student-1', 'student-1'), false);
});

test('sign-out clears the session regardless of the previous profile identity', () => {
  assert.equal(getAuthSessionTransition('SIGNED_OUT', 'student-1', null, 'student-1'), 'signed-out');
  assert.equal(shouldBlockAuthenticatedTree(false, null, null), false);
});

test('stale profile responses cannot overwrite a newer account or request', () => {
  assert.equal(isCurrentProfileRequest(4, 4, 'student-1', 'student-1'), true);
  assert.equal(isCurrentProfileRequest(4, 5, 'student-1', 'student-1'), false);
  assert.equal(isCurrentProfileRequest(4, 4, 'student-1', 'student-2'), false);
});
