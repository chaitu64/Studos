import * as FileSystem from 'expo-file-system/legacy';
import { resolvePdfPreviewSource, validatePdfDownload } from './pdfPreviewSource.mjs';

const MAX_PDF_BYTES = 80 * 1024 * 1024;
const MAX_CACHE_BYTES = 240 * 1024 * 1024;
const MAX_CACHE_FILES = 12;
const MAX_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const inFlight = new Map<string, Promise<string>>();

function cacheHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

async function trimCache(keepUri?: string) {
  const directory = FileSystem.cacheDirectory;
  if (!directory) return;
  const names = await FileSystem.readDirectoryAsync(directory).catch(() => [] as string[]);
  const files = await Promise.all(names.filter((name) => name.startsWith('studos-study-pdf-') && name.endsWith('.pdf')).map(async (name) => {
    const uri = `${directory}${name}`;
    const info = await FileSystem.getInfoAsync(uri).catch(() => null);
    return info?.exists && !info.isDirectory ? { uri, size: info.size || 0, modified: info.modificationTime || 0 } : null;
  }));
  const existing = files.filter((item): item is { uri: string; size: number; modified: number } => Boolean(item)).sort((a, b) => a.modified - b.modified);
  const now = Date.now() / 1000;
  let total = existing.reduce((sum, file) => sum + file.size, 0);
  let count = existing.length;
  for (const file of existing) {
    if (file.uri === keepUri) continue;
    const tooOld = file.modified > 0 && now - file.modified > MAX_CACHE_AGE_MS / 1000;
    if (!tooOld && count < MAX_CACHE_FILES && total <= MAX_CACHE_BYTES) continue;
    await FileSystem.deleteAsync(file.uri, { idempotent: true }).catch(() => undefined);
    total -= file.size;
    count -= 1;
  }
}

async function validatePdfHead(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
    if (response.status === 405 || response.status === 501) return;
    let finalUrl: URL;
    try { finalUrl = new URL(response.url || url); } catch { throw new Error('The PDF link redirected to an invalid address.'); }
    if (finalUrl.protocol !== 'https:' || finalUrl.username || finalUrl.password) throw new Error('The PDF link redirected to an unsafe address.');
    const contentType = response.headers.get('content-type') || undefined;
    const contentLength = Number(response.headers.get('content-length'));
    validatePdfDownload(response.status, contentType, Number.isFinite(contentLength) ? contentLength : 0, MAX_PDF_BYTES);
  } catch (cause) {
    if (cause instanceof Error && /restricted|web page|unsafe address|invalid address|too large|no longer points|successful response|supported PDF/.test(cause.message)) throw cause;
    // Some PDF hosts reject HEAD requests while supporting a normal download.
    // The actual download below still checks its final status and content type.
  } finally {
    clearTimeout(timeout);
  }
}

async function downloadPdf(url: string, cacheKey: string) {
  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error('Local PDF preview storage is unavailable on this device.');
  const uri = `${directory}studos-study-pdf-${cacheHash(cacheKey)}.pdf`;
  const cached = await FileSystem.getInfoAsync(uri).catch(() => null);
  if (cached?.exists && !cached.isDirectory && (cached.size || 0) > 0 && (cached.size || 0) <= MAX_PDF_BYTES) {
    await trimCache(uri);
    return uri;
  }
  if (cached?.exists) await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  await trimCache(uri);
  await validatePdfHead(url);
  let result: FileSystem.FileSystemDownloadResult;
  try {
    result = await FileSystem.downloadAsync(url, uri, { headers: { Accept: 'application/pdf,application/octet-stream;q=0.9,*/*;q=0.1' } });
  } catch {
    throw new Error('Could not download this PDF. Check your connection and sharing permissions, then retry.');
  }
  try {
    const info = await FileSystem.getInfoAsync(uri);
    const contentType = Object.entries(result.headers || {}).find(([key]) => key.toLowerCase() === 'content-type')?.[1];
    if (!info.exists || info.isDirectory || !info.size) throw new Error('The PDF server returned an empty file.');
    validatePdfDownload(result.status, contentType, info.size || 0, MAX_PDF_BYTES);
  } catch (cause) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    throw cause;
  }
  await trimCache(uri);
  return uri;
}

export async function prepareStudyPdf(url: string, cacheKey?: string) {
  const source = resolvePdfPreviewSource(url);
  const key = cacheKey ? `${cacheKey}|${source.downloadUrl}` : source.downloadUrl;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const task = downloadPdf(source.downloadUrl, key).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}

export { resolvePdfPreviewSource };
