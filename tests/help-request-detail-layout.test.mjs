import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const detail = await readFile(new URL('../src/app/community/[kind]/[id].tsx', import.meta.url), 'utf8');
const communityService = await readFile(new URL('../src/services/studentCommunityService.ts', import.meta.url), 'utf8');
const commentsMigration = await readFile(new URL('../backend/migrations/032_help_request_comments.sql', import.meta.url), 'utf8');

test('help request details prioritize the request and keep requester identity compact', () => {
  const branchStart = detail.indexOf('{kind === \'help\' && helpRequest ? (');
  const branchEnd = detail.indexOf(') : (', branchStart);
  assert.notEqual(branchStart, -1);
  assert.notEqual(branchEnd, -1);
  const helpLayout = detail.slice(branchStart, branchEnd);

  const contentOrder = [
    'styles.helpHeading',
    '{requesterIdentity}',
    'Description</Text>',
    'Attachments & links</Text>',
    '>REQUEST TYPE</Text>',
    '>SKILLS NEEDED</Text>',
    'Comments ({helpCommentCount})',
  ];
  let previousIndex = -1;
  for (const marker of contentOrder) {
    const index = helpLayout.indexOf(marker);
    assert.ok(index > previousIndex, `expected ${marker} after the previous Help Request section`);
    previousIndex = index;
  }

  assert.match(detail, /<Text style=\{styles\.helpProfileActionText\}>View profile<\/Text>/);
  assert.match(detail, /Avatar uri=\{helpRequest\.author\.avatar\} name=\{helpRequest\.author\.name\} size=\{38\}/);
  assert.match(detail, /router\.push\(`\/student\/\$\{helpRequest\.author\.identity\.type\}\/\$\{helpRequest\.author\.id\}`/);
  assert.doesNotMatch(helpLayout, /College|Program|Department|Academic year|REQUESTER INFORMATION|helpSidebar/);
  assert.doesNotMatch(helpLayout, /styles\.(?:heroCard|sectionCard|authorFact)/);
  assert.match(detail, /const wideLayout = width >= 768/);
  assert.match(detail, /helpContent: \{ width: '100%', maxWidth: 900/);
});

test('help request comments and bookmarks use persistent Supabase services', () => {
  assert.match(communityService, /from\('help_request_comments'\)[\s\S]*?\.order\('created_at', \{ ascending: true \}\)/);
  assert.match(communityService, /addHelpRequestComment/);
  assert.match(communityService, /updateHelpRequestComment/);
  assert.match(communityService, /deleteHelpRequestComment/);
  assert.match(communityService, /from\('help_request_saves'\)/);
  assert.match(communityService, /isSavedByViewer: saved\.has\(data\.id\)/);
  assert.match(detail, /studentCommunityService\.toggleHelpSaved\(helpRequest\.id\)/);
  assert.match(detail, /studentCommunityService\.addHelpRequestComment\(helpRequest\.id, helpCommentText\)/);
  assert.match(detail, /studentCommunityService\.updateHelpRequestComment/);
  assert.match(detail, /studentCommunityService\.deleteHelpRequestComment/);
  assert.match(detail, /maxLength=\{4000\}/);
  assert.match(detail, /KeyboardAvoidingView/);
});

test('help request comments migration enforces parent visibility and author ownership', () => {
  assert.match(commentsMigration, /references public\.help_requests\(id\) on delete cascade/);
  assert.match(commentsMigration, /references auth\.users\(id\) on delete cascade/);
  assert.match(commentsMigration, /create index if not exists help_request_comments_thread_idx/);
  assert.match(commentsMigration, /author_id = \(select auth\.uid\(\)\)/);
  assert.match(commentsMigration, /request\.visibility = 'public' or request\.author_id = \(select auth\.uid\(\)\)/);
  assert.match(commentsMigration, /grant select, insert, update, delete/);
});

test('help request actions and existing Problem interactions remain available', () => {
  assert.match(detail, /accessibilityLabel="Offer Help"/);
  assert.match(detail, /Ionicons name="hand-right-outline"/);
  assert.match(detail, /accessibilityLabel=\{helpRequest\.isSavedByViewer \? 'Remove saved request' : 'Save request'\}/);
  assert.match(detail, /More Help Request actions/);
  assert.match(detail, /Share request/);
  assert.match(detail, /Report request/);
  assert.match(detail, /Edit request/);
  assert.match(detail, /Delete request/);
  assert.match(detail, /chatService\.startOrRequest\(helpRequest\.authorId/);
  assert.match(detail, /You cannot offer help to yourself/);
  assert.match(detail, /result\.kind === 'conversation'/);
  assert.match(detail, /result\.kind === 'pending'/);
  assert.match(detail, /toggleProblemVote/);
  assert.match(detail, /toggleProblemSave/);
  assert.match(detail, /Discussion & suggestions/);
  assert.match(detail, /submitSuggestion/);
});
