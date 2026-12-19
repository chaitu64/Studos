import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { authErrorMessage, authService } from '../services/shared/auth/authService';
import { BorderRadius, Colors, Spacing, Typography } from '../constants/theme';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { FadeInSlide, ScalePressable } from '../components/motion/MotionPrimitives';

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
    if (!emailPattern.test(email.trim())) {
      setError('Return to account creation and enter a valid email address.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    setAlreadyConfirmed(false);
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
    } finally {
      setBusy(false);
    }
  };

  const changeEmail = () => router.replace({ pathname: '/signup', params: { email } });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <FadeInSlide delay={0} distance={8}>
          <View style={styles.brandPill}>
            <View style={styles.brandBadge}><Text style={styles.brandBadgeText}>S</Text></View>
            <BrandWordmark />
          </View>
        </FadeInSlide>

        <FadeInSlide delay={60} distance={10}>
          <View style={styles.card}>
            <View style={styles.icon}>
              <Ionicons name="mail-unread-outline" size={24} color={Colors.primary} />
            </View>
            <Text accessibilityRole="header" style={styles.title}>Verify your email</Text>
            <Text style={styles.body}>We sent a verification link to</Text>
            <View style={styles.emailPill}>
              <Ionicons name="mail-outline" size={15} color={Colors.primary} />
              <Text selectable style={styles.email}>{email || 'your registered email address'}</Text>
            </View>
            <Text style={styles.body}>
              Open the email and tap <Text style={styles.highlight}>Verify Email</Text>. Once confirmed, StuDos will automatically continue to your profile setup.
            </Text>

            {message ? (
              <View accessibilityRole="alert" style={styles.successBanner}>
                <Ionicons name="checkmark-circle-outline" size={16} color={Colors.success} />
                <Text style={styles.success}>{message}</Text>
              </View>
            ) : null}
            {error ? (
              <View accessibilityRole="alert" style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
                <Text style={styles.error}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              <ScalePressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || seconds > 0 }}
                disabled={busy || seconds > 0}
                onPress={() => void resend()}
                style={[styles.primary, (busy || seconds > 0) && styles.disabled]}
              >
                {busy ? (
                  <ActivityIndicator color={Colors.textOnPrimary} />
                ) : (
                  <Text style={styles.primaryText}>
                    {seconds > 0 ? `Resend link in ${seconds}s` : 'Resend confirmation email'}
                  </Text>
                )}
              </ScalePressable>

              <Pressable accessibilityRole="button" onPress={changeEmail} style={styles.secondary}>
                <Text style={styles.secondaryText}>Change email address</Text>
              </Pressable>
            </View>

            <Link href="/login" style={styles.link}>
              {alreadyConfirmed ? 'Log in now →' : 'Return to login'}
            </Link>
          </View>
        </FadeInSlide>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 28,
    gap: 16,
  },
  brandPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  brandBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 20,
    gap: 12,
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: Colors.primarySubtle,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: Colors.textPrimary, fontSize: 26, lineHeight: 32, fontWeight: '700' },
  body: { color: Colors.textMuted, fontSize: Typography.subhead, lineHeight: 21 },
  highlight: { color: Colors.textPrimary, fontWeight: '700' },
  emailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  email: { flex: 1, color: Colors.textPrimary, fontSize: Typography.subhead, fontWeight: '600' },
  actions: { gap: 10, marginTop: 4 },
  primary: {
    minHeight: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  disabled: { opacity: 0.5 },
  primaryText: { color: Colors.textOnPrimary, fontSize: 14, fontWeight: '700' },
  secondary: {
    minHeight: 46,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: Colors.textSecondary, fontWeight: Typography.semiBold, fontSize: 13 },
  link: { color: Colors.primary, fontWeight: '700', textAlign: 'center', paddingVertical: 6, fontSize: 13 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.errorSubtle,
    borderWidth: 1,
    borderColor: 'rgba(224, 122, 122, 0.35)',
  },
  error: { flex: 1, color: Colors.error, fontSize: 12, lineHeight: 17 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.successSubtle,
    borderWidth: 1,
    borderColor: 'rgba(143, 181, 154, 0.3)',
  },
  success: { flex: 1, color: Colors.success, fontSize: 12, lineHeight: 17 },
});
