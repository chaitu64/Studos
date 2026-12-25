import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import type { Database } from '../../types/database';
import { fetchWithNetworkRetry } from '../../utils/networkErrors';

const expectedUrl = 'https://vkdviiwejdthsrgaxtsg.supabase.co';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const expectedProjectRef = 'vkdviiwejdthsrgaxtsg';
const configuredProjectRef = (() => {
  try { return url ? new URL(url).hostname.split('.')[0] : null; }
  catch { return null; }
})();
export const supabaseProjectRef = configuredProjectRef;
const supabaseProjectMatches = configuredProjectRef === expectedProjectRef;
export const supabaseConfigurationError = !url || !key
  ? 'Configure the public Supabase URL and anon key to use authentication.'
  : !supabaseProjectMatches || url !== expectedUrl
    ? 'This app build is connected to the wrong Supabase project. Rebuild it with the STUDOS project configuration.'
    : null;

// Keep local/demo screens usable when Supabase has not been configured. Auth
// and cloud services report an actionable configuration error when called.
export const supabaseConfigured = !supabaseConfigurationError;
const supabase = supabaseConfigured
  ? createClient<Database>(url!, key!, {
      auth: {
        ...(Platform.OS === 'web' ? {} : { storage: AsyncStorage }),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
      global: { fetch: fetchWithNetworkRetry },
    })
  : null;

export function requireSupabase() {
  if (!supabase) throw new Error(supabaseConfigurationError || 'Supabase is not configured.');
  return supabase;
}
