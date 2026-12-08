import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeResourceLinkUrl } from '../src/services/studyResourceLinkValidation.ts';

test('normalizes supported YouTube video URLs', () => {
  assert.equal(normalizeResourceLinkUrl('youtube', 'https://youtu.be/dQw4w9WgXcQ?t=30'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(normalizeResourceLinkUrl('youtube', 'https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(normalizeResourceLinkUrl('youtube', 'https://youtube.com/playlist?list=PL1234567890'), 'https://www.youtube.com/playlist?list=PL1234567890');
});

test('normalizes public ChatGPT share URLs and rejects private conversation URLs', () => {
  assert.equal(normalizeResourceLinkUrl('chatgpt', 'https://chatgpt.com/share/12345678-abcd?utm_source=copy'), 'https://chatgpt.com/share/12345678-abcd');
  assert.throws(() => normalizeResourceLinkUrl('chatgpt', 'https://chatgpt.com/c/12345678-abcd'), /public shared-conversation|\/share\//i);
});

test('rejects search, channel, unsupported host and insecure learning links', () => {
  assert.throws(() => normalizeResourceLinkUrl('youtube', 'https://youtube.com/results?search_query=calculus'), /YouTube video or playlist/);
  assert.throws(() => normalizeResourceLinkUrl('youtube', 'https://youtube.com/@student'), /YouTube video or playlist/);
  assert.throws(() => normalizeResourceLinkUrl('youtube', 'https://example.com/watch?v=dQw4w9WgXcQ'), /youtube.com or youtu.be/);
  assert.throws(() => normalizeResourceLinkUrl('youtube', 'http://youtu.be/dQw4w9WgXcQ'), /HTTPS/);
  assert.throws(() => normalizeResourceLinkUrl('chatgpt', 'https://example.com/share/12345678'), /public ChatGPT/);
});

