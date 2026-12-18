import Constants from 'expo-constants';
import { Platform } from 'react-native';

const LOCAL_BACKEND_PORT = 5001;

function validHttpOrigin(value: string | undefined): string | null {
  const candidate = value?.trim().replace(/\/$/, '');
  if (!candidate || /[\s,;]/.test(candidate)) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString().replace(/\/$/, '') : null;
  } catch {
    return null;
  }
}

/** Returns a usable origin even when a stale/malformed shell env overrides .env. */
export function backendBaseUrl(): string {
  const configured = validHttpOrigin(process.env.EXPO_PUBLIC_STUDOS_API_URL);
  if (configured) return configured;
  if (Platform.OS === 'web') return `http://localhost:${LOCAL_BACKEND_PORT}`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:${LOCAL_BACKEND_PORT}`;
  if (Platform.OS === 'android') return `http://10.0.2.2:${LOCAL_BACKEND_PORT}`;
  return `http://localhost:${LOCAL_BACKEND_PORT}`;
}
