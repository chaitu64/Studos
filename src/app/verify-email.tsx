import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authErrorMessage, authService } from '../services/shared/auth/authService';
import { Colors, Spacing, Typography, BorderRadius } from '../constants/theme';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function VerifyEmailRoute() {
  const params = useLocalSearchParams<{ email?: string; notice?: string }>();
  const email = typeof params.email === 'string' ? params.email : '';
  const [seconds, setSeconds] = useState(60);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(typeof params.notice === 'string' ? params.notice : '');
  const [error, setError] = useState('');
  const [alreadyConfirmed, setAlreadyConfirmed] = useState(false);

  useEffect(() => {
    if (!seconds) return;
    const timer = setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [seconds]);

  const resend = async () => {
    if (busy || seconds > 0) return;
    if (!emailPattern.test(email.trim())) { setError('Return to account creation and enter a valid email address.'); return; }
    setBusy(true); setError(''); setMessage(''); setAlreadyConfirmed(false);
    try {
      const { error: resendError } = await authService.resendVerification(email);
      if (resendError) {
        const details = resendError as { code?: string; message?: string };
        if (details.code === 'email_already_confirmed' || /already confirmed/i.test(details.message || '')) {
          setAlreadyConfirmed(true);
          setMessage('This email is already confirmed. Log in to continue.');
          return;
        }
        throw resendError;
      }
      setSeconds(60);
      setMessage('The confirmation request was accepted. Check your inbox and spam folder for the email.');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not request another confirmation email. Please try again.'));
      setSeconds(60);
    } finally { setBusy(false); }
  };

  const changeEmail = () => router.replace({ pathname: '/signup', params: { email } });

  return <SafeAreaView style={styles.safe}>
    <View style={styles.content}>
      <Text style={styles.logo}>STUDOS</Text>
      <View style={styles.icon}><Text style={styles.iconMark}>✉</Text></View>
      <Text accessibilityRole="header" style={styles.title}>Check your email</Text>
      <Text style={styles.body}>We sent a verification link to</Text>
      <Text selectable style={styles.email}>{email || 'your registered email address'}</Text>
      <Text style={styles.body}>Open the email and tap Verify Email. Once confirmed, STUDOS will continue to your profile setup. The email can take a few minutes to arrive. Check your spam or junk folder too.</Text>
      {message ? <Text accessibilityRole="alert" style={styles.success}>{message}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <TouchableOpacity accessibilityRole="button" disabled={busy || seconds > 0} onPress={() => void resend()} style={[styles.primary, (busy || seconds > 0) && styles.disabled]}>
        {busy ? <ActivityIndicator color="#FFF"/> : <Text style={styles.primaryText}>{seconds > 0 ? `Resend email in ${seconds}s` : 'Resend confirmation email'}</Text>}
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" onPress={changeEmail} style={styles.secondary}><Text style={styles.secondaryText}>Change email</Text></TouchableOpacity>
      <Link href="/login" style={styles.link}>{alreadyConfirmed ? 'Log in now' : 'Return to login'}</Link>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, paddingVertical: 28, gap: 14 },
  logo: { color: Colors.textPrimary, fontWeight: Typography.bold, letterSpacing: 3, fontSize: 13, marginBottom: 10 },
  icon: { width: 54, height: 54, borderRadius: 18, backgroundColor: Colors.primarySubtle, alignItems: 'center', justifyContent: 'center' },
  iconMark: { color: Colors.primary, fontSize: 26 },
  title: { color: Colors.textPrimary, fontSize: 28, lineHeight: 34, fontWeight: Typography.bold },
  body: { color: Colors.textMuted, fontSize: Typography.body, lineHeight: 22 },
  email: { color: Colors.textPrimary, fontSize: Typography.subhead, fontWeight: Typography.bold },
  primary: { minHeight: 52, borderRadius: BorderRadius.md, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 4 },
  disabled: { opacity: 0.55 },
  primaryText: { color: '#FFF', fontSize: Typography.footnote, fontWeight: Typography.bold },
  secondary: { minHeight: 48, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: Colors.textSecondary, fontWeight: Typography.semiBold, fontSize: Typography.footnote },
  link: { color: Colors.primary, fontWeight: Typography.bold, textAlign: 'center', paddingVertical: 8 },
  error: { color: Colors.error, fontSize: Typography.caption, lineHeight: 18 },
  success: { color: Colors.success, fontSize: Typography.caption, lineHeight: 18, padding: 12, borderRadius: BorderRadius.md, backgroundColor: Colors.successSubtle },
});
