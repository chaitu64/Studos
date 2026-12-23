import { requireSupabase, supabaseProjectRef } from '../supabase';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { parseAuthCallbackUrl } from './authCallbackUrl';

export type SignupInput = { email: string; password: string; first_name?: string; middle_name?: string; last_name?: string; college?: string; degree?: string; branch?: string; study_year?: number; graduation_year?: number; bio?: string; phone_number?: string; skills?: string[]; interests?: string[]; github_url?: string; linkedin_url?: string; portfolio_url?: string };

const nativeRouteUrl = (route: 'auth-callback' | 'reset-password') => `studos://${route}`;

const webRouteUrl = (route: 'auth-callback' | 'reset-password') => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/${route}`;
  }
  // Expo Go can generate a temporary exp:// URL containing the current LAN
  // address and port. That URL is not a reliable email redirect and usually
  // is not allow-listed in Supabase.
  return nativeRouteUrl(route);
};

export const getAuthCallbackUrl = () => webRouteUrl('auth-callback');
export const getPasswordRecoveryUrl = () => webRouteUrl('reset-password');
// OAuth needs the callback URL of the app instance that opened the browser.
// Expo Go cannot receive the fixed `studos://` scheme; it receives an
// `exp://.../--/auth-callback` URL instead. A development/standalone build
// still resolves this to the configured `studos://` scheme.
export const getGoogleOAuthCallbackUrl = () => Platform.OS === 'web'
  ? webRouteUrl('auth-callback')
  : Linking.createURL('auth-callback');

const oauthExchanges = new Map<string, ReturnType<ReturnType<typeof requireSupabase>['auth']['exchangeCodeForSession']>>();
const callbackRequests = new Map<string, Promise<AuthCallbackOutcome>>();
const authCallbackParams = ['code', 'access_token', 'refresh_token', 'token_hash', 'type', 'error', 'error_code', 'error_description', 'error_message', 'email'] as const;

type AuthErrorDetails = { code?: string; status?: number; message?: string; name?: string };
const redactAuthMessage = (message: string) => message
  .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email redacted]')
  .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
  .replace(/\b(?:access_token|refresh_token|token_hash|code)=([^&\s]+)/gi, '[auth parameter redacted]')
  .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[token redacted]')
  .replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+\b/g, '[key redacted]')
  .slice(0, 300);

function logAuthError(operation: string, error: unknown) {
  if (!error) return;
  const details = error as AuthErrorDetails;
  // Auth/API failures are handled by the UI. Keep diagnostics visible without
  // turning recoverable sign-in failures into the React Native red overlay.
  console.warn('[STUDOS Auth]', {
    operation,
    projectRef: supabaseProjectRef || 'unconfigured',
    code: details.code || details.name || 'unknown',
    status: details.status,
    message: redactAuthMessage(details.message || 'Unknown authentication error.'),
  });
}

export function authErrorMessage(error: unknown, fallback: string) {
  const details = error as AuthErrorDetails;
  const code = `${details?.code || ''} ${details?.name || ''}`;
  const message = details?.message || (error instanceof Error ? error.message : '');
  if (/database error saving new user|database error creating new user/i.test(message)) {
    return 'STUDOS could not save your account to its database. Please contact the app administrator; the signup database setup needs attention.';
  }
  if (/password should contain at least one character of each|password.*(?:lowercase|uppercase).*(?:digit|number)|password.*(?:digit|number).*(?:lowercase|uppercase)/i.test(message)) {
    return 'Use a password with at least 8 characters, including a lowercase letter, an uppercase letter, and a number.';
  }
  if (/error sending confirmation email/i.test(message)) {
    return 'Supabase could not send a confirmation email. Disable email confirmation in your Supabase Authentication settings to allow sign-in without verification, or configure email delivery.';
  }
  if (/email_not_confirmed|user_not_confirmed|email_not_verified/i.test(code)) {
    return 'Email confirmation is still enabled in Supabase. Disable it in your project Authentication settings to sign in without verification.';
  }
  if (/otp_expired|access_denied|token_not_found|invalid_token/i.test(`${code} ${message}`)
    || /expired|already been used|invalid.*link|link.*invalid/i.test(message)) {
    return 'This verification link has expired or was already used. Request a new confirmation email, or return to login.';
  }
  if (/invalid_credentials/i.test(code)) return 'Email or password is incorrect.';
  if (/already confirmed/i.test(message)) return 'This email is already confirmed. Log in to continue.';
  if (/fetch failed|network request failed|networkerror/i.test(message)) {
    return 'Could not reach STUDOS authentication. Check your connection and try again.';
  }
  return fallback;
}

export const authService = {
  signIn: async (email: string, password: string) => {
    const db = requireSupabase();
    // Keep login limited to Auth. Profile rows are initialized by the database
    // trigger; waiting on two extra PostgREST writes can make a valid login
    // appear stuck, and those writes may fail independently of authentication.
    const result = await db.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    logAuthError('signIn', result.error);
    return result;
  },
  signUp: async (input: SignupInput, emailRedirectTo?: string) => {
    const { email, password, ...profile } = input;
    const data = Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== undefined && value !== ''));
    const result = await requireSupabase().auth.signUp({ email: email.trim().toLowerCase(), password, options: { ...(Object.keys(data).length ? { data } : {}), ...(emailRedirectTo ? { emailRedirectTo } : {}) } });
    logAuthError('signUp', result.error);
    return result;
  },
  signInWithGoogle: async (redirectTo: string | undefined, skipBrowserRedirect: boolean) => {
    const result = await requireSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: { ...(redirectTo ? { redirectTo } : {}), skipBrowserRedirect },
    });
    logAuthError('googleOAuth', result.error);
    return result;
  },
  completeOAuthSignIn: (code: string) => {
    const key = fingerprint(code);
    const pending = oauthExchanges.get(key);
    if (pending) return pending;
    const exchange = (async () => {
    const db = requireSupabase();
    const result = await db.auth.exchangeCodeForSession(code);
    logAuthError('exchangeOAuthCode', result.error);
    return result;
    })();
    oauthExchanges.set(key, exchange);
    while (oauthExchanges.size > 32) oauthExchanges.delete(oauthExchanges.keys().next().value!);
    void exchange.catch(() => oauthExchanges.delete(key));
    return exchange;
  },
  signOut: async () => {
    const result = await requireSupabase().auth.signOut({ scope: 'local' });
    logAuthError('signOut', result.error);
    return result;
  },
  resetPassword: async (email: string, redirectTo = 'studos://reset-password') => {
    const result = await requireSupabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
    logAuthError('resetPassword', result.error);
    return result;
  },
  updatePassword: async (password: string) => {
    const result = await requireSupabase().auth.updateUser({ password });
    logAuthError('updatePassword', result.error);
    return result;
  },
  resendVerification: async (email: string) => {
    const result = await requireSupabase().auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: getAuthCallbackUrl() },
    });
    logAuthError('resendSignupConfirmation', result.error);
    return result;
  },
};

export type AuthCallbackOutcome =
  | { status: 'ignored' }
  | { status: 'success'; method: 'code' | 'tokens' | 'token_hash' | 'existing' }
  | { status: 'error'; code: string; message: string };

const fingerprint = (value: string) => {
  // Keep only a non-reversible in-memory key for callback de-duplication.
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return `${value.length}:${(hash >>> 0).toString(16)}`;
};

export function processAuthCallbackUrl(rawUrl: string): Promise<AuthCallbackOutcome> {
  // The root Linking listener receives the original URL while the
  // /auth-callback route rebuilds it from route params. Supabase verification
  // tokens are one-time use, so those two equivalent URLs must share a key.
  const key = fingerprint(normalizeAuthCallbackUrl(rawUrl));
  const existing = callbackRequests.get(key);
  if (existing) return existing;
  const request = processAuthCallbackUrlOnce(rawUrl);
  callbackRequests.set(key, request);
  while (callbackRequests.size > 32) callbackRequests.delete(callbackRequests.keys().next().value!);
  return request;
}

function normalizeAuthCallbackUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    const values = new URLSearchParams();
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    for (const key of authCallbackParams) {
      const value = url.searchParams.get(key) || hash.get(key);
      if (value) values.set(key, value);
    }
    values.sort();
    return `${url.protocol}//${url.host}${url.pathname}?${values.toString()}`;
  } catch {
    return rawUrl;
  }
}

async function processAuthCallbackUrlOnce(rawUrl: string): Promise<AuthCallbackOutcome> {
  const callback = parseAuthCallbackUrl(rawUrl, {
    platform: Platform.OS,
    isDev: __DEV__,
    webOrigin: Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined,
  });
  if (!callback) return { status: 'ignored' };

  const { code, accessToken, refreshToken, tokenHash, type, errorCode, errorDescription } = callback;
  if (errorCode || errorDescription) {
    const error = { code: errorCode || 'auth_callback_error', message: errorDescription || errorCode };
    logAuthError('authCallback', error);
    return { status: 'error', code: error.code, message: authErrorMessage(error, 'This sign-in link could not be completed. Return to login and try again.') };
  }

  try {
    // Supabase email links can contain both a redirect code and a one-time
    // token hash. The token hash is the credential for signup/recovery
    // verification, while the code is the PKCE credential used by OAuth.
    // Prefer the explicit token hash so an email link is not incorrectly sent
    // through the OAuth code-exchange path.
    if (tokenHash) {
      const allowedTypes = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'] as const;
      if (!allowedTypes.includes(type as (typeof allowedTypes)[number])) {
        return { status: 'error', code: 'invalid_otp_type', message: 'This verification link has an unsupported type. Request a new link or return to login.' };
      }
      const { error } = await requireSupabase().auth.verifyOtp({ type: type as (typeof allowedTypes)[number], token_hash: tokenHash });
      if (error) throw error;
      return { status: 'success', method: 'token_hash' };
    }

    if (code) {
      const { error } = await authService.completeOAuthSignIn(code);
      if (error) throw error;
      return { status: 'success', method: 'code' };
    }

    if (accessToken && refreshToken) {
      const { error } = await requireSupabase().auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (error) throw error;
      return { status: 'success', method: 'tokens' };
    }

    const { data, error } = await requireSupabase().auth.getSession();
    if (error) throw error;
    if (data.session) return { status: 'success', method: 'existing' };
    return { status: 'error', code: 'missing_auth_payload', message: 'This verification link has expired or is incomplete. Request a new confirmation email, or return to login.' };
  } catch (cause) {
    const details = cause as AuthErrorDetails;
    logAuthError('authCallback', cause);
    return {
      status: 'error',
      code: details?.code || details?.name || 'auth_callback_failed',
      message: authErrorMessage(cause, 'This sign-in link could not be completed. Request a new link or return to login.'),
    };
  }
}
