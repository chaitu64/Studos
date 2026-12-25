const test = require('node:test');
const assert = require('node:assert/strict');

let resolvePdfPreviewSource;
let validatePdfDownload;
let normalizeDriveUrl;

test.before(async () => {
  ({ resolvePdfPreviewSource, validatePdfDownload } = await import('../src/features/study/utils/pdfPreviewSource.mjs'));
  ({ normalizeDriveUrl } = await import('../src/services/shared/storage/driveUrl.mjs'));
});

test('accepts common Drive share URLs and raw file IDs', () => {
  const id = '1a2B3c4D5e6F7g8H9i0J';
  for (const input of [
    `https://drive.google.com/file/d/${id}/view?usp=sharing`,
    `https://www.drive.google.com/file/d/${id}/preview`,
    `https://drive.google.com/open?id=${id}`,
    `https://drive.google.com/uc?export=download&id=${id}`,
    `https://drive.usercontent.google.com/download?id=${id}&export=download`,
    id,
  ]) {
    assert.deepEqual(normalizeDriveUrl(input), { id, url: `https://drive.google.com/file/d/${id}/view`, kind: 'file' });
    assert.equal(resolvePdfPreviewSource(input).kind, 'drive');
  }
});

test('rejects folders, malformed Drive links, and unsafe direct links', () => {
  assert.throws(() => resolvePdfPreviewSource('https://drive.google.com/drive/folders/1a2B3c4D5e6F7g8H9i0J'), /folder/);
  assert.throws(() => resolvePdfPreviewSource('https://drive.google.com/file/d/bad!id/view'), /valid Google Drive file ID/);
  assert.throws(() => resolvePdfPreviewSource('http://example.com/file.pdf'), /HTTPS/);
  assert.throws(() => resolvePdfPreviewSource('https://user:pass@example.com/file.pdf'), /HTTPS/);
});

test('accepts direct and signed Supabase PDF URLs without forwarding them to a third-party viewer', () => {
  const url = 'https://project.supabase.co/storage/v1/object/sign/private/notes.pdf?token=secret-value';
  const source = resolvePdfPreviewSource(url);
  assert.equal(source.kind, 'direct');
  assert.equal(source.downloadUrl, url);
  assert.equal(source.openUrl, url);
});

test('validates final download responses and reports restricted or non-PDF content', () => {
  assert.doesNotThrow(() => validatePdfDownload(200, 'application/pdf', 1024, 80 * 1024 * 1024));
  assert.doesNotThrow(() => validatePdfDownload(206, 'application/octet-stream', 1024, 80 * 1024 * 1024));
  assert.throws(() => validatePdfDownload(403, 'text/html', 500, 80 * 1024 * 1024), /private or restricted/);
  assert.throws(() => validatePdfDownload(200, 'text/html', 500, 80 * 1024 * 1024), /web page instead of a PDF/);
  assert.throws(() => validatePdfDownload(200, 'application/pdf', 90 * 1024 * 1024, 80 * 1024 * 1024), /too large/);
  assert.throws(() => validatePdfDownload(404, 'text/html', 500, 80 * 1024 * 1024), /no longer points/);
});
