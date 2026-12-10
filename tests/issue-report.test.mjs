import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIssueReportInsertPayload,
  inferIssueReportScreen,
  validateIssueReportDraft,
} from '../src/utils/issueReportUtils.ts';

const migration = await readFile(
  new URL('../backend/migrations/033_app_issue_reports.sql', import.meta.url),
  'utf8',
);

test('issue report location follows the current route and supports every listed app area', () => {
  assert.equal(inferIssueReportScreen('/(tabs)/index'), 'Home');
  assert.equal(inferIssueReportScreen('/academic-library/index'), 'Study Resources');
  assert.equal(inferIssueReportScreen('/(tabs)/explore'), 'Explore');
  assert.equal(inferIssueReportScreen('/(tabs)/swipe'), 'Connect');
  assert.equal(inferIssueReportScreen('/(tabs)/profile'), 'Profile');
  assert.equal(inferIssueReportScreen('/messages'), 'Messaging');
  assert.equal(inferIssueReportScreen('/verify-email'), 'Authentication');
  assert.equal(inferIssueReportScreen('/community/problem/123'), 'Other');
});

test('issue report validation requires a category, trimmed title, and trimmed description', () => {
  const draft = { category: null, title: '  ', description: '\n ', screen: 'Home' };
  assert.deepEqual(validateIssueReportDraft(draft), {
    category: 'Choose an issue category.',
    title: 'Enter a short title for the issue.',
    description: 'Describe what happened.',
  });
  assert.deepEqual(validateIssueReportDraft({
    category: 'Other',
    title: ` ${'t'.repeat(121)} `,
    description: ` ${'d'.repeat(3001)} `,
    screen: 'Home',
  }), {
    title: 'The title must be 120 characters or fewer.',
    description: 'The description must be 3,000 characters or fewer.',
  });
  assert.deepEqual(validateIssueReportDraft({
    category: 'Design Issue',
    title: '  Layout shifts on mobile  ',
    description: '  The page moves after I tap Publish.  ',
    screen: 'Explore',
  }), {});
});

test('insert payload binds the authenticated user and trims report content', () => {
  assert.deepEqual(buildIssueReportInsertPayload('auth-user-123', {
    category: 'Bug / Working Issue',
    title: '  Search does not open  ',
    description: '  Tapping the search icon does nothing.  ',
    screen: 'Home',
  }), {
    user_id: 'auth-user-123',
    category: 'Bug / Working Issue',
    title: 'Search does not open',
    description: 'Tapping the search icon does nothing.',
    screen: 'Home',
  });
});

test('migration constrains report values and grants only owner insert/read access', () => {
  assert.match(migration, /create table if not exists public\.app_issue_reports/i);
  assert.match(migration, /user_id uuid not null references auth\.users\(id\)/i);
  for (const column of ['category', 'title', 'description', 'screen', 'status', 'priority', 'created_at', 'updated_at']) {
    assert.match(migration, new RegExp(`\\b${column}\\s+(?:text|timestamptz)\\s+not null`, 'i'));
  }
  assert.match(migration, /create policy app_issue_reports_insert_self[\s\S]*?for insert to authenticated[\s\S]*?with check \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(migration, /create policy app_issue_reports_select_self[\s\S]*?for select to authenticated[\s\S]*?using \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(migration, /alter table public\.app_issue_reports enable row level security/i);
  assert.match(migration, /revoke all on table public\.app_issue_reports from public, anon, authenticated/i);
  assert.match(migration, /grant select on table public\.app_issue_reports to authenticated/i);
  assert.match(migration, /grant insert \(user_id, category, title, description, screen\)\s+on table public\.app_issue_reports to authenticated/i);
  assert.match(migration, /grant all on table public\.app_issue_reports to service_role/i);
  assert.doesNotMatch(migration, /create policy .* on public\.app_issue_reports\s+for\s+(?:update|delete)/i);
  assert.doesNotMatch(migration, /grant\s+insert\s+on table public\.app_issue_reports to authenticated/i);
});
