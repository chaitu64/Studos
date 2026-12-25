function parseHttpsUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url;
  } catch { return null; }
}

export function normalizeGrabCadProfileUrl(value: string): string | null {
  const candidate = value.trim();
  const url = parseHttpsUrl(candidate);
  if (!url || url.hostname.toLowerCase() !== 'grabcad.com' || !/^\/[A-Za-z0-9._-]+\/?$/.test(url.pathname) || url.search || url.hash) return null;
  return `https://grabcad.com${url.pathname.replace(/\/$/, '')}`;
}

export function normalizeGrabCadProjectUrl(value: string): string | null {
  const url = parseHttpsUrl(value);
  if (!url || (url.hostname.toLowerCase() !== 'grabcad.com' && !url.hostname.toLowerCase().endsWith('.grabcad.com')) || url.pathname.split('/').filter(Boolean).length < 2 || url.search || url.hash) return null;
  return url.toString();
}

export function normalizeGrabCadPreviewUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const url = parseHttpsUrl(trimmed);
  return url && url.hostname.includes('.') ? url.toString() : null;
}

export function parseStudentMetric(value: string): { valid: boolean; value: number | null } {
  if (!value.trim()) return { valid: true, value: null };
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return { valid: false, value: null };
  return { valid: true, value: parsed };
}
