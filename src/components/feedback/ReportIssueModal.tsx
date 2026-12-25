import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { submitIssueReport } from '../../services/issueReportService';
import {
  type IssueReportCategory,
  type IssueReportDraft,
  type IssueReportFieldErrors,
  type IssueReportScreen,
} from '../../types/issueReport';
import {
  ISSUE_REPORT_CATEGORIES,
  ISSUE_REPORT_SCREENS,
  inferIssueReportScreen,
  validateIssueReportDraft,
} from '../../utils/issueReportUtils';
import { appAlert } from '@/utils/appAlert';
import { getModalAccessibilityProps } from '@/utils/modalAccessibility';

type Props = {
  visible: boolean;
  onClose: () => void;
};

const CATEGORY_PRESENTATION: Record<IssueReportCategory, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  'Design Issue': { label: 'Design', icon: 'color-palette-outline' },
  'Bug / Working Issue': { label: 'Bug', icon: 'bug-outline' },
  Suggestion: { label: 'Suggestion', icon: 'bulb-outline' },
  Other: { label: 'Other', icon: 'chatbubble-ellipses-outline' },
};

export function ReportIssueModal({ visible, onClose }: Props) {
  const pathname = usePathname();
  const { session } = useAuth();
  const titleRef = useRef<TextInputInstance>(null);
  const descriptionRef = useRef<TextInputInstance>(null);
  const submissionLock = useRef(false);
  const [category, setCategory] = useState<IssueReportCategory | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedScreen, setSelectedScreen] = useState<IssueReportScreen | null>(null);
  const screen = selectedScreen ?? inferIssueReportScreen(pathname);
  const [locationExpanded, setLocationExpanded] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<IssueReportFieldErrors>({});
  const [submissionError, setSubmissionError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = '#report-issue-description { scrollbar-width: none; -ms-overflow-style: none; } #report-issue-description::-webkit-scrollbar { display: none; width: 0; height: 0; }';
    document.head.appendChild(style);
    return () => style.remove();
  }, [visible]);

  const handleClose = () => {
    if (submissionLock.current) return;
    setSelectedScreen(null);
    setLocationExpanded(false);
    setFieldErrors({});
    setSubmissionError('');
    onClose();
  };

  const clearFieldError = (field: keyof IssueReportFieldErrors) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async () => {
    if (submissionLock.current) return;
    setSubmissionError('');

    const draft: IssueReportDraft = { category, title, description, screen };
    const errors = validateIssueReportDraft(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    if (!session?.user.id) {
      setSubmissionError('Sign in again before submitting your report.');
      return;
    }
    if (!category) return;

    submissionLock.current = true;
    setIsSubmitting(true);
    try {
      await submitIssueReport({ category, title, description, screen });
      setCategory(null);
      setTitle('');
      setDescription('');
      setSelectedScreen(null);
      setFieldErrors({});
      setSubmissionError('');
      setLocationExpanded(false);
      onClose();
      appAlert('Report submitted', 'Thank you for helping improve STUDOS.');
    } catch (cause) {
      setSubmissionError(cause instanceof Error ? cause.message : 'We could not submit your report. Please try again.');
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.scrim}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss report issue dialog"
          disabled={isSubmitting}
          onPress={handleClose}
          style={StyleSheet.absoluteFill}
        />
        <KeyboardAvoidingView
          style={styles.keyboardShell}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View
            {...getModalAccessibilityProps()}
            style={styles.dialog}
          >
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.heading}>Report an issue</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close report issue dialog"
                disabled={isSubmitting}
                onPress={handleClose}
                style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={21} color={Colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.field}>
                <Text style={styles.label}>Issue category <Text style={styles.required}>*</Text></Text>
                <View accessibilityRole="radiogroup" accessibilityLabel="Issue category" style={styles.categoryGrid}>
                  {ISSUE_REPORT_CATEGORIES.map((item) => {
                    const selected = category === item;
                    const presentation = CATEGORY_PRESENTATION[item];
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="radio"
                        accessibilityLabel={item}
                        accessibilityState={{ checked: selected }}
                        aria-checked={selected}
                        disabled={isSubmitting}
                        onPress={() => {
                          setCategory(item);
                          clearFieldError('category');
                        }}
                        style={({ pressed }) => [
                          styles.categoryOption,
                          selected && styles.categoryOptionSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.categoryTitleRow}>
                          <Ionicons
                            name={presentation.icon}
                            size={17}
                            color={selected ? Colors.primary : Colors.textSecondary}
                          />
                          <Text style={[styles.categoryTitle, selected && styles.categoryTitleSelected]}>{presentation.label}</Text>
                        </View>
                        {selected ? <Ionicons name="checkmark" size={17} color={Colors.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
                {fieldErrors.category ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.category}</Text> : null}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Issue title <Text style={styles.required}>*</Text></Text>
                <TextInput
                  ref={titleRef}
                  accessibilityLabel="Issue title"
                  accessibilityHint="Required, up to 120 characters"
                  value={title}
                  onChangeText={(value) => {
                    setTitle(value);
                    clearFieldError('title');
                  }}
                  placeholder="Short title"
                  placeholderTextColor={Colors.textMuted}
                  maxLength={120}
                  underlineColorAndroid="transparent"
                  returnKeyType="next"
                  onSubmitEditing={() => descriptionRef.current?.focus()}
                  editable={!isSubmitting}
                  style={styles.input}
                />
                {fieldErrors.title ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.title}</Text> : null}
              </View>

              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Description <Text style={styles.required}>*</Text></Text>
                  <Text style={styles.counter}>{description.length}/3000</Text>
                </View>
                <TextInput
                  ref={descriptionRef}
                  accessibilityLabel="Issue description"
                  accessibilityHint="Required, up to 3,000 characters"
                  nativeID="report-issue-description"
                  value={description}
                  onChangeText={(value) => {
                    setDescription(value);
                    clearFieldError('description');
                  }}
                  placeholder="What happened? What did you expect?"
                  placeholderTextColor={Colors.textMuted}
                  multiline
                  maxLength={3000}
                  textAlignVertical="top"
                  underlineColorAndroid="transparent"
                  editable={!isSubmitting}
                  style={[styles.input, styles.descriptionInput]}
                />
                {fieldErrors.description ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.description}</Text> : null}
              </View>

              <View style={[styles.field, styles.screenField]}>
                <Text style={styles.label}>Screen</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Screen or location: ${screen}`}
                  accessibilityState={{ expanded: locationExpanded }}
                  disabled={isSubmitting}
                  onPress={() => setLocationExpanded((expanded) => !expanded)}
                  style={({ pressed }) => [styles.locationButton, pressed && styles.pressed]}
                >
                  <Text style={styles.locationText}>{screen}</Text>
                  <Ionicons
                    name={locationExpanded ? 'chevron-up' : 'chevron-down'}
                    size={17}
                    color={Colors.textMuted}
                  />
                </Pressable>
                {locationExpanded ? (
                  <ScrollView
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Choose screen or location"
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    style={styles.locationMenu}
                  >
                    {ISSUE_REPORT_SCREENS.map((option) => (
                      <Pressable
                        key={option}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: screen === option }}
                        aria-checked={screen === option}
                        disabled={isSubmitting}
                        onPress={() => {
                          setSelectedScreen(option);
                          setLocationExpanded(false);
                          clearFieldError('screen');
                        }}
                        style={({ pressed }) => [
                          styles.locationOption,
                          screen === option && styles.locationOptionSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={[styles.locationOptionText, screen === option && styles.locationOptionTextSelected]}>
                          {option}
                        </Text>
                        {screen === option ? <Ionicons name="checkmark" size={17} color={Colors.primary} /> : null}
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}
                {fieldErrors.screen ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.screen}</Text> : null}
              </View>
            </ScrollView>

            <View style={styles.footer}>
              {submissionError ? (
                <Text accessibilityRole="alert" style={styles.submitError}>{submissionError}</Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Submit Report"
                accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }}
                disabled={isSubmitting}
                onPress={() => void handleSubmit()}
                style={({ pressed }) => [
                  styles.submitButton,
                  pressed && !isSubmitting && styles.pressed,
                  isSubmitting && styles.disabled,
                ]}
              >
                {isSubmitting ? (
                  <ActivityIndicator color={Colors.textOnPrimary} />
                ) : (
                  <Text style={styles.submitText}>Submit Report</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: Colors.overlay,
  },
  keyboardShell: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  dialog: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '90%',
    flexShrink: 1,
    overflow: 'hidden',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.xl,
  },
  header: {
    minHeight: 60,
    paddingVertical: Spacing.sm,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  headerText: { flex: 1 },
  heading: { color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: '700' },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.full },
  scroll: { flexShrink: 1, minHeight: 0 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  field: { gap: Spacing.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: Colors.textPrimary, fontSize: Typography.footnote, fontWeight: '600' },
  required: { color: Colors.primary },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: Spacing.sm },
  categoryOption: {
    width: '48%',
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  categoryOptionSelected: { borderBottomColor: Colors.primary },
  categoryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  categoryTitle: { flexShrink: 1, color: Colors.textSecondary, fontSize: Typography.caption, fontWeight: '600' },
  categoryTitleSelected: { color: Colors.primary },
  input: {
    minHeight: 46,
    paddingHorizontal: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    backgroundColor: 'transparent',
    color: Colors.textPrimary,
    fontSize: Typography.subhead,
  },
  descriptionInput: { minHeight: 106, paddingVertical: Spacing.md, lineHeight: 20 },
  counter: { color: Colors.textMuted, fontSize: Typography.caption },
  fieldError: { color: Colors.error, fontSize: Typography.caption, lineHeight: 17 },
  locationButton: {
    minHeight: 46,
    paddingHorizontal: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    backgroundColor: 'transparent',
  },
  locationText: { color: Colors.textPrimary, fontSize: Typography.subhead },
  screenField: { position: 'relative', zIndex: 1 },
  locationMenu: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 46,
    zIndex: 2,
    maxHeight: 220,
    paddingVertical: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  locationOption: {
    minHeight: 44,
    paddingHorizontal: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  locationOptionSelected: { backgroundColor: 'transparent' },
  locationOptionText: { color: Colors.textSecondary, fontSize: Typography.footnote },
  locationOptionTextSelected: { color: Colors.textPrimary, fontWeight: '600' },
  footer: { padding: Spacing.md, gap: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  submitError: {
    color: Colors.error,
    fontSize: Typography.caption,
    lineHeight: 17,
    textAlign: 'center',
  },
  submitButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
  },
  submitText: { color: Colors.textOnPrimary, fontSize: Typography.body, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.78 },
});
