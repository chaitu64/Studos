import Constants from 'expo-constants';
import { Platform } from 'react-native';

function platformDefault(): string {
  if (Platform.OS === 'web') return 'http://localhost:5001';
  if (Platform.OS === 'android') return 'http://10.0.2.2:5001';
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host && host !== '0.0.0.0' ? `http://${host}:5001` : 'http://localhost:5001';
}

/** Resolve one API origin. Comma-separated candidates are rejected instead of
 * being passed to fetch as a malformed URL. */
export function backendApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_STUDOS_API_URL?.trim();
  const candidate = configured || platformDefault();
  if (candidate.includes(',')) throw new Error('EXPO_PUBLIC_STUDOS_API_URL must contain exactly one URL.');
  let url: URL;
  try { url = new URL(candidate); } catch { throw new Error('EXPO_PUBLIC_STUDOS_API_URL must be a valid absolute URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.hostname === '0.0.0.0'
    || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new Error('EXPO_PUBLIC_STUDOS_API_URL must be an HTTP(S) origin and cannot use 0.0.0.0.');
  }
  return url.origin.replace(/\/$/, '');
}

export function backendApiUrl(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${backendApiBaseUrl()}${suffix}`;
}
