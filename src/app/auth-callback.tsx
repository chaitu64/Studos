import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { authErrorMessage, authService, getAuthCallbackUrl } from '../services/shared/auth/authService';
import { useAuth } from '../context/AuthContext';
import { Colors } from '@/constants/theme';

const callbackKeys = ['code', 'access_token', 'refresh_token', 'token_hash', 'type', 'error', 'error_code', 'error_description', 'error_message', 'email'] as const;

export default function AuthCallbackRoute() {
  const params = useLocalSearchParams<Partial<Record<(typeof callbackKeys)[number], string | string[]>>>();
  const serializedParams = JSON.stringify(callbackKeys.map((key) => [key, params[key]]));
  const { session, authCallback, processAuthCallback } = useAuth();
  const [email, setEmail] = useState(() => typeof params.email === 'string' ? params.email : '');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    let active = true;
    const routeParams = Object.fromEntries(JSON.parse(serializedParams)) as Partial<Record<(typeof callbackKeys)[number], string | string[]>>;
    const suppliedParams = callbackKeys.some((key) => routeParams[key] !== undefined);
    const buildRouteUrl = () => {
      const callbackUrl = new URL(getAuthCallbackUrl());
      for (const key of callbackKeys) {
        const value = routeParams[key];
        if (typeof value === 'string' && value) callbackUrl.searchParams.set(key, value);
      }
      return callbackUrl.toString();
    };
    const finish = async () => {
      try {
        const initialUrl = suppliedParams ? null : await Linking.getInitialURL();
        const browserUrl = !suppliedParams && typeof window !== 'undefined' ? window.location.href : null;
        const targetUrl = suppliedParams ? buildRouteUrl() : initialUrl || browserUrl;
        if (!targetUrl) return; // The root listener handles warm-start links.
        const parsed = new URL(targetUrl);
        const incomingEmail = parsed.searchParams.get('email') || new URLSearchParams(parsed.hash.replace(/^#/, '')).get('email');
        if (active && incomingEmail) setEmail(incomingEmail);
        const outcome = await processAuthCallback(targetUrl);
        if (active && outcome.status === 'ignored') setTimedOut(true);
      } catch (cause) {
        if (active) {
          setTimedOut(true);
          setResendMessage(authErrorMessage(cause, 'This sign-in link could not be opened. Return to login and try again.'));
        }
      }
    };
    void finish();
    const timeout = setTimeout(() => { if (active) setTimedOut(true); }, 12000);
    return () => { active = false; clearTimeout(timeout); };
  }, [serializedParams, processAuthCallback]);

  const resend = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setResendMessage('Enter the email address used to create your account.');
      return;
    }
    setResending(true); setResendMessage('');
    try {
      const { error } = await authService.resendVerification(normalizedEmail);
      if (error) throw error;
      setResendMessage('Supabase accepted the request. Check your inbox and spam folder.');
    } catch (cause) {
      setResendMessage(authErrorMessage(cause, 'Could not request another confirmation email. Try again later.'));
    } finally { setResending(false); }
  };

  const succeeded = authCallback?.status === 'success' || Boolean(timedOut && session && !authCallback);
  const failed = authCallback?.status === 'error' || Boolean(timedOut && !authCallback && !session);
  const statusMessage = authCallback?.status === 'error'
    ? authCallback.message
    : authCallback?.status === 'success'
      ? session ? authCallback.method === 'existing' ? 'You are already signed in.' : 'Email verified successfully. Continue to your profile.' : 'Email verified successfully. Log in to continue to your profile.'
      : failed ? 'This verification link has expired or is incomplete. Request a new confirmation email, or return to login.'
        : 'Completing your sign-in…';

  return <View style={styles.container}>
    {!succeeded && !failed ? <ActivityIndicator color={Colors.primary} /> : null}
    <Text accessibilityRole={failed ? 'alert' : undefined} style={[styles.text, failed && styles.error]}>{statusMessage}</Text>
    {succeeded ? <TouchableOpacity accessibilityRole="button" onPress={() => router.replace(session ? '/(tabs)' : '/login')} style={styles.button}><Text style={styles.buttonText}>{session ? 'Continue to STUDOS' : 'Log in to STUDOS'}</Text></TouchableOpacity> : null}
    {failed ? <>
      <TextInput accessibilityLabel="Email address for a new confirmation link" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="Email address" placeholderTextColor={Colors.textMuted} style={styles.input} />
      <TouchableOpacity accessibilityRole="button" disabled={resending} onPress={() => void resend()} style={styles.button}><Text style={styles.buttonText}>{resending ? 'Requesting email…' : 'Resend verification email'}</Text></TouchableOpacity>
      {resendMessage ? <Text accessibilityRole="alert" style={styles.text}>{resendMessage}</Text> : null}
      <Link href="/login" style={styles.link}>Return to login</Link>
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: Colors.background },
  text: { color: Colors.textSecondary, fontSize: 14, textAlign: 'center' },
  error: { color: Colors.error },
  input: { width: '100%', maxWidth: 360, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card, paddingHorizontal: 13, color: Colors.textPrimary },
  button: { minHeight: 46, minWidth: 220, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.primary, paddingHorizontal: 18 },
  buttonText: { color: Colors.textOnPrimary, fontWeight: '700' },
  link: { color: Colors.primary, fontWeight: '700', paddingVertical: 8 },
});
