import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const connect = readFileSync(new URL('../src/components/connect/ConnectExperience.tsx', import.meta.url), 'utf8');
const services = readFileSync(new URL('../src/services/studentServicesService.ts', import.meta.url), 'utf8');
const requests = readFileSync(new URL('../src/services/studentContactRequestService.ts', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../backend/migrations/010_student_contact_requests.sql', import.meta.url), 'utf8');
const profile = readFileSync(new URL('../src/app/(tabs)/profile.tsx', import.meta.url), 'utf8');

test('Connect uses active verified service fields and keeps profile enrichment optional', () => {
  assert.match(services, /select\('id,provider_id,title,description,category,price_from,is_active,visibility,created_at'\)/);
  assert.match(services, /\.eq\('is_active', true\)/);
  assert.match(services, /const identity = resolved \? \{ type: resolved\.kind, id: providerId \}/);
  assert.doesNotMatch(services, /if \(!profile \|\| !providerId/);
});

test('Connect exposes only Services and Teammates with scoped search and filters', () => {
  assert.match(connect, /title: 'Services'/);
  assert.match(connect, /title: 'Teammates'/);
  assert.doesNotMatch(connect, /title: 'People'/);
  assert.match(connect, /placeholder=\{section === 'services' \? 'Search services/);
  assert.match(connect, /onPress=\{openFilters\}/);
  assert.match(connect, /onPress=\{\(\) => openCreate\(section === 'services' \? 'service' : 'opening'\)\}/);
  assert.match(connect, /<FlatList/);
  assert.match(connect, /Save service/);
  assert.match(connect, /Contact service provider/);
  assert.match(connect, /View profile/);
  assert.doesNotMatch(connect, />Browse</);
});

test('Connect uses a full-height active tab and wraps each card plus actions in one list item', () => {
  assert.match(connect, /safe: \{ flex: 1/);
  assert.match(connect, /testID="connect-active-content"/);
  assert.match(connect, /content: \{ flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch'/);
  assert.match(connect, /testID="connect-results-area"/);
  assert.match(connect, /resultsArea: \{ flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch'/);
  assert.match(connect, /testID="connect-results-list"/);
  assert.match(connect, /showsVerticalScrollIndicator=\{true\}/);
  assert.match(connect, /alwaysBounceVertical=\{true\}/);
  assert.match(connect, /nestedScrollEnabled=\{true\}/);
  assert.match(connect, /onLayout=\{\(event\) => setResultsViewportHeight/);
  assert.match(connect, /pagingEnabled=\{true\}/);
  assert.match(connect, /snapToInterval=\{resultsViewportHeight > 0 \? resultsViewportHeight \+ 11 : undefined\}/);
  assert.match(connect, /const stretchedListItemStyle = resultsViewportHeight > 0 \? \{ height: resultsViewportHeight \} : undefined/);
  assert.match(connect, /discoveryCard: \{ flex: 1, minHeight: 0/);
  assert.match(connect, /resultsList: \{ flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch'/);
  assert.match(connect, /contentContainerStyle=\{styles\.resultsContent\}/);
  assert.match(connect, /resultsContent: \{[^}]*flexGrow: 1/);
  assert.match(connect, /resultsContent: \{[^}]*paddingBottom: 20/);
  assert.match(connect, /listItem: \{ width: '100%', alignSelf: 'stretch', flexShrink: 0 \}/);
  assert.match(connect, /return <View style=\{\[styles\.listItem, stretchedListItemStyle\]\}>/);
  assert.doesNotMatch(connect, /singleServiceCard|singleTeamCard|singleDiscoveryCardMinHeight/);
});

test('Contact requests use the authenticated account and have pending-duplicate/RLS protections', () => {
  assert.match(requests, /auth\.getUser\(\)/);
  assert.match(requests, /submit_student_contact_request/);
  assert.match(migration, /student_contact_requests_active_unique/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /auth\.uid\(\) = requester_id or auth\.uid\(\) = recipient_id/);
  assert.match(migration, /auth\.uid\(\) = recipient_id and status = 'pending'/);
});

test('Profile is an Auth-owned portfolio, separate from Connect discovery', () => {
  assert.match(profile, /user\.shortBio/);
  assert.match(profile, /user\.skills/);
  assert.match(profile, /user\.interests/);
  assert.match(profile, /tab === 'work' \? 'Work' : tab === 'contributions' \? 'Contributions' : 'Saved'/);
  assert.match(profile, /Projects & Builds/);
  assert.match(profile, /Contributions/);
  assert.match(profile, /post\.author\.id === authenticatedId/);
  assert.match(profile, /studentDirectoryService\.portfolio\(\{ type: 'real', id: authenticatedId \}, onlySection/);
  assert.doesNotMatch(profile, /DiscoverySwipeCard|Swipe left/);
});
