import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const route = read('src/app/resource/[id].tsx');
const preview = read('src/components/home/DrivePdfPreview.tsx');
const linksAction = read('src/components/resources/LearningResourcesAction.tsx');
const list = read('src/app/academic-library/index.tsx');
const saved = read('src/app/saved.tsx');
const search = read('src/app/search/index.tsx');
const home = read('src/app/(tabs)/index.tsx');
const card = read('src/components/home/ResourceCard.tsx');
const readerRoute = read('src/navigation/resourceReader.ts');
const resourceApi = read('src/services/resourceApi.ts');
const profile = read('src/app/(tabs)/profile.tsx');

test('Study Hub list, saved content, search and Home navigate to the PDF detail route', () => {
  assert.match(list, /router\.push\(resourceReaderRoute\(item\)\)/);
  assert.match(saved, /router\.push\(resourceReaderRoute\(resource\)\)/);
  assert.match(search, /router\.push\(resourceReaderRoute\(resource\)\)/);
  assert.match(home, /router\.push\(resourceReaderRoute\(entry\.data\.document\)\)/);
  assert.match(readerRoute, /pathname: '\/resource\/\[id\]'/);
  assert.match(readerRoute, /params: \{ id: resource\.id, pdfUrl: drive\.url/);
  assert.match(card, /onPress=\{onOpen\}/);
});

test('PDF detail fetches the canonical row, previews Drive and shows actual database metadata', () => {
  assert.match(route, /fetchResource\(resourceId\)/);
  assert.match(route, /<DrivePdfPreview url=\{resource\.pdfUrl[^>]*readerMode/);
  assert.match(route, /resource\.college/);
  assert.match(route, /resource\.degree/);
  assert.match(route, /resource\.studyYear/);
  assert.match(route, /Open in Google Drive/);
  assert.match(route, /accessibilityLabel="Resource information"/);
  assert.match(route, /accessibilityLabel=\{`Open \$\{link\.label\} link`\}/);
  assert.match(route, /accessibilityLabel="Open PDF in Google Drive"/);
  assert.doesNotMatch(route, /Full Screen|Study Hub heading|Google Drive hosts/);
});

test('PDF can be bookmarked and owner can edit or remove their own row', () => {
  assert.match(route, /saveResource\(resource\.id, !previous\)/);
  assert.match(route, /Remove saved PDF/);
  assert.match(route, /session\?\.user\.id === resource\.uploader\.id/);
  assert.match(route, /pathname: '\/share-resource'/);
  assert.match(route, /removeStudyResource\(resourceId\)/);
  assert.match(resourceApi, /\.eq\('user_id', user\.id\)/);
});

test('Supplementary links come from study_resources and require no secondary links table', () => {
  const form = read('src/app/share-resource.tsx');
  assert.match(route, /updateStudyResource\(resource\.id, \{ youtube_link: youtube, chatgpt_link: chatgpt \}\)/);
  assert.match(route, /owner \? <MenuAction icon="create-outline" label="Edit resource"/);
  assert.match(form, /youtube_link: youtubeLink\.trim\(\) \|\| null/);
  assert.match(form, /chatgpt_link: chatgptLink\.trim\(\) \|\| null/);
  assert.match(linksAction, /resource\.youtubeLink/);
  assert.match(linksAction, /resource\.chatgptLink/);
  assert.match(linksAction, /Watch YouTube/);
  assert.match(linksAction, /Open ChatGPT/);
  assert.doesNotMatch(form + linksAction + resourceApi, /study_resource_links/);
});

test('Add and Edit PDF forms support optional YouTube and ChatGPT links', () => {
  const form = read('src/app/share-resource.tsx');
  assert.match(form, /setYoutubeLink\(resource\.youtubeLink \|\| ''\)/);
  assert.match(form, /Add learning links \(optional\)/);
  assert.match(form, /Checking resource availability/);
  assert.match(form, /accessibilityLabel="YouTube related link" value=\{youtubeLink\}/);
  assert.match(form, /accessibilityLabel="ChatGPT shared conversation link" value=\{chatgptLink\}/);
  assert.match(form, /normalizeResourceLinkUrl\('youtube', youtubeLink\)/);
  assert.match(form, /normalizeResourceLinkUrl\('chatgpt', chatgptLink\)/);
  assert.match(form, /youtube_link: youtubeLink\.trim\(\) \|\| null/);
  assert.match(form, /chatgpt_link: chatgptLink\.trim\(\) \|\| null/);
  assert.match(form, /Add learning links \(optional\)/);
});

test('sharing a PDF refreshes the active Study Hub, search results and Profile contributions', () => {
  const form = read('src/app/share-resource.tsx');
  assert.match(form, /notifyStudyResourceChanged\(\)/);
  assert.match(form, /router\.replace\(\{ pathname: '\/academic-library', params: \{ sharedResource: saved\.id \} \}/);
  assert.match(form, /PDF already shared\./);
  assert.match(form, /View PDF/);
  assert.match(list, /subscribeStudyResourceChanges/);
  assert.match(search, /subscribeStudyResourceChanges/);
  assert.match(profile, /subscribeStudyResourceChanges\(\(\) => \{\s*if \(section === 'contributions'\) void loadPortfolio\(\)/);
});

test('Study resource API sends only current database columns and preserves database-generated IDs', () => {
  assert.match(resourceApi, /const RESOURCE_COLUMNS = 'id,user_id,title,category,subject,college,degree,study_year,semester,drive_url,drive_file_id,youtube_link,chatgpt_link,visibility,created_at'/);
  assert.match(resourceApi, /\.insert\(payload\)\.select\(RESOURCE_COLUMNS\)\.single\(\)/);
  assert.match(resourceApi, /drive_file_id: drive\.id/);
  assert.match(resourceApi, /study_year: normalizedStudyYear/);
  assert.doesNotMatch(resourceApi, /pdf_file_name|pdf_link|file_size_mb|source_folder_url|rights_confirmed_at|search_document|study_resource_links/);
  assert.match(resourceApi, /23505/);
  assert.match(resourceApi, /\[Study Hub database error\]/);
});

test('PDF preview offers retry and external-open fallback on Android and web', () => {
  assert.match(preview, /Retry preview/);
  assert.match(preview, /Open in Drive/);
  assert.match(preview, /Platform\.OS === 'web' \?/);
  assert.match(preview, /<WebView/);
  assert.match(preview, /source=\{\{ uri: previewUrl \}\}/);
});
