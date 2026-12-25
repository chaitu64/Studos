/** Normalize a Google Drive sharing link to a canonical file or folder URL. */
export function normalizeDriveUrl(input) {
  if (typeof input !== 'string') throw new Error('Enter a valid Google Drive sharing URL or file ID.');
  const value = input.trim();
  if (/^[A-Za-z0-9_-]{10,200}$/.test(value)) {
    return { id: value, url: `https://drive.google.com/file/d/${value}/view`, kind: 'file' };
  }
  let url;
  try { url = new URL(value); } catch { throw new Error('Enter a valid Google Drive sharing URL.'); }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (url.protocol !== 'https:' || !['drive.google.com', 'drive.usercontent.google.com'].includes(host) || url.port || url.username || url.password) throw new Error('Use an HTTPS Google Drive file link.');
  const folderMatch = url.pathname.match(/^\/drive\/folders\/([A-Za-z0-9_-]+)\/?$/);
  const folderId = folderMatch?.[1];
  if (folderId && /^[A-Za-z0-9_-]{10,200}$/.test(folderId)) {
    return { id: folderId, url: `https://drive.google.com/drive/folders/${folderId}`, kind: 'folder' };
  }
  let id = null;
  const pathMatch = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/(?:view|preview|edit))?\/?$/);
  if (pathMatch) id = pathMatch[1];
  else if (url.pathname === '/open' || url.pathname === '/uc' || (host === 'drive.usercontent.google.com' && url.pathname === '/download')) id = url.searchParams.get('id');
  if (!id || !/^[A-Za-z0-9_-]{10,200}$/.test(id)) throw new Error('This link does not contain a valid Google Drive file ID.');
  return { id, url: `https://drive.google.com/file/d/${id}/view`, kind: 'file' };
}
