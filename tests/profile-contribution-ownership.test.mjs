import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const directory = read('../src/services/studentDirectoryService.ts');
const pdfQuery = read('../src/services/studyHubPdf.ts');
const home = read('../src/app/(tabs)/index.tsx');
const card = read('../src/components/home/HomeFeedItem.tsx');
const detail = read('../src/app/service/[id].tsx');
const interactions = read('../src/services/problemInteractionService.ts');
const migration = read('../backend/migrations/027_problem_interactions.sql');

test('profile contribution reads resolve the selected profile and scope each authored query by its Auth UUID', () => {
  assert.match(directory, /eq\('auth_user_id', identity\.id\)/);
  assert.match(directory, /eq\('id', identity\.id\)/);
  assert.match(directory, /const ownerAuthId = profile\.authUserId/);
  assert.match(directory, /getIdeas\(\{ authorId: ownerAuthId/);
  assert.match(directory, /problemsByAuthor\(ownerAuthId\)/);
  assert.match(directory, /helpRequestsByAuthor\(ownerAuthId\)/);
  assert.match(directory, /providerId: ownerAuthId/);
  assert.match(directory, /ownerId: ownerAuthId/);
  assert.match(directory, /\.eq\('author_id', ownerAuthId\)/);
  assert.match(directory, /\.eq\('owner_id', ownerAuthId\)/);
  assert.doesNotMatch(directory, /\.catch\([^)]*listStudyResources|from\('study_resources'\)\.select\('\*'\)/);
});

test('PDF contribution queries apply the explicit Auth UUID owner filter', () => {
  assert.match(pdfQuery, /ownerId\?: string/);
  assert.match(pdfQuery, /if \(filters\.ownerId\) query = query\.eq\('user_id', filters\.ownerId\)/);
});

test('accepted collaborations are distinct from authored ideas', () => {
  assert.match(directory, /item\(row, 'collaboration'/);
  assert.match(directory, /run\('Collaborations'/);
  assert.match(directory, /idea_collaborators/);
});

test('Home Feed categories and create options use the agreed community vocabulary', () => {
  for (const category of ['All', 'Posts', 'Ideas', 'Problems', 'Builds', 'Help Needed', 'Services', 'Polls']) assert.ok(home.includes(`'${category}'`));
  for (const option of ['Post', 'Idea', 'Problem', 'Build', 'Help Needed', 'Service', 'Poll']) assert.ok(home.includes(`CreateOption label="${option}"`));
  for (const removed of ['Project', 'PDF / Resource', 'Survey / Poll']) assert.ok(!home.includes(`CreateOption label="${removed}"`));
  assert.doesNotMatch(home, /study_resources/);
});

test('problem interaction cards call persisted actions and migration policies scope writes to Auth user', () => {
  for (const action of ['Upvote', 'Discuss', 'Suggest']) assert.ok(card.includes(`label="${action}"`));
  assert.match(card, /label=\{isSaved \? 'Saved' : 'Save'\}/);
  for (const relation of ['problem_votes', 'problem_saves', 'problem_suggestions']) assert.ok(interactions.includes(`'${relation}'`));
  assert.match(migration, /with check \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(migration, /with check \(\s*author_id = \(select auth\.uid\(\)\)/);
});

test('service detail route has a user-facing title and owner-only management actions', () => {
  assert.match(detail, /<Stack\.Screen options=\{\{ headerShown: false, title: 'Service Details' \}\}/);
  assert.match(detail, /const primaryButton = item \? \(\s*owner \? \(/);
  assert.match(detail, /accessibilityLabel="Manage service"/);
  assert.match(detail, /accessibilityLabel="Edit service"/);
  assert.match(detail, /studentServicesService\.remove\(String\(id\)\)/);
});

test('service detail uses an open content layout and a responsive academic facts grid', () => {
  assert.match(detail, /<View style=\{styles\.serviceOverview\}>/);
  assert.match(detail, /<Text style=\{styles\.categoryText\}>\{item\.category\}<\/Text>/);
  assert.match(detail, /<View style=\{styles\.priceRow\}>[\s\S]*?\{price\}[\s\S]*?Starting price/);
  assert.match(detail, /<View style=\{styles\.providerSection\}>/);
  assert.match(detail, /providerFacts: \{ flexDirection: 'row', flexWrap: 'wrap'/);
  assert.match(detail, /providerFactsNarrow: \{ flexDirection: 'column' \}/);
  assert.match(detail, /serviceTitle: \{[^}]*fontSize: 28/);
  assert.match(detail, /serviceTitleWide: \{ fontSize: 32/);
  assert.match(detail, /maxWidth: 850/);
  assert.doesNotMatch(detail, /offerPanel|purchasePanel|providerPanel|categoryBadge|sidebar/);
});
