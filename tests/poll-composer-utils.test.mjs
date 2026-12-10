import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPollOptionsError,
  isValidPollSurveyUrl,
  MAX_POLL_OPTIONS,
  normalizePollOptions,
  toPollCloseAt,
} from '../src/components/poll/pollComposerUtils.ts';

test('native poll options are trimmed, required, unique, and capped at eight', () => {
  assert.deepEqual(normalizePollOptions([' Yes ', '', 'No  ']), ['Yes', 'No']);
  assert.equal(getPollOptionsError(['Yes'], false), 'Add at least two poll options or enter a survey link.');
  assert.equal(getPollOptionsError(['Yes', ' yes '].map((option) => option.trim()), false), 'Poll options must be unique.');
  assert.equal(getPollOptionsError(Array.from({ length: MAX_POLL_OPTIONS + 1 }, (_, index) => `Choice ${index + 1}`), false), 'A poll can have up to eight options.');
  assert.equal(getPollOptionsError([], true), null);
});

test('external survey URLs must be valid HTTPS links within the database length limit', () => {
  assert.equal(isValidPollSurveyUrl('https://forms.example.edu/survey'), true);
  assert.equal(isValidPollSurveyUrl('http://forms.example.edu/survey'), false);
  assert.equal(isValidPollSurveyUrl('https://'), false);
  assert.equal(isValidPollSurveyUrl(`https://example.com/${'a'.repeat(2048)}`), false);
});

test('poll close dates retain local end-of-day expiration and reject invalid or expired dates', () => {
  const now = new Date(2026, 5, 10, 12, 0, 0);
  const expected = new Date(2026, 5, 11, 23, 59, 59).toISOString();
  assert.equal(toPollCloseAt('2026-06-11', now), expected);
  assert.throws(() => toPollCloseAt('2026-02-31', now), /valid future close date/);
  assert.throws(() => toPollCloseAt('2026-06-09', now), /valid future close date/);
});
