import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addUniqueStrings, adjustTeamSize, parseIdeaLinks, splitCommittedValues } from '../src/utils/ideaSubmission.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('skill entry commits on commas and ignores case-insensitive duplicates', () => {
  const parsed = splitCommittedValues('Python, UI/UX, ');
  assert.deepEqual(parsed.committed, ['Python', 'UI/UX']);
  assert.equal(parsed.draft, '');
  assert.deepEqual(addUniqueStrings(['Python'], ['python', 'React Native']), ['Python', 'React Native']);
});

test('related links accept HTTP(S) only and identify invalid values', () => {
  assert.deepEqual(parseIdeaLinks('https://example.com\nhttp://example.org'), {
    links: ['https://example.com', 'http://example.org'],
    invalidLinks: [],
  });
  assert.deepEqual(parseIdeaLinks('javascript:alert(1),not a url').invalidLinks, ['javascript:alert(1)', 'not a url']);
});

test('team-size stepper respects the existing two-to-six bounds', () => {
  assert.equal(adjustTeamSize(2, -1), 2);
  assert.equal(adjustTeamSize(6, 1), 6);
  assert.equal(adjustTeamSize(3, 1), 4);
});

test('new idea metadata is carried through the existing payload and UI submission path', () => {
  const ideaService = read('../src/services/ideasService.ts');
  const appContext = read('../src/context/AppContext.tsx');
  const screen = read('../src/app/ideahub/submit.tsx');

  assert.match(ideaService, /payload:\s*\{[\s\S]*tagline:\s*input\.tagline[\s\S]*teamSizeNeeded:\s*input\.teamSizeNeeded/);
  assert.match(ideaService, /teamSizeNeeded:\s*idea\.teamSizeNeeded\s*\?\?/);
  assert.match(appContext, /tagline:\s*newIdea\.tagline,\s*teamSizeNeeded:\s*newIdea\.teamSizeNeeded/);
  assert.match(screen, /teamSizeNeeded,\s*currentTeamSize:\s*1/);
});
