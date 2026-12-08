import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useRouter, useSegments, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { requireSupabase, supabaseConfigured, supabaseConfigurationError } from '../services/supabase';
import { processAuthCallbackUrl } from '../services/authService';
import type { AuthCallbackOutcome } from '../services/authService';
import { authIdentityProfile, getStudentProfile } from '../services/profileService';

type ProfileRouteState = 'unloaded' | 'loading' | 'incomplete' | 'complete';
type AuthValue = { session: Session | null; loading: boolean; profileRouteState: ProfileRouteState; refreshProfileRouteState: () => Promise<void>; configurationError: string | null; authError: string | null; authCallback: AuthCallbackOutcome | null; processAuthCallback: (url: string) => Promise<AuthCallbackOutcome> };
const AuthContext = createContext<AuthValue>({ session: null, loading: true, profileRouteState: 'unloaded', refreshProfileRouteState: async () => {}, configurationError: null, authError: null, authCallback: null, processAuthCallback: async () => ({ status: 'ignored' }) });

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [profileRouteState, setProfileRouteState] = useState<ProfileRouteState>('unloaded');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authCallback, setAuthCallback] = useState<AuthCallbackOutcome | null>(null);
  const profileRequest = useRef(0);
  const router = useRouter();
  const segments = useSegments();
  const params = useLocalSearchParams<{ edit?: string }>();

  const processAuthCallback = React.useCallback(async (url: string) => {
    setAuthCallback(null);
    setAuthError(null);
    const result = await processAuthCallbackUrl(url);
    if (result.status !== 'ignored') {
      setAuthCallback(result);
      setAuthError(result.status === 'error' ? result.message : null);
    }
    return result;
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    const client = requireSupabase();
    let active = true;
    let receivedAuthEvent = false;
    const handleAuthUrl = (url: string | null) => {
      if (!url) return;
      void processAuthCallback(url).catch(() => {
        if (active) setAuthError('This sign-in link could not be completed. Request a new link and try again.');
      });
    };
    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event !== 'INITIAL_SESSION') receivedAuthEvent = true;
      setAuthError(null);
      setSession(nextSession);
      setLoading(false);
    });
    const syncAutoRefresh = (state: string | null) => {
      if (Platform.OS === 'web') return;
      const operation = state === 'active' ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh();
      void operation.catch(() => {
        if (active) setAuthError('Your session could not be refreshed. Please sign in again if you are asked.');
      });
    };
    const appStateSubscription = Platform.OS === 'web'
      ? null
      : AppState.addEventListener('change', syncAutoRefresh);
    if (Platform.OS !== 'web') syncAutoRefresh(AppState.currentState ?? null);
    client.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        if (active && !receivedAuthEvent) {
          setSession(data.session);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active && !receivedAuthEvent) {
          setSession(null);
          setAuthError('Your saved session could not be restored. Please sign in again.');
          setLoading(false);
        }
      })
    const linking = Linking.addEventListener('url', ({ url }) => handleAuthUrl(url));
    void Linking.getInitialURL().then((url) => handleAuthUrl(url ?? null)).catch(() => {
      if (active) setAuthError('The authentication link could not be opened. Return to login and try again.');
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
      linking.remove();
      appStateSubscription?.remove();
    };
  }, [processAuthCallback]);

  const currentUser = session?.user;
  const refreshProfileRouteState = React.useCallback(async () => {
    const request = ++profileRequest.current;
    const user = currentUser;
    if (!user) { setProfileRouteState('unloaded'); return; }
    const provider = String(user.app_metadata?.provider || '');
    if (!user.email_confirmed_at && provider !== 'google') {
      setProfileRouteState('incomplete');
      return;
    }
    setProfileRouteState('loading');
    try {
      const profile = await getStudentProfile(user.id, authIdentityProfile(user), user);
      if (request === profileRequest.current) setProfileRouteState(profile.onboardingCompleted ? 'complete' : 'incomplete');
    } catch (cause) {
      const error = cause as { code?: string; message?: string };
      if (__DEV__) console.warn('[STUDOS profile]', { operation: 'load onboarding state', relation: 'profiles', code: error.code || 'unknown', message: error.message || 'Profile could not be loaded.' });
      if (request === profileRequest.current) setProfileRouteState('incomplete');
    }
  }, [currentUser]);

  useEffect(() => {
    const timer = setTimeout(() => { void refreshProfileRouteState(); }, 0);
    return () => clearTimeout(timer);
  }, [refreshProfileRouteState]);

  useEffect(() => {
    if (loading || !supabaseConfigured) return;
    const first = segments[0] || 'index';
    const authRoutes = ['index', 'welcome', 'login', 'signup', 'forgot-password', 'reset-password', 'auth-callback', 'verify-email'];
    const inAuth = authRoutes.includes(first);
    if (!session) {
      if (!inAuth) router.replace('/login');
      return;
    }
    if (first === 'auth-callback' || first === 'reset-password') return;
    const provider = String(session.user.app_metadata?.provider || '');
    if (!session.user.email_confirmed_at && provider !== 'google') {
      if (first !== 'verify-email') router.replace({ pathname: '/verify-email', params: { email: session.user.email || '' } });
      return;
    }
    if (profileRouteState === 'loading' || profileRouteState === 'unloaded') return;
    if (profileRouteState === 'incomplete') {
      if (first !== 'onboarding') router.replace('/onboarding');
    } else if ((inAuth || first === 'onboarding') && !(first === 'onboarding' && params.edit === '1')) {
      router.replace('/(tabs)');
    }
  }, [loading, router, segments, session, profileRouteState, params.edit]);

  const value = useMemo(() => ({
    session,
    loading,
    profileRouteState,
    refreshProfileRouteState,
    configurationError: supabaseConfigurationError,
    authError,
    authCallback,
    processAuthCallback,
  }), [session, loading, profileRouteState, refreshProfileRouteState, authError, authCallback, processAuthCallback]);
  if (loading || (session && (profileRouteState === 'loading' || profileRouteState === 'unloaded'))) return <View style={styles.loading}><ActivityIndicator color="#FF3B30" /><Text style={styles.text}>Restoring your STUDOS profile…</Text></View>;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
const styles = StyleSheet.create({ loading: { flex: 1, backgroundColor: '#090B0F', alignItems: 'center', justifyContent: 'center', gap: 12 }, text: { color: '#A5ACBA', fontSize: 14 } });
