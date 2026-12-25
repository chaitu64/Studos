import { normalizeHashtag } from '@/utils/hashtag';

export function normalizePostTag(value: string) {
  return normalizeHashtag(value);
}

export function appendUniqueChips(
  current: string[],
  candidates: string[],
  normalize: (value: string) => string = (value) => value.trim(),
) {
  const result = [...current];
  const existing = new Set(current.map((value) => normalize(value).toLocaleLowerCase()));

  candidates.forEach((candidate) => {
    const value = normalize(candidate);
    const key = value.toLocaleLowerCase();
    if (!key || existing.has(key)) return;
    existing.add(key);
    result.push(value);
  });

  return result;
}

export function splitChipInput(value: string) {
  const segments = value.split(',');
  if (segments.length === 1) return { committed: [], draft: value };
  return { committed: segments.slice(0, -1), draft: segments[segments.length - 1] };
}

export function isValidHttpsUrl(value: string) {
  const trimmedValue = value.trim();
  if (!/^https:\/\//i.test(trimmedValue)) return false;
  try {
    const url = new URL(trimmedValue);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function parseHttpsLinks(value: string) {
  const links = value.split(/[\n,\s]+/).map((link) => link.trim()).filter(Boolean);
  if (links.some((link) => !isValidHttpsUrl(link))) {
    throw new Error('Supporting links must be valid HTTPS URLs.');
  }
  return [...new Set(links)];
}

export function appendUniqueLinks(current: string[], candidates: string[]) {
  const result = [...current];
  const existing = new Set(current.map((link) => link.trim()));
  candidates.forEach((candidate) => {
    const link = candidate.trim();
    if (!link || existing.has(link)) return;
    existing.add(link);
    result.push(link);
  });
  return result;
}
