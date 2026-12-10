import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BorderRadius, Colors, Spacing, Typography } from '../../constants/theme';
import { pollService } from '../../services/pollService';
import type { ContentVisibility } from '../../components/ui/VisibilitySelector';
import {
  getPollOptionsError,
  isValidPollSurveyUrl,
  MAX_POLL_OPTIONS,
  normalizePollOptions,
  toPollCloseAt,
} from '../../components/poll/pollComposerUtils';
import { PollCloseDateField } from '../../components/poll/PollCloseDateField';

const INITIAL_OPTIONS = ['', ''];

export default function CreatePollScreen() {
  const [question, setQuestion] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [options, setOptions] = useState(INITIAL_OPTIONS);
  const [externalSurveyUrl, setExternalSurveyUrl] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [visibility, setVisibility] = useState<ContentVisibility>('public');
  const [isPublishing, setIsPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [error, setError] = useState('');

  const hasExternalSurvey = externalSurveyUrl.trim().length > 0;

  const closeScreen = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  const updateOption = (index: number, value: string) => {
    setOptions((current) => current.map((option, optionIndex) => optionIndex === index ? value : option));
  };

  const removeOption = (index: number) => {
    setOptions((current) => current.filter((_, optionIndex) => optionIndex !== index));
  };

  const addOption = () => {
    setOptions((current) => current.length < MAX_POLL_OPTIONS ? [...current, ''] : current);
  };

  const handlePublish = async () => {
    if (isPublishing) return;
    setError('');

    const trimmedQuestion = question.trim();
    if (trimmedQuestion.length < 5 || trimmedQuestion.length > 180) {
      setError('Your question must be between 5 and 180 characters.');
      return;
    }

    const trimmedSurveyUrl = externalSurveyUrl.trim();
    if (trimmedSurveyUrl && !isValidPollSurveyUrl(trimmedSurveyUrl)) {
      setError('Enter a valid HTTPS survey link.');
      return;
    }

    const choices = normalizePollOptions(options);
    const choicesError = getPollOptionsError(choices, Boolean(trimmedSurveyUrl));
    if (choicesError) {
      setError(choicesError);
      return;
    }

    let closesAt: string | null;
    try {
      closesAt = toPollCloseAt(closeDate);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Choose a valid future close date.');
      return;
    }

    setIsPublishing(true);
    try {
      const created = await pollService.create({
        title: trimmedQuestion,
        description: description.trim(),
        options: trimmedSurveyUrl ? [] : choices,
        externalUrl: trimmedSurveyUrl || undefined,
        closesAt,
        visibility,
      });
      setPublished(true);
      Alert.alert('Poll published', 'Your poll is now in the student feed.');
      router.replace(`/post/${created.post.id}` as never);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish your poll. Please try again.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.screen}>
          <View style={styles.modal}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Create poll</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close create poll"
                onPress={closeScreen}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.field}>
                <Text style={styles.questionLabel}>Question</Text>
                <TextInput
                  accessibilityLabel="Poll question"
                  value={question}
                  onChangeText={setQuestion}
                  placeholder="Ask something..."
                  placeholderTextColor={Colors.textMuted}
                  maxLength={180}
                  returnKeyType="next"
                  style={styles.questionInput}
                />
              </View>

              <View style={styles.field}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: descriptionExpanded }}
                  onPress={() => setDescriptionExpanded((expanded) => !expanded)}
                  style={({ pressed }) => [styles.disclosureButton, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={descriptionExpanded ? 'remove-outline' : 'add-outline'}
                    size={17}
                    color={Colors.primary}
                  />
                  <Text style={styles.disclosureText}>
                    {descriptionExpanded ? 'Hide description' : description.trim() ? 'Edit description' : 'Add description'}
                  </Text>
                </Pressable>
                {descriptionExpanded ? (
                  <View style={styles.field}>
                    <Text style={styles.label}>Description <Text style={styles.optional}>(optional)</Text></Text>
                    <TextInput
                      accessibilityLabel="Poll description"
                      value={description}
                      onChangeText={setDescription}
                      placeholder="Add a little more context..."
                      placeholderTextColor={Colors.textMuted}
                      multiline
                      maxLength={6000}
                      textAlignVertical="top"
                      style={styles.descriptionInput}
                    />
                  </View>
                ) : null}
              </View>

              {!hasExternalSurvey ? (
                <View style={styles.field}>
                  <View style={styles.sectionHeading}>
                    <Text style={styles.label}>Options</Text>
                    <Text style={styles.optionCount}>{options.length}/{MAX_POLL_OPTIONS}</Text>
                  </View>
                  <View style={styles.optionList}>
                    {options.map((option, index) => (
                      <View key={`poll-option-${index}`} style={styles.optionRow}>
                        <TextInput
                          accessibilityLabel={`Option ${index + 1}`}
                          value={option}
                          onChangeText={(value) => updateOption(index, value)}
                          placeholder={`Option ${index + 1}`}
                          placeholderTextColor={Colors.textMuted}
                          maxLength={240}
                          returnKeyType="next"
                          style={[styles.input, styles.optionInput]}
                        />
                        {options.length > 2 ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Remove option ${index + 1}`}
                            onPress={() => removeOption(index)}
                            style={({ pressed }) => [styles.removeOptionButton, pressed && styles.pressed]}
                          >
                            <Ionicons name="close" size={18} color={Colors.textMuted} />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                  {options.length < MAX_POLL_OPTIONS ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={addOption}
                      style={({ pressed }) => [styles.disclosureButton, pressed && styles.pressed]}
                    >
                      <Ionicons name="add-outline" size={17} color={Colors.primary} />
                      <Text style={styles.disclosureText}>Add option</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <View style={styles.alternativeNote}>
                  <Ionicons name="link-outline" size={17} color={Colors.textSecondary} />
                  <Text style={styles.alternativeText}>This poll will use your external survey instead of answer options.</Text>
                </View>
              )}

              <View style={styles.field}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: settingsExpanded }}
                  onPress={() => setSettingsExpanded((expanded) => !expanded)}
                  style={({ pressed }) => [styles.settingsToggle, pressed && styles.pressed]}
                >
                  <Text style={styles.label}>More settings</Text>
                  <Ionicons
                    name={settingsExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={Colors.textSecondary}
                  />
                </Pressable>
                {settingsExpanded ? (
                  <View style={styles.settingsBody}>
                    <View style={styles.field}>
                      <Text style={styles.label}>External survey <Text style={styles.optional}>(optional)</Text></Text>
                      <TextInput
                        accessibilityLabel="External survey URL"
                        value={externalSurveyUrl}
                        onChangeText={setExternalSurveyUrl}
                        placeholder="https://..."
                        placeholderTextColor={Colors.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        textContentType="URL"
                        maxLength={2048}
                        style={styles.input}
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Poll closes <Text style={styles.optional}>(optional)</Text></Text>
                      <PollCloseDateField value={closeDate} onChange={setCloseDate} />
                    </View>
                  </View>
                ) : null}
              </View>

              <View style={styles.visibilityRow}>
                <Text style={styles.label}>Visibility</Text>
                <View accessibilityRole="radiogroup" style={styles.visibilityControl}>
                  {(['public', 'private'] as const).map((value) => {
                    const selected = visibility === value;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        aria-checked={selected}
                        onPress={() => setVisibility(value)}
                        style={({ pressed }) => [
                          styles.visibilityOption,
                          selected && styles.visibilityOptionSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={[styles.visibilityText, selected && styles.visibilityTextSelected]}>
                          {value === 'public' ? 'Public' : 'Private'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View style={styles.footer}>
              {error ? (
                <View accessibilityRole="alert" style={styles.errorBanner}>
                  <Ionicons name="alert-circle-outline" size={17} color={Colors.error} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: isPublishing, busy: isPublishing }}
                disabled={isPublishing}
                onPress={handlePublish}
                style={({ pressed }) => [
                  styles.publishButton,
                  (pressed && !isPublishing) && styles.publishPressed,
                  isPublishing && styles.publishDisabled,
                ]}
              >
                <Text style={styles.publishText}>
                  {isPublishing ? 'Publishing...' : published ? 'Published' : 'Publish poll'}
                </Text>
                {!isPublishing && !published ? (
                  <Ionicons name="arrow-forward" size={18} color={Colors.textOnPrimary} />
                ) : null}
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  keyboardAvoiding: { flex: 1 },
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  modal: {
    width: '100%',
    maxWidth: 660,
    maxHeight: '90%',
    flexGrow: 1,
    flexShrink: 1,
    overflow: 'hidden',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.xl,
  },
  header: {
    minHeight: 62,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  headerTitle: { color: Colors.textPrimary, fontSize: Typography.title2, fontWeight: '700' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.full },
  scroll: { flex: 1, minHeight: 0 },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  field: { gap: Spacing.sm },
  questionLabel: { color: Colors.textPrimary, fontSize: Typography.body, fontWeight: '600' },
  label: { color: Colors.textPrimary, fontSize: Typography.footnote, fontWeight: '600' },
  optional: { color: Colors.textMuted, fontWeight: '400' },
  questionInput: {
    minHeight: 54,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    color: Colors.textPrimary,
    fontSize: Typography.body,
    fontWeight: '500',
  },
  input: {
    minHeight: 46,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    color: Colors.textPrimary,
    fontSize: Typography.footnote,
  },
  descriptionInput: {
    minHeight: 92,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    color: Colors.textPrimary,
    fontSize: Typography.footnote,
  },
  disclosureButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, alignSelf: 'flex-start' },
  disclosureText: { color: Colors.primary, fontSize: Typography.footnote, fontWeight: '600' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionCount: { color: Colors.textMuted, fontSize: Typography.caption },
  optionList: { gap: Spacing.sm },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  optionInput: { flex: 1 },
  removeOptionButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  settingsToggle: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
  },
  settingsBody: { gap: Spacing.md, paddingTop: Spacing.sm },
  alternativeNote: {
    minHeight: 42,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
  },
  alternativeText: { flex: 1, color: Colors.textSecondary, fontSize: Typography.caption },
  visibilityRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  visibilityControl: {
    width: 208,
    minHeight: 42,
    padding: 3,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
  },
  visibilityOption: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.sm },
  visibilityOptionSelected: { backgroundColor: Colors.primary },
  visibilityText: { color: Colors.textSecondary, fontSize: Typography.caption, fontWeight: '600' },
  visibilityTextSelected: { color: Colors.textOnPrimary },
  errorBanner: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.error,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
  },
  errorText: { flex: 1, color: Colors.error, fontSize: Typography.footnote },
  footer: { padding: Spacing.md, gap: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  publishButton: {
    minHeight: 50,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
  },
  publishText: { color: Colors.textOnPrimary, fontSize: Typography.body, fontWeight: '700' },
  publishPressed: { opacity: 0.88 },
  publishDisabled: { opacity: 0.6 },
  pressed: { opacity: 0.78 },
});
