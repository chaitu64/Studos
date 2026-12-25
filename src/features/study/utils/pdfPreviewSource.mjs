import { normalizeDriveUrl } from '../../../services/shared/storage/driveUrl.mjs';

const DRIVE_HOSTS = new Set(['drive.google.com', 'www.drive.google.com', 'drive.usercontent.google.com']);

export function resolvePdfPreviewSource(raw) {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('This resource does not have a PDF link.');
  const value = raw.trim();
  try {
    const drive = normalizeDriveUrl(value);
    if (drive.kind !== 'file') throw new Error('This link points to a Google Drive folder, not a PDF file.');
    return { kind: 'drive', id: drive.id, openUrl: drive.url, downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(drive.id)}` };
  } catch (driveError) {
    if (/^[A-Za-z0-9_-]{10,200}$/.test(value)) throw driveError;
    try {
      if (DRIVE_HOSTS.has(new URL(value).hostname.toLowerCase())) throw driveError;
    } catch (cause) {
      if (cause === driveError) throw driveError;
    }
  }
  let url;
  try { url = new URL(value); } catch { throw new Error('This PDF link is invalid.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('PDF links must use HTTPS and must not contain account credentials.');
  if (DRIVE_HOSTS.has(url.hostname.toLowerCase())) throw new Error('This Google Drive link is malformed or does not identify a file.');
  return { kind: 'direct', id: null, openUrl: url.toString(), downloadUrl: url.toString() };
}

export function validatePdfDownload(status, contentType, size, maxBytes) {
  if (status === 401 || status === 403) throw new Error('This PDF is private or restricted. Ask the owner to grant your account access, then retry.');
  if (status === 404) throw new Error('This PDF link no longer points to an available file.');
  if (!Number.isFinite(status) || status < 200 || status >= 300) throw new Error('The PDF server did not return a successful response. Check the link and try again.');
  if (Number.isFinite(size) && size > maxBytes) throw new Error('This PDF is too large to preview in the app (maximum 80 MB).');
  const type = String(contentType || '').split(';', 1)[0].trim().toLowerCase();
  if (type === 'text/html' || type === 'application/xhtml+xml') throw new Error('The link returned a web page instead of a PDF. The Drive file may require access or confirmation.');
  if (type && type !== 'application/pdf' && type !== 'application/x-pdf' && type !== 'application/octet-stream' && type !== 'binary/octet-stream') throw new Error('The link did not return a supported PDF document.');
}
