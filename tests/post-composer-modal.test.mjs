import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  appendUniqueChips,
  appendUniqueLinks,
  isValidHttpsUrl,
  normalizePostTag,
  parseHttpsLinks,
  splitChipInput,
} from '../src/components/modals/postComposerUtils.ts';

test('chip input commits comma-separated values without losing the next draft', () => {
  assert.deepEqual(splitChipInput('React Native, Py'), {
    committed: ['React Native'],
    draft: ' Py',
  });
  assert.deepEqual(splitChipInput('React Native'), {
    committed: [],
    draft: 'React Native',
  });
});

test('tags are trimmed, de-duplicated case-insensitively, and accept a leading hash', () => {
  const normalizeTag = normalizePostTag;
  assert.deepEqual(
    appendUniqueChips(['AI'], [' ai ', '#OpenSource', ''], normalizeTag),
    ['AI', 'OpenSource'],
  );
});

test('certificate links accept HTTPS including Drive and reject insecure or malformed URLs', () => {
  assert.equal(isValidHttpsUrl('https://drive.google.com/file/d/example/view'), true);
  assert.equal(isValidHttpsUrl('https://certificates.example.org/award'), true);
  assert.equal(isValidHttpsUrl('http://certificates.example.org/award'), false);
  assert.equal(isValidHttpsUrl('https:certificates.example.org/award'), false);
  assert.equal(isValidHttpsUrl('javascript:alert(1)'), false);
});

test('supporting links split on whitespace or commas, validate HTTPS, and preserve multiple values', () => {
  assert.deepEqual(parseHttpsLinks('https://a.example/one,\nhttps://b.example/two'), [
    'https://a.example/one',
    'https://b.example/two',
  ]);
  assert.deepEqual(appendUniqueLinks(['https://a.example/one'], ['https://a.example/one', 'https://b.example/two']), [
    'https://a.example/one',
    'https://b.example/two',
  ]);
  assert.throws(() => parseHttpsLinks('https://a.example/one, http://b.example/two'), /valid HTTPS URLs/);
});
