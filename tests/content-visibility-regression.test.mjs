import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('content creation no longer selects or uploads post images', async () => {
  const [composer, app, postService, media] = await Promise.all([
    source('src/components/modals/PostComposerModal.tsx'),
    source('src/context/AppContext.tsx'),
    source('src/services/postService.ts'),
    source('src/services/postMediaService.ts'),
  ]);
  assert.doesNotMatch(composer, /ImagePicker|POST IMAGES|Choose images|setImages|images\.map/);
  assert.doesNotMatch(app, /uploadPostImages|image_urls/);
  assert.doesNotMatch(postService, /image_urls\s*:/);
  assert.doesNotMatch(media, /ImagePicker|\.upload\(/);
  assert.match(postService, /images:\s*row\.image_urls/); // Existing records remain renderable.
});

test('every supported creation form offers visibility and submits its selected value', async () => {
  const paths = [
    'src/components/modals/PostComposerModal.tsx',
    'src/components/home/CommunityRecordComposer.tsx',
    'src/app/ideahub/submit.tsx',
    'src/app/poll/create.tsx',
    'src/components/connect/ConnectExperience.tsx',
    'src/app/teams/create.tsx',
    'src/app/share-resource.tsx',
  ];
  for (const path of paths) {
    const content = await source(path);
    assert.match(content, /VisibilitySelector/, `${path} should render the shared selector`);
  }
  const [post, problem, ideas, service, poll, resource] = await Promise.all([
    source('src/services/postService.ts'),
    source('src/services/studentCommunityService.ts'),
    source('src/services/ideasService.ts'),
    source('src/services/studentServicesService.ts'),
    source('src/services/pollService.ts'),
    source('src/services/resourceApi.ts'),
  ]);
  for (const content of [post, problem, ideas, service, poll, resource]) assert.match(content, /visibility/);
});

test('database migration constrains public/private visibility and owner-gates direct reads and writes', async () => {
  const migration = await source('backend/migrations/031_public_private_content_visibility.sql');
  for (const table of ['posts', 'ideas', 'problems', 'help_requests', 'services', 'polls', 'study_resources', 'projects', 'teams', 'team_openings']) {
    assert.match(migration, new RegExp(`\\('${table}',`), `${table} should receive visibility`);
  }
  for (const action of ['select', 'insert', 'update', 'delete']) assert.match(migration, new RegExp(`item\.table_name \\|\\| '_visibility_${action}'`));
  assert.match(migration, /check \(visibility in \(''public'',''private''\)\)/);
  assert.match(migration, /p\.visibility='public' or p\.author_id=caller/);
  assert.match(migration, /to_regclass\('public\.problem_votes'\) is not null/);
  assert.match(migration, /select p\.id, 0::bigint, false, false, 0::bigint/);
});
