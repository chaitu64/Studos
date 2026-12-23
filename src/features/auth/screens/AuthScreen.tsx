import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  authErrorMessage,
  authService,
  getAuthCallbackUrl,
  getGoogleOAuthCallbackUrl,
  getPasswordRecoveryUrl,
  SignupInput,
} from '@/services/shared/auth/authService';
import { useAuth } from '@/context/AuthContext';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import { safeBack } from '@/navigation/safeBack';
import {
  AnimatedSegmentedTabs,
  FadeInSlide,
  ScalePressable,
} from '@/components/motion/MotionPrimitives';
import { ReportIssueModal } from '@/components/feedback/ReportIssueModal';
import { BrandWordmark } from '@/components/ui/BrandWordmark';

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
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const signupInFlight = useRef(false);
  const { configurationError, authError } = useAuth();

  const set = (key: string, value: string) => setFields((current) => ({ ...current, [key]: value }));
  const fieldValue = (key: string) => fields[key] ?? '';

  const signInWithGoogle = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const redirectTo = getGoogleOAuthCallbackUrl();
      const { data, error: googleError } = await authService.signInWithGoogle(redirectTo, Platform.OS !== 'web');
      if (googleError) throw googleError;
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
    } catch (cause) {
      setError(authErrorMessage(cause, 'Google sign-in failed. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const submitSignup = async () => {
    if (signupInFlight.current) return;
    signupInFlight.current = true;
    const email = fieldValue('email').trim().toLowerCase();
    const payload: SignupInput = { email, password: fieldValue('password') };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data, error: signupError } = await authService.signUp(payload, getAuthCallbackUrl());
      if (signupError) {
        const details = signupError as { code?: string; message?: string };
        if (details.code === 'user_already_exists' || details.code === 'email_exists' || /already registered|already exists/i.test(details.message || '')) {
          setFields({ email });
          router.replace({
            pathname: '/login',
            params: { email, notice: 'If you already have an account, log in. Otherwise, try a different email address.' },
          });
          return;
        }
        throw signupError;
      }
      setFields({ email });
      if (data.user?.identities?.length === 0) {
        router.replace({
          pathname: '/login',
          params: { email, notice: 'If you already have an account, log in. Otherwise, try a different email address.' },
        });
        return;
      }
      if (data.session) router.replace('/(tabs)');
      else router.replace({
        pathname: '/login',
        params: {
          email,
          notice: 'Your account was created, but Supabase is still requiring email confirmation. Check your inbox or disable email confirmation in Supabase Authentication settings.',
        },
      });
    } catch (cause) {
      setError(authErrorMessage(cause, 'Account creation failed. Please try again.'));
    } finally {
      signupInFlight.current = false;
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');
    setNotice('');
    if (mode === 'signup') {
      if (!emailPattern.test(fieldValue('email').trim())) { setError('Enter a valid email address.'); return; }
      if (!passwordPattern.test(fieldValue('password'))) { setError('Use at least 8 characters, including a lowercase letter, an uppercase letter, and a number.'); return; }
      if (fieldValue('password') !== fieldValue('confirmPassword')) { setError('Your passwords do not match.'); return; }
      await submitSignup();
      return;
    }
    if (mode !== 'reset' && !emailPattern.test((fields.email || '').trim())) return setError('Enter a valid email address.');
    if (mode !== 'forgot' && !passwordPattern.test(fields.password || '')) return setError('Use at least 8 characters, including a lowercase letter, an uppercase letter, and a number.');
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error: loginError } = await authService.signIn(fields.email, fields.password);
        if (loginError) throw loginError;
      } else if (mode === 'forgot') {
        const { error: resetError } = await authService.resetPassword(fields.email, getPasswordRecoveryUrl());
        if (resetError) throw resetError;
        setNotice('If an account uses that email, a password reset link is on its way.');
      } else {
        const { error: updateError } = await authService.updatePassword(fields.password);
        if (updateError) throw updateError;
        setNotice('Your password has been updated.');
        router.replace('/(tabs)');
      }
    } catch (cause) {
      setError(authErrorMessage(cause, 'Authentication failed. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const renderInput = (
    key: string,
    label: string,
    options: { secure?: boolean; numeric?: boolean; email?: boolean; placeholder?: string; helper?: string } = {},
  ) => {
    const secure = Boolean(options.secure && !passwordVisible[key]);
    const val = fields[key] ?? '';
    const emailValid = Boolean(options.email && emailPattern.test(val.trim()));
    const isFocused = focusedKey === key;
    const iconName = options.email ? 'mail-outline' : options.secure ? 'lock-closed-outline' : 'create-outline';

    return (
      <View style={styles.field} key={key}>
        <Text style={styles.label}>{label}</Text>
        <View style={[styles.inputRow, isFocused && styles.inputRowFocused]}>
          <Ionicons name={iconName} size={18} color={isFocused ? Colors.primary : Colors.textMuted} style={styles.inputIcon} />
          <TextInput
            accessibilityLabel={label}
            autoCapitalize={options.email || options.secure ? 'none' : 'sentences'}
            autoCorrect={!options.email && !options.secure}
            keyboardType={options.email ? 'email-address' : options.numeric ? 'number-pad' : 'default'}
            secureTextEntry={secure}
            value={val}
            onChangeText={(value) => set(key, value)}
            onFocus={() => setFocusedKey(key)}
            onBlur={() => setFocusedKey((curr) => (curr === key ? null : curr))}
            placeholder={options.placeholder || label}
            placeholderTextColor={Colors.textSubtle}
            style={[styles.input, options.secure && styles.passwordInput]}
          />
          {options.email && emailValid ? (
            <View style={styles.validBadge}>
              <Ionicons name="checkmark" size={14} color={Colors.primary} />
            </View>
          ) : null}
          {options.secure ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={passwordVisible[key] ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
              onPress={() => setPasswordVisible((current) => ({ ...current, [key]: !current[key] }))}
              style={styles.passwordToggle}
            >
              <Ionicons name={passwordVisible[key] ? 'eye-off-outline' : 'eye-outline'} size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
        {options.helper ? <Text style={styles.helper}>{options.helper}</Text> : null}
      </View>
    );
  };

  const authMode = mode === 'login' || mode === 'signup';
  const title = mode === 'login'
    ? 'Find your people.'
    : mode === 'signup'
      ? 'Create your account.'
      : mode === 'reset'
        ? 'Choose a new password'
        : 'Forgot / reset password';
  const accentTitle = mode === 'login'
    ? 'Build your future.'
    : mode === 'signup'
      ? 'Start collaborating.'
      : '';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.topUtilityBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => safeBack()} style={styles.topUtilityBtn}>
              <Ionicons name="chevron-back" size={17} color={Colors.textSecondary} />
              <Text style={styles.topUtilityText}>Back</Text>
            </Pressable>
            <View style={styles.secureTag}>
              <View style={styles.secureDot} />
              <Text style={styles.secureText}>Secure sign-in</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Help and report issue" onPress={() => setHelpOpen(true)} style={styles.topUtilityBtn}>
              <Ionicons name="help-circle-outline" size={17} color={Colors.textSecondary} />
              <Text style={styles.topUtilityText}>Help</Text>
            </Pressable>
          </View>

          <FadeInSlide delay={0} distance={8}>
            <View style={styles.brand}>
              <View style={styles.brandPill}>
                <View style={styles.brandBadge}><Text style={styles.brandBadgeText}>S</Text></View>
                <BrandWordmark />
              </View>
              <Text style={styles.title}>
                {title}
                {accentTitle ? <Text style={styles.titleAccent}>{'\n'}{accentTitle}</Text> : null}
              </Text>
              <Text style={styles.subtitle}>
                {mode === 'signup'
                  ? 'Join students across campuses to collaborate, study, and build.'
                  : mode === 'login'
                    ? 'Your campus community, ready when you are.'
                    : mode === 'forgot'
                      ? 'Enter your email and we will send a secure password reset link.'
                      : 'Set a strong new password for your StuDos account.'}
              </Text>
            </View>
          </FadeInSlide>

          {configurationError ? (
            <View accessibilityRole="alert" style={styles.alertBanner}>
              <Ionicons name="alert-circle-outline" size={17} color={Colors.error} />
              <Text style={styles.alertText}>{configurationError}</Text>
            </View>
          ) : null}
          {authError ? (
            <View accessibilityRole="alert" style={styles.alertBanner}>
              <Ionicons name="alert-circle-outline" size={17} color={Colors.error} />
              <Text style={styles.alertText}>{authError}</Text>
            </View>
          ) : null}

          <FadeInSlide delay={60} distance={10}>
            <View style={styles.card}>
              {authMode ? (
                <AnimatedSegmentedTabs<'login' | 'signup'>
                  accessibilityLabel="Authentication mode"
                  variant="elevated"
                  options={[
                    { key: 'login', label: 'Log in' },
                    { key: 'signup', label: 'Sign up' },
                  ]}
                  value={mode}
                  onChange={(next) => {
                    if (next !== mode) {
                      router.replace({ pathname: next === 'login' ? '/login' : '/signup', params: fields.email ? { email: fields.email } : undefined });
                    }
                  }}
                  style={styles.modeSwitcher}
                />
              ) : (
                <View style={styles.recoveryHeader}>
                  <View style={styles.recoveryIcon}>
                    <Ionicons name={mode === 'reset' ? 'key-outline' : 'lock-closed-outline'} size={20} color={Colors.primary} />
                  </View>
                  <Text style={styles.recoveryCaption}>
                    {mode === 'forgot' ? 'One-time link · Expires automatically' : 'Minimum 8 characters with upper, lower & digit'}
                  </Text>
                </View>
              )}

              {authMode ? (
                <View style={styles.emailForm}>
                  {renderInput('email', 'College or personal email', { email: true, placeholder: 'you@college.edu' })}
                  {renderInput('password', 'Password', {
                    secure: true,
                    placeholder: 'Enter password',
                    helper: mode === 'signup' ? '8+ characters with uppercase, lowercase, and a number.' : undefined,
                  })}
                  {mode === 'signup'
                    ? renderInput('confirmPassword', 'Confirm password', { secure: true, placeholder: 'Re-enter password' })
                    : null}
                </View>
              ) : (
                <View style={styles.emailForm}>
                  {mode !== 'reset' ? renderInput('email', 'Email address', { email: true, placeholder: 'you@college.edu' }) : null}
                  {mode !== 'forgot' ? renderInput('password', 'New password', { secure: true, placeholder: '8+ characters' }) : null}
                </View>
              )}

              {mode === 'login' ? (
                <View style={styles.loginMetaRow}>
                  <Text style={styles.rememberHint}>Encrypted session storage</Text>
                  <Link href="/forgot-password" style={styles.forgotLink}>Forgot password?</Link>
                </View>
              ) : null}

              {error ? (
                <View accessibilityRole="alert" style={styles.alertBanner}>
                  <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
                  <Text style={styles.alertText}>{error}</Text>
                </View>
              ) : null}
              {notice ? (
                <View accessibilityRole="alert" style={styles.successBanner}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={Colors.success} />
                  <Text style={styles.successText}>{notice}</Text>
                </View>
              ) : null}

              <ScalePressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || Boolean(configurationError) }}
                disabled={busy || Boolean(configurationError)}
                onPress={() => void submit()}
                style={[styles.primaryCta, (busy || Boolean(configurationError)) && styles.disabled]}
              >
                {busy ? (
                  <ActivityIndicator color={Colors.textOnPrimary} />
                ) : (
                  <View style={styles.ctaRow}>
                    <Text style={styles.primaryCtaText}>
                      {mode === 'login'
                        ? 'Log in to StuDos'
                        : mode === 'signup'
                          ? 'Create account'
                          : mode === 'reset'
                            ? 'Update password'
                            : 'Send reset link'}
                    </Text>
                    <Ionicons name="arrow-forward" size={17} color={Colors.textOnPrimary} />
                  </View>
                )}
              </ScalePressable>

              {authMode ? (
                <>
                  <View style={styles.divider}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>or continue with</Text>
                    <View style={styles.dividerLine} />
                  </View>

                  <ScalePressable
                    accessibilityRole="button"
                    accessibilityLabel="Continue with Google"
                    accessibilityState={{ disabled: busy || Boolean(configurationError) }}
                    disabled={busy || Boolean(configurationError)}
                    onPress={() => void signInWithGoogle()}
                    style={[styles.googleButton, (busy || Boolean(configurationError)) && styles.disabled]}
                  >
                    <Text style={styles.googleMark}>G</Text>
                    <Text style={styles.googleText}>{busy ? 'Connecting to Google…' : 'Continue with Google'}</Text>
                    {busy ? <ActivityIndicator size="small" color={Colors.textOnWhite} /> : null}
                  </ScalePressable>
                </>
              ) : null}

              <View style={styles.footer}>
                {mode === 'login' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.replace({ pathname: '/signup', params: fields.email ? { email: fields.email } : undefined })}
                    style={styles.secondarySwitchBtn}
                  >
                    <Ionicons name="person-add-outline" size={16} color={Colors.textSecondary} />
                    <Text style={styles.secondarySwitchText}>Create account with college details</Text>
                  </Pressable>
                ) : mode === 'signup' ? (
                  <View style={styles.inlineFooter}>
                    <Text style={styles.inlineFooterMuted}>Already have an account? </Text>
                    <Link href="/login" style={styles.inlineFooterLink}>Log in</Link>
                  </View>
                ) : (
                  <Link href="/login" style={styles.inlineFooterLink}>Back to login</Link>
                )}
              </View>
            </View>
          </FadeInSlide>

          <FadeInSlide delay={120} distance={8}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Trouble signing in? Report an issue"
              onPress={() => setHelpOpen(true)}
              style={styles.helpCard}
            >
              <View style={styles.helpIcon}>
                <Ionicons name="shield-checkmark-outline" size={17} color={Colors.primary} />
              </View>
              <View style={styles.helpCopy}>
                <Text style={styles.helpTitle}>Trouble signing in?</Text>
                <Text style={styles.helpSubtitle}>Report an authentication or email issue directly.</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.legalFooter}>STUDOS · For students, by students</Text>
          </FadeInSlide>
        </ScrollView>
      </KeyboardAvoidingView>
      <ReportIssueModal visible={helpOpen} onClose={() => setHelpOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
    gap: 14,
  },
  topUtilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  topUtilityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 8,
  },
  topUtilityText: {
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
    fontWeight: Typography.semiBold,
  },
  secureTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secureDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  secureText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: Typography.medium,
  },
  brand: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 4,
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
  title: {
    color: Colors.textPrimary,
    fontSize: Typography.title1,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  titleAccent: { color: Colors.primary },
  subtitle: {
    color: Colors.textMuted,
    fontSize: Typography.subhead,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 340,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 18,
    gap: 14,
  },
  modeSwitcher: { marginBottom: 2 },
  recoveryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 4,
  },
  recoveryIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.primarySubtle,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryCaption: { flex: 1, color: Colors.textMuted, fontSize: 12, lineHeight: 17 },
  emailForm: { gap: 12 },
  field: { gap: 6 },
  label: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold },
  inputRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
  },
  inputRowFocused: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surfaceElevated,
  },
  inputIcon: { marginRight: 9 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    color: Colors.textPrimary,
    fontSize: 14,
    outlineStyle: 'none' as any,
  },
  passwordInput: { paddingRight: 8 },
  validBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passwordToggle: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helper: { color: Colors.textMuted, fontSize: 11, lineHeight: 15 },
  loginMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -2,
  },
  rememberHint: { color: Colors.textSubtle, fontSize: 11 },
  forgotLink: { color: Colors.primary, fontSize: 12, fontWeight: Typography.bold },
  primaryCta: {
    minHeight: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryCtaText: { color: Colors.textOnPrimary, fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.55 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { height: 1, flex: 1, backgroundColor: Colors.divider },
  dividerText: { color: Colors.textSubtle, fontSize: 11 },
  googleButton: {
    minHeight: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleMark: { color: '#EA4335', fontWeight: '800', fontSize: 17 },
  googleText: { color: Colors.textOnWhite, fontWeight: '700', fontSize: 14 },
  footer: { paddingTop: 2 },
  secondarySwitchBtn: {
    minHeight: 46,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondarySwitchText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold },
  inlineFooter: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 4 },
  inlineFooterMuted: { color: Colors.textMuted, fontSize: 13 },
  inlineFooterLink: { color: Colors.primary, fontWeight: '700', fontSize: 13, textAlign: 'center', paddingVertical: 4 },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.errorSubtle,
    borderWidth: 1,
    borderColor: 'rgba(224, 122, 122, 0.35)',
  },
  alertText: { flex: 1, color: Colors.error, fontSize: 12, lineHeight: 17 },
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
  successText: { flex: 1, color: Colors.success, fontSize: 12, lineHeight: 17 },
  helpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  helpIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.primarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpCopy: { flex: 1, gap: 2 },
  helpTitle: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  helpSubtitle: { color: Colors.textMuted, fontSize: 11 },
  legalFooter: {
    marginTop: 10,
    textAlign: 'center',
    color: Colors.textSubtle,
    fontSize: 11,
  },
});
