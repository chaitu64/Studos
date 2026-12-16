export type FaviconSource = { origin: string; hostname: string; uri: string };
const failedFavicons = new Set<string>();
const successfulFavicons = new Set<string>();

export function resolveFaviconSource(websiteUrl: string): FaviconSource | null {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(websiteUrl) ? websiteUrl : `https://${websiteUrl}`);
    const hostname = url.hostname;
    const origin = url.origin;
    if (url.protocol !== 'https:' || !hostname.includes('.') || origin === 'null') return null;
    return { origin, hostname, uri: `${origin}/favicon.ico` };
  } catch { return null; }
}

export function faviconFailed(uri: string) { return failedFavicons.has(uri); }
export function markFaviconFailed(uri: string) { failedFavicons.add(uri); }
export function markFaviconLoaded(uri: string) { successfulFavicons.add(uri); }
export function faviconLoaded(uri: string) { return successfulFavicons.has(uri); }
