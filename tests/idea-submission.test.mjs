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

test('idea queries use supported direct columns and retain matching inputs', () => {
  const ideaService = read('../src/services/ideasService.ts');
  assert.match(ideaService, /const IDEA_FIELDS = 'id,author_id,title,description,problem_statement,proposed_solution,target_audience,roles_needed,links,category,idea_type,stage,tags,skills_needed,collaboration_open,visibility,created_at,github_url,youtube_url'/);
  assert.match(ideaService, /skillsNeeded: normalizeStrings\(row\.skills_needed\)/);
  assert.match(ideaService, /rolesNeeded: normalizeStrings\(row\.roles_needed\)/);
  assert.doesNotMatch(ideaService, /payload/);
});

test('domain and stage options render in an overlay instead of expanding the form', () => {
  const screen = read('../src/app/ideahub/submit.tsx');
  const layout = read('../src/app/_layout.tsx');
  assert.match(screen, /<Modal[\s\S]*visible=\{openDropdown !== null\}[\s\S]*dropdownModalList/);
  assert.doesNotMatch(screen, /\{openDropdown === name \? \(/);
  assert.match(layout, /name="ideahub\/submit"[\s\S]*headerShown:\s*false/);
});
