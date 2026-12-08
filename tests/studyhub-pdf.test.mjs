import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const query = read('src/services/studyHubPdf.ts');
const api = read('src/services/resourceApi.ts');

test('Study Hub uses the current 14-column study_resources contract', () => {
  for (const field of ['id', 'user_id', 'title', 'category', 'subject', 'college', 'degree', 'study_year', 'semester', 'drive_url', 'drive_file_id', 'youtube_link', 'chatgpt_link', 'created_at']) assert.match(query + api, new RegExp(`\\b${field}\\b`));
  assert.match(query, /drive\.id === row\.drive_file_id/);
  assert.match(query, /dedupeStudyPdfs/);
  assert.doesNotMatch(query + api, /study_resource_links|pdf_file_name|pdf_link|file_size_mb|source_folder_url|rights_confirmed_at|updated_at|search_document/);
});

test('Study Hub list queries remain bounded and search current PDF fields', () => {
  assert.match(query, /Math\.min\(Math\.max\(filters\.limit \|\| 24, 1\), 50\)/);
  assert.match(query, /\.range\(offset, offset \+ limit - 1\)/);
  assert.match(query, /filters\.search\?\.normalize\('NFKC'\)/);
  assert.match(query, /title\.ilike\.\$\{pattern\},subject\.ilike\.\$\{pattern\},category\.ilike\.\$\{pattern\},college\.ilike\.\$\{pattern\},degree\.ilike\.\$\{pattern\}/);
  assert.match(api, /export async function listAllStudyResources/);
});

test('resource creation validates Drive IDs and study year, normalizes optional links, and handles duplicate IDs', () => {
  assert.match(api, /drive_file_id: drive\.id/);
  assert.match(api, /normalizedStudyYear\(input\.study_year\)/);
  assert.match(api, /normalizeResourceLinkUrl\('youtube'/);
  assert.match(api, /normalizeResourceLinkUrl\('chatgpt'/);
  assert.match(api, /23505/);
  assert.match(api, /\[Study Hub database error\]/);
  assert.match(api, /\.insert\(payload\)\.select\(RESOURCE_COLUMNS\)\.single\(\)/);
});
