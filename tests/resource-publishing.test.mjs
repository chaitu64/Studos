import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { normalizeDriveUrl } from '../src/services/shared/storage/driveUrl.mjs';
import { buildV2AcademicResourcePayload } from '../src/services/v2/academic/v2AcademicResourcePayload.mjs';
import { runSingleFlight } from '../src/services/v2/services/submissionGuard.mjs';
import { buildV2ServicePayload } from '../src/services/v2/services/v2ServicePayload.mjs';

test('Share Study PDF and its visibility selector contain no nested interactive controls', () => {
  for (const file of ['src/app/share-resource.tsx', 'src/components/ui/VisibilitySelector.tsx']) {
    const source = ts.createSourceFile(file, readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const controls = new Set(['Pressable', 'TouchableOpacity', 'TouchableHighlight']);
    const visit = (node, parentControl = null) => {
      if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
        const element = ts.isJsxElement(node) ? node.openingElement : node;
        const name = element.tagName.getText(source);
        if (controls.has(name)) {
          assert.equal(parentControl, null, `${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}: nested ${name} inside ${parentControl}`);
          parentControl = name;
        }
      }
      ts.forEachChild(node, (child) => visit(child, parentControl));
    };
    visit(source);
  }
});

test('Google Drive file links are canonicalized and folders or unsafe links are rejected', () => {
  assert.deepEqual(normalizeDriveUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing'), {
    id: '1AbCdEfGhIjKlMnOp', url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view', kind: 'file',
  });
  assert.equal(normalizeDriveUrl('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp').kind, 'folder');
  assert.throws(() => normalizeDriveUrl('http://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view'), /HTTPS/i);
  assert.throws(() => normalizeDriveUrl('https://drive.google.com.evil.test/file/d/1AbCdEfGhIjKlMnOp/view'), /HTTPS/i);
  assert.throws(() => normalizeDriveUrl('not a link'), /valid Google Drive/i);
});

test('V2 resource payload maps all create_content resource fields and optional learning links', () => {
  const payload = buildV2AcademicResourcePayload({
    title: '  Data structures notes ', subject: ' Algorithms ', resourceType: 'Notes',
    semester: ' 4 ', studyYear: 2, degree: 'B.Tech', driveUrl: 'https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp',
    youtubeLink: ' https://youtube.com/watch?v=abc ', chatgptLink: ' https://chatgpt.com/share/abc ', visibility: 'private',
  });
  assert.deepEqual(payload, {
    title: 'Data structures notes', description: '', visibility: 'private',
    details: {
      subject: 'Algorithms', resource_type: 'Notes', external_url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view',
      external_file_id: '1AbCdEfGhIjKlMnOp', semester: '4', study_year: 2, degree: 'B.Tech', institution_id: null,
      youtube_link: 'https://youtube.com/watch?v=abc', chatgpt_link: 'https://chatgpt.com/share/abc',
    },
  });
  assert.equal('legacy_college' in payload.details, false, 'create_content does not currently allow legacy_college');
  assert.equal(buildV2AcademicResourcePayload({ title: 'Valid', subject: 'Physics', resourceType: 'PDF', driveUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view' }).visibility, 'public');
});

test('V2 resource payload rejects missing required fields and invalid Drive folders', () => {
  const base = { title: 'Valid title', subject: 'Physics', resourceType: 'Notes', driveUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view' };
  assert.throws(() => buildV2AcademicResourcePayload({ ...base, title: ' ' }), /title/i);
  assert.throws(() => buildV2AcademicResourcePayload({ ...base, subject: ' ' }), /subject/i);
  assert.throws(() => buildV2AcademicResourcePayload({ ...base, resourceType: '' }), /category/i);
  assert.throws(() => buildV2AcademicResourcePayload({ ...base, driveUrl: 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp' }), /file link/i);
});

test('service payload rejects missing required title, description, and category', () => {
  const base = { title: 'Web service', description: 'Build and review a responsive website.', category: 'Development', priceFrom: 0 };
  assert.throws(() => buildV2ServicePayload({ ...base, title: '' }), /title/i);
  assert.throws(() => buildV2ServicePayload({ ...base, description: '' }), /description/i);
  assert.throws(() => buildV2ServicePayload({ ...base, category: '' }), /category/i);
});

test('resource submission returns only after server confirmation and shares duplicate taps', async () => {
  const lock = { current: null };
  let writes = 0;
  let confirm;
  const submit = () => runSingleFlight(lock, async () => {
    writes += 1;
    await new Promise((resolve) => { confirm = resolve; });
    return { id: 'v2-resource-id', serverConfirmed: true };
  });
  const first = submit();
  const duplicate = submit();
  await Promise.resolve();
  assert.equal(writes, 1);
  confirm();
  assert.deepEqual(await Promise.all([first, duplicate]), [
    { id: 'v2-resource-id', serverConfirmed: true },
    { id: 'v2-resource-id', serverConfirmed: true },
  ]);
});

test('resource submission errors propagate, do not become success, and permit a safe retry', async () => {
  const lock = { current: null };
  const backendError = new Error('V2 publish_content authorization denied');
  await assert.rejects(runSingleFlight(lock, async () => { throw backendError; }), (error) => error === backendError);
  const retry = await runSingleFlight(lock, async () => ({ id: 'confirmed-resource', serverConfirmed: true }));
  assert.deepEqual(retry, { id: 'confirmed-resource', serverConfirmed: true });
});
