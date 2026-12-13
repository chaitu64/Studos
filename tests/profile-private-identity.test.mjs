import assert from 'node:assert/strict';
import test from 'node:test';
import { profilePrivateLookupId } from '../src/services/shared/profiles/profilePrivateIdentity.mjs';

test('private profile lookup uses Auth UUID when V2 profile UUID differs', async () => {
  const authUserId = '10000000-0000-4000-8000-000000000001';
  const v2ProfileId = '20000000-0000-4000-8000-000000000002';
  const privateRow = { id: authUserId, college_email: 'synthetic@example.invalid', date_of_birth: null, phone_number: 'synthetic' };
  const privateRows = [privateRow];
  const selected = privateRows.find((row) => row.id === profilePrivateLookupId(authUserId));
  assert.notEqual(v2ProfileId, authUserId);
  assert.equal(profilePrivateLookupId(authUserId), privateRow.id);
  assert.notEqual(profilePrivateLookupId(authUserId), v2ProfileId);
  assert.deepEqual(selected, privateRow);
});
