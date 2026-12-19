import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useRouter, useSegments, useLocalSearchParams } from 'expo-router';
import { AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { requireSupabase, supabaseConfigured, supabaseConfigurationError } from '../services/shared/supabase';
import { processAuthCallbackUrl } from '../services/shared/auth/authService';
import type { AuthCallbackOutcome } from '../services/shared/auth/authService';
import { authIdentityProfile, getStudentProfile } from '../services/shared/profiles/profileService';
import { Colors } from '../constants/theme';
import { FeedCardSkeleton, Skeleton, SkeletonGroup } from '../components/ui/Skeleton';
import type { UserProfile } from '../types/index';
import { getAuthSessionTransition, isCurrentProfileRequest, shouldBlockAuthenticatedTree } from './authLifecycle';

type ProfileRouteState = 'unloaded' | 'loading' | 'incomplete' | 'complete' | 'unavailable';
type AuthValue = {
  session: Session | null;
  profile: UserProfile | null;
  profileError: string | null;
  loading: boolean;
  profileRouteState: ProfileRouteState;
  refreshProfileRouteState: (profile?: UserProfile) => Promise<void>;
  configurationError: string | null;
  authError: string | null;
  authCallback: AuthCallbackOutcome | null;
  processAuthCallback: (url: string) => Promise<AuthCallbackOutcome>;
};
const AuthContext = createContext<AuthValue>({ session: null, profile: null, profileError: null, loading: true, profileRouteState: 'unloaded', refreshProfileRouteState: async () => {}, configurationError: null, authError: null, authCallback: null, processAuthCallback: async () => ({ status: 'ignored' }) });

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [profileRouteState, setProfileRouteState] = useState<ProfileRouteState>('unloaded');
  const [profileResolvedUserId, setProfileResolvedUserId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authCallback, setAuthCallback] = useState<AuthCallbackOutcome | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const profileResolvedUserIdRef = useRef<string | null>(null);
  const profileRequestId = useRef(0);
  const profileRequest = useRef<{ userId: string; requestId: number; promise: Promise<void> } | null>(null);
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

  const refreshProfileRouteState = React.useCallback(async (updatedProfile?: UserProfile) => {
    const user = sessionRef.current?.user;
    if (!user) {
      profileRequestId.current += 1;
      profileRequest.current = null;
      profileResolvedUserIdRef.current = null;
      setProfileResolvedUserId(null);
      setProfile(null);
      setProfileError(null);
      setProfileRouteState('unloaded');
      return;
    }

    if (updatedProfile && updatedProfile.id !== user.id) {
      throw new Error('Cannot apply a profile for a different authenticated user.');
    }

    if (updatedProfile) {
      const pendingRequest = profileRequest.current;
      if (pendingRequest?.userId === user.id) {
        profileRequestId.current += 1;
        await pendingRequest.promise;
      }
      if (sessionRef.current?.user.id !== user.id) return;
      profileRequest.current = null;
      profileResolvedUserIdRef.current = user.id;
      setProfileResolvedUserId(user.id);
      setProfile(updatedProfile);
      setProfileError(null);
      setProfileRouteState(updatedProfile.onboardingCompleted ? 'complete' : 'incomplete');
      return;
    }

    const pendingRequest = profileRequest.current;
    if (pendingRequest?.userId === user.id) return pendingRequest.promise;

    const requestId = ++profileRequestId.current;
    const shouldBlock = profileResolvedUserIdRef.current !== user.id;
    setProfileError(null);
    if (shouldBlock) setProfileRouteState('loading');
    const promise = Promise.resolve().then(async () => {
      const isCurrentRequest = () => isCurrentProfileRequest(
        requestId,
        profileRequestId.current,
        user.id,
        sessionRef.current?.user.id ?? null,
      );
      try {
        const loadedProfile = await getStudentProfile(user.id, authIdentityProfile(user), user);
        if (!isCurrentRequest()) return;
        profileResolvedUserIdRef.current = user.id;
        setProfileResolvedUserId(user.id);
        setProfile(loadedProfile);
        setProfileError(null);
        setProfileRouteState(loadedProfile.onboardingCompleted ? 'complete' : 'incomplete');
      } catch (cause) {
        const error = cause as { code?: string; message?: string };
        if (__DEV__) console.warn('[STUDOS profile]', { operation: 'load onboarding state', relation: 'profiles', code: error.code || 'unknown', message: error.message || 'Profile could not be loaded.' });
        if (isCurrentRequest()) {
          setProfileError(error.message || 'Profile could not be loaded.');
          if (shouldBlock) {
            profileResolvedUserIdRef.current = user.id;
            setProfileResolvedUserId(user.id);
            setProfileRouteState('unavailable');
          }
        }
      } finally {
        if (profileRequest.current?.requestId === requestId) profileRequest.current = null;
      }
    });
    profileRequest.current = { userId: user.id, requestId, promise };
    return promise;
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
    const applySession = (event: string, nextSession: Session | null) => {
      const previousUserId = sessionRef.current?.user.id ?? null;
      const nextUserId = nextSession?.user.id ?? null;
      const transition = getAuthSessionTransition(event, previousUserId, nextUserId, profileResolvedUserIdRef.current);
      sessionRef.current = nextSession;
      setAuthError(null);
      setSession(nextSession);
      setLoading(false);
      if (transition === 'signed-out') {
        profileRequestId.current += 1;
        profileRequest.current = null;
        profileResolvedUserIdRef.current = null;
        setProfileResolvedUserId(null);
        setProfile(null);
        setProfileError(null);
        setProfileRouteState('unloaded');
      } else if (transition === 'identity-changed') {
        profileRequestId.current += 1;
        profileRequest.current = null;
        profileResolvedUserIdRef.current = null;
        setProfileResolvedUserId(null);
        setProfile(null);
        setProfileError(null);
        setProfileRouteState('loading');
        void refreshProfileRouteState();
      } else if (transition === 'refresh-profile') {
        void refreshProfileRouteState();
      }
    };
    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      receivedAuthEvent = true;
      applySession(event, event === 'SIGNED_OUT' ? null : nextSession);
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
          applySession('INITIAL_SESSION', data.session);
        }
      })
      .catch(() => {
        if (active && !receivedAuthEvent) {
          sessionRef.current = null;
          setSession(null);
          profileRequestId.current += 1;
          profileRequest.current = null;
          profileResolvedUserIdRef.current = null;
          setProfileResolvedUserId(null);
          setProfile(null);
          setProfileError(null);
          setProfileRouteState('unloaded');
          setAuthError('Your saved session could not be restored. Please sign in again.');
          setLoading(false);
        }
      });
    const linking = Linking.addEventListener('url', ({ url }) => handleAuthUrl(url));
    const browserUrl = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : null;
    void Linking.getInitialURL().then((url) => handleAuthUrl(url ?? browserUrl)).catch(() => {
      if (active) setAuthError('The authentication link could not be opened. Return to login and try again.');
    });
    return () => {
      active = false;
      profileRequestId.current += 1;
      profileRequest.current = null;
      sessionRef.current = null;
      listener.subscription.unsubscribe();
      linking.remove();
      appStateSubscription?.remove();
    };
  }, [processAuthCallback, refreshProfileRouteState]);

  useEffect(() => {
    if (loading || !supabaseConfigured) return;
    const first = segments[0] || 'index';
    const startRoutes = ['index', 'welcome'];
    const authRoutes = ['login', 'signup', 'forgot-password', 'reset-password', 'auth-callback', 'verify-email'];
    const isStartRoute = startRoutes.includes(first);
    const inAuth = authRoutes.includes(first);
    if (!session) {
      if (!inAuth && !isStartRoute) router.replace('/login');
      return;
    }
    if (first === 'auth-callback' || first === 'reset-password') return;
    if (profileRouteState === 'loading' || profileRouteState === 'unloaded') return;
    if (profileRouteState === 'incomplete' && (first === 'signup' || first === 'onboarding')) return;
    if ((inAuth || isStartRoute || first === 'onboarding') && !(first === 'onboarding' && params.edit === '1')) {
      router.replace('/(tabs)');
    }
  }, [loading, router, segments, session, profileRouteState, params.edit]);

  const value = useMemo(() => ({
    session,
    profile,
    profileError,
    loading,
    profileRouteState,
    refreshProfileRouteState,
    configurationError: supabaseConfigurationError,
    authError,
    authCallback,
    processAuthCallback,
  }), [session, profile, profileError, loading, profileRouteState, refreshProfileRouteState, authError, authCallback, processAuthCallback]);
  if (shouldBlockAuthenticatedTree(loading, session?.user.id ?? null, profileResolvedUserId)) return <View style={styles.bootShell}>
    <View style={styles.bootInner}>
      <SkeletonGroup style={styles.bootHeader} accessibilityLabel="Restoring your STUDOS profile">
        <Skeleton width={118} height={24} borderRadius={8} />
        <Skeleton width={150} height={36} borderRadius={12} />
      </SkeletonGroup>
      <FeedCardSkeleton count={3} />
    </View>
  </View>;
  if (session && profileRouteState === 'unavailable') return <View style={styles.loading}>
    <Text style={styles.title}>We couldn’t load your profile</Text>
    <Text accessibilityRole="alert" style={styles.text}>{profileError || 'Check your connection and retry. Your profile was not marked incomplete.'}</Text>
    <Pressable accessibilityRole="button" onPress={() => void refreshProfileRouteState()} style={styles.retry}>
      <Text style={styles.retryText}>Retry</Text>
    </Pressable>
  </View>;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
const styles = StyleSheet.create({ loading: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }, bootShell: { flex: 1, backgroundColor: Colors.background, paddingTop: 48, paddingHorizontal: 16 }, bootInner: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 14 }, bootHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8 }, title: { color: Colors.textPrimary, fontSize: 20, fontWeight: '700', textAlign: 'center' }, text: { color: Colors.textSecondary, fontSize: 14, textAlign: 'center', maxWidth: 440 }, retry: { minHeight: 44, minWidth: 120, backgroundColor: Colors.primary, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }, retryText: { color: Colors.textOnPrimary, fontWeight: '700' } });
