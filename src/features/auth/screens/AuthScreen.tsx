import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { authErrorMessage, authService, getAuthCallbackUrl, getPasswordRecoveryUrl, SignupInput } from '@/services/shared/auth/authService';
import { useAuth } from '@/context/AuthContext';
import { Colors, Typography, Spacing } from '@/constants/theme';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
export default function AuthScreen({ mode }: { mode: Mode }) {
  const params = useLocalSearchParams<{ email?: string; notice?: string }>();
  const initialEmail = typeof params.email === 'string' ? params.email : '';
  const [fields, setFields] = useState<Record<string, string>>(() => ({ email: initialEmail }));
  const [passwordVisible, setPasswordVisible] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(typeof params.notice === 'string' ? params.notice : '');
  const [needsVerification, setNeedsVerification] = useState(false);
  const signupInFlight = useRef(false);
  const { configurationError, authError } = useAuth();
  const set = (key: string, value: string) => setFields((current) => ({ ...current, [key]: value }));
  const fieldValue = (key: string) => fields[key] ?? '';
  const signInWithGoogle = async () => {
    setError(''); setNotice(''); setBusy(true);
    try {
      const redirectTo = getAuthCallbackUrl();
      const { data, error: authError } = await authService.signInWithGoogle(redirectTo, Platform.OS !== 'web');
      if (authError) throw authError;
      if (Platform.OS === 'web') return;
      if (!data.url) throw new Error('Google sign-in could not start. Check the Supabase Google provider settings.');
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === 'cancel' || result.type === 'dismiss') return;
      if (result.type !== 'success') throw new Error('Google sign-in did not complete. Please try again.');
      const callback = new URL(result.url);
      const callbackError = callback.searchParams.get('error_description') || callback.searchParams.get('error');
      if (callbackError) throw new Error(callbackError);
      const code = callback.searchParams.get('code');
      if (!code) throw new Error('Google sign-in did not return an authorization code.');
      router.replace({ pathname: '/auth-callback', params: { code } });
    } catch (cause) { setError(authErrorMessage(cause, 'Google sign-in failed. Try again.')); }
    finally { setBusy(false); }
  };

  const submitSignup = async () => {
    if (signupInFlight.current) return;
    signupInFlight.current = true;
    const email = fieldValue('email').trim().toLowerCase();
    const payload: SignupInput = { email, password: fieldValue('password') };
    setBusy(true); setError(''); setNotice(''); setNeedsVerification(false);
    try {
      const { data, error: authError } = await authService.signUp(payload, getAuthCallbackUrl());
      if (authError) {
        const details = authError as { code?: string; message?: string };
        if (details.code === 'user_already_exists' || details.code === 'email_exists' || /already registered|already exists/i.test(details.message || '')) {
          setFields({ email });
          router.replace({ pathname: '/verify-email', params: { email, notice: 'This email may already have an account. Log in if it is confirmed, or request another confirmation email.' } });
          return;
        }
        throw authError;
      }
      setFields({ email });
      if (data.user?.identities?.length === 0) {
        router.replace({ pathname: '/verify-email', params: { email, notice: 'This email may already have an account. Log in if it is confirmed, or request another confirmation email.' } });
        return;
      }
      if (data.session && data.user?.email_confirmed_at) router.replace('/onboarding');
      else router.replace({ pathname: '/verify-email', params: { email } });
    } catch (cause) {
      const details = cause as { code?: string; name?: string; message?: string };
      if (/error sending confirmation email/i.test(details?.message || '')) setNeedsVerification(true);
      setError(authErrorMessage(cause, 'Account creation failed. Please try again.'));
    }
    finally { signupInFlight.current = false; setBusy(false); }
  };

  const submit = async () => {
    setError(''); setNotice(''); setNeedsVerification(false);
    if (mode === 'signup') {
      if (!emailPattern.test(fieldValue('email').trim())) { setError('Enter a valid email address.'); return; }
      if (!passwordPattern.test(fieldValue('password'))) { setError('Use at least 8 characters, including a lowercase letter, an uppercase letter, and a number.'); return; }
      if (fieldValue('password') !== fieldValue('confirmPassword')) { setError('Your passwords do not match.'); return; }
      await submitSignup(); return;
    }
    if (mode !== 'reset' && !emailPattern.test((fields.email || '').trim())) return setError('Enter a valid email address.');
    if (mode !== 'forgot' && !passwordPattern.test(fields.password || '')) return setError('Use at least 8 characters, including a lowercase letter, an uppercase letter, and a number.');
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error: authError } = await authService.signIn(fields.email, fields.password);
        if (authError) {
          const details = authError as { code?: string };
          if (details.code === 'email_not_confirmed' || details.code === 'user_not_confirmed' || details.code === 'email_not_verified') {
            router.replace({ pathname: '/verify-email', params: { email: fieldValue('email').trim().toLowerCase(), notice: 'Confirm your email before logging in, or request another confirmation email.' } });
            return;
          }
          throw authError;
        }
      } else if (mode === 'forgot') {
        const { error: resetError } = await authService.resetPassword(fields.email, getPasswordRecoveryUrl());
        if (resetError) throw resetError;
        setNotice('If an account uses that email, a password reset link is on its way.');
      } else {
        const { error: authError } = await authService.updatePassword(fields.password);
        if (authError) throw authError;
        setNotice('Your password has been updated.'); router.replace('/(tabs)');
      }
    } catch (cause) { setError(authErrorMessage(cause, 'Authentication failed. Try again.')); }
    finally { setBusy(false); }
  };

  const input = (key: string, label: string, options: { secure?: boolean; numeric?: boolean; email?: boolean; multiline?: boolean; helper?: string } = {}) => {
    const secure = Boolean(options.secure && !passwordVisible[key]);
    return <View style={styles.field} key={key}><Text style={styles.label}>{label}</Text><View style={styles.inputRow}><TextInput accessibilityLabel={label} autoCapitalize={options.email || options.secure ? 'none' : 'sentences'} autoCorrect={!options.email && !options.secure} keyboardType={options.email ? 'email-address' : options.numeric ? 'number-pad' : 'default'} secureTextEntry={secure} multiline={options.multiline} value={fields[key] ?? ''} onChangeText={(value) => set(key, value)} placeholder={label} placeholderTextColor={Colors.textSubtle} style={[styles.input, options.secure && styles.passwordInput, options.multiline && styles.multiline]} />{options.secure ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={passwordVisible[key] ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} onPress={() => setPasswordVisible((current) => ({ ...current, [key]: !current[key] }))} style={styles.passwordToggle}><Text style={styles.passwordToggleText}>{passwordVisible[key] ? 'Hide' : 'Show'}</Text></TouchableOpacity> : null}</View>{options.helper ? <Text style={styles.helper}>{options.helper}</Text> : null}</View>;
  };
  const authMode = mode === 'login' || mode === 'signup';
  const title = mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Choose a new password' : 'Reset your password';

  return <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={styles.brand}><Text style={styles.logo}>STUDOS</Text><Text style={styles.eyebrow}>LEARN · BUILD · CONNECT</Text><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{mode === 'signup' ? 'Find your people. Build what matters.' : 'Your student community, ready when you are.'}</Text></View>
    {configurationError ? <Text accessibilityRole="alert" style={styles.error}>{configurationError}</Text> : null}{authError ? <Text accessibilityRole="alert" style={styles.error}>{authError}</Text> : null}
    {authMode ? <>
      <View style={styles.emailForm}>{input('email', 'Email address', { email: true })}{input('password', 'Password', { secure: true, helper: mode === 'signup' ? 'Use at least 8 characters.' : undefined })}{mode === 'signup' ? input('confirmPassword', 'Confirm password', { secure: true }) : null}</View>
      {mode === 'signup' && error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {mode === 'signup' ? <View style={styles.actions}><TouchableOpacity disabled={busy || Boolean(configurationError)} onPress={() => void submit()} accessibilityRole="button" style={[styles.primary, (busy || Boolean(configurationError)) && styles.disabled]}>{busy ? <ActivityIndicator color="#FFF"/> : <Text style={styles.primaryText}>Create account</Text>}</TouchableOpacity></View> : null}
      {mode === 'signup' ? <View style={styles.divider}><View style={styles.dividerLine}/><Text style={styles.dividerText}>or continue with</Text><View style={styles.dividerLine}/></View> : null}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Continue with Google" disabled={busy || Boolean(configurationError)} onPress={() => void signInWithGoogle()} style={styles.googleButton}><Text style={styles.googleMark}>G</Text><Text style={styles.googleText}>{busy ? 'Connecting to Google...' : 'Continue with Google'}</Text>{busy ? <ActivityIndicator size="small" color={Colors.primary}/> : null}</TouchableOpacity>
    </> : null}
    {mode !== 'login' && mode !== 'signup' ? <View style={styles.form}>{mode !== 'reset' ? input('email', 'Email address', { email: true }) : null}{mode !== 'forgot' ? input('password', 'New password (8+ characters)', { secure: true }) : null}</View> : null}
    {mode !== 'signup' && error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}{notice ? <Text accessibilityRole="alert" style={styles.success}>{notice}</Text> : null}
    {needsVerification ? <TouchableOpacity accessibilityRole="button" onPress={() => router.replace({ pathname: '/verify-email', params: { email: fieldValue('email').trim().toLowerCase() } })}><Text style={styles.link}>Continue to email verification</Text></TouchableOpacity> : null}
    {mode !== 'signup' ? <View style={styles.actions}><TouchableOpacity disabled={busy || Boolean(configurationError)} onPress={() => void submit()} accessibilityRole="button" style={[styles.primary, (busy || Boolean(configurationError)) && styles.disabled]}>{busy ? <ActivityIndicator color="#FFF"/> : <Text style={styles.primaryText}>{mode === 'login' ? 'Log in' : mode === 'reset' ? 'Update password' : 'Send reset link'}</Text>}</TouchableOpacity></View> : null}
    {mode === 'login' ? <Link href="/forgot-password" style={styles.link}>Forgot password?</Link> : null}
    {mode !== 'reset' && mode !== 'forgot' ? <View style={styles.footer}><Text style={styles.subtitle}>{mode === 'login' ? 'New to StuDos? ' : 'Already have an account? '}</Text><Link href={mode === 'login' ? '/signup' : '/login'} style={mode === 'signup' ? styles.signupLoginLink : styles.link}>{mode === 'login' ? 'Create account' : 'Log in'}</Link></View> : null}
  </ScrollView></KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, paddingVertical: 24, gap: 12 },
  brand: { marginBottom: 2 }, logo: { color: Colors.textPrimary, fontWeight: Typography.bold, letterSpacing: 3, fontSize: 13, marginBottom: 12 }, eyebrow: { color: Colors.textMuted, fontSize: 10, letterSpacing: 1.6, marginTop: 8, marginBottom: 8 }, title: { color: Colors.textPrimary, fontSize: 28, lineHeight: 34, fontWeight: Typography.bold }, subtitle: { color: Colors.textMuted, fontSize: 14, lineHeight: 21, marginTop: 4 },
  progress: { gap: 8, marginVertical: 2 }, stepCaption: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, progressTrack: { flexDirection: 'row', gap: 6 }, progressSegment: { height: 3, flex: 1, borderRadius: 2, backgroundColor: Colors.surfaceHighlight }, progressActive: { backgroundColor: Colors.primary },
  googleButton: { minHeight: 52, borderRadius: 11, borderWidth: 1, borderColor: Colors.borderLight, backgroundColor: Colors.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }, googleMark: { color: '#4285F4', fontWeight: Typography.bold, fontSize: 19 }, googleText: { color: Colors.textPrimary, fontWeight: Typography.semiBold, fontSize: 14 }, emailForm: { gap: 10 }, divider: { flexDirection: 'row', alignItems: 'center', gap: 10 }, dividerLine: { height: 1, flex: 1, backgroundColor: Colors.border }, dividerText: { color: Colors.textSubtle, fontSize: 11 },
  form: { gap: 2 }, field: { gap: 5 }, label: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, inputRow: { position: 'relative', justifyContent: 'center' }, input: { minHeight: 52, borderRadius: 11, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, color: Colors.textPrimary, paddingHorizontal: 13, fontSize: 14 }, passwordInput: { paddingRight: 62 }, passwordToggle: { position: 'absolute', right: 4, height: 44, minWidth: 52, alignItems: 'center', justifyContent: 'center' }, passwordToggleText: { color: Colors.textMuted, fontSize: 12, fontWeight: Typography.semiBold }, multiline: { minHeight: 86, paddingTop: 12, textAlignVertical: 'top' }, helper: { color: Colors.textMuted, fontSize: 11, marginTop: 5 }, actions: { flexDirection: 'row', gap: 10, marginTop: 1 }, back: { minHeight: 52, paddingHorizontal: 22, borderRadius: 11, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, backText: { color: Colors.textSecondary, fontWeight: Typography.semiBold }, primary: { flex: 1, minHeight: 52, borderRadius: 11, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: 0.55 }, primaryText: { color: '#FFF', fontWeight: Typography.bold, fontSize: 14 }, link: { color: Colors.primary, fontWeight: Typography.bold, textAlign: 'center', paddingVertical: 8 }, signupLoginLink: { color: Colors.textPrimary, fontWeight: Typography.bold, textAlign: 'center', paddingVertical: 8 }, footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 0 }, error: { color: Colors.error, fontSize: 12, lineHeight: 18 }, success: { color: Colors.success, fontSize: 12, lineHeight: 18, padding: 12, borderRadius: 11, backgroundColor: Colors.successSubtle },
});
