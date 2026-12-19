import React, { useRef, useState } from 'react';
import {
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
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import { V2ContentDraft } from '@/services/v2/content/v2ContentWriteRepository';
import type { ContentVisibility } from '@/components/ui/VisibilitySelector';
import {
  getPollOptionsError,
  isValidPollSurveyUrl,
  MAX_POLL_OPTIONS,
  normalizePollOptions,
  toPollCloseAt,
} from '@/components/poll/pollComposerUtils';
import { PollCloseDateField } from '@/components/poll/PollCloseDateField';
import { SuggestedChips, SUGGESTED_POLL_TAGS } from '@/components/ui/SuggestedChips';
import { appendUniqueChips, normalizePostTag, splitChipInput } from '@/components/modals/postComposerUtils';
import { PhotoAttachments, type PhotoAsset } from '@/components/ui/PhotoAttachments';

const INITIAL_OPTIONS = ['', ''];
const MAX_POLL_TAGS = 20;

export default function CreatePollScreen() {
  const v2Draft = useRef(new V2ContentDraft());
  const [question, setQuestion] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [options, setOptions] = useState(INITIAL_OPTIONS);
  const [externalSurveyUrl, setExternalSurveyUrl] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [visibility, setVisibility] = useState<ContentVisibility>('public');
  const [isPublishing, setIsPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [error, setError] = useState('');
  const [photoAssets, setPhotoAssets] = useState<PhotoAsset[]>([]);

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

  const addTags = (candidates: string[]) => setTags((current) => appendUniqueChips(current, candidates, normalizePostTag).slice(0, MAX_POLL_TAGS));
  const canAddTag = Boolean(tagDraft.trim()) && tags.length < MAX_POLL_TAGS;
  const commitTag = () => {
    addTags([tagDraft]);
    setTagDraft('');
  };
  const handleTagInput = (value: string) => {
    const parsed = splitChipInput(value);
    addTags(parsed.committed);
    setTagDraft(parsed.draft);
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
      {
        const id = await v2Draft.current.submit({
          kind: 'poll', title: trimmedQuestion,
          description: description.trim() || trimmedQuestion,
          visibility: visibility === 'private' ? 'private' : 'public',
          details: { poll_mode: trimmedSurveyUrl ? 'external' : 'native',
            external_url: trimmedSurveyUrl || null, closes_at: closesAt, results_visibility: 'always' },
          options: trimmedSurveyUrl ? [] : choices, tags, mediaAssets: photoAssets,
        });
        setPublished(true);
        router.replace({ pathname: '/v2-content/[id]', params: { id } } as never);
        return;
      }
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

              <PhotoAttachments assets={photoAssets} onChange={setPhotoAssets} />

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

              <View style={styles.field}>
                <Text style={styles.label}>Topics <Text style={styles.optional}>(optional)</Text></Text>
                <View style={styles.tagEntryRow}>
                  <View style={styles.tagInput}>
                    {tags.map((tag) => (
                      <View key={tag.toLocaleLowerCase()} style={styles.tagChip}>
                        <Text style={styles.tagText}>{tag}</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel={`Remove tag ${tag}`} hitSlop={6} onPress={() => setTags((current) => current.filter((value) => value !== tag))} style={styles.removeTagButton}>
                          <Ionicons name="close" size={14} color={Colors.textMuted} />
                        </Pressable>
                      </View>
                    ))}
                    <TextInput
                      accessibilityLabel="Add poll topic"
                      value={tagDraft}
                      onChangeText={handleTagInput}
                      onSubmitEditing={commitTag}
                      placeholder={tags.length ? 'Add topic' : 'Type a topic'}
                      placeholderTextColor={Colors.textMuted}
                      autoCapitalize="words"
                      maxLength={48}
                      returnKeyType="done"
                      blurOnSubmit={false}
                      style={styles.tagDraft}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add poll topic"
                    accessibilityState={{ disabled: !canAddTag }}
                    disabled={!canAddTag}
                    onPress={commitTag}
                    style={({ pressed }) => [styles.addTagButton, !canAddTag && styles.addTagButtonDisabled, pressed && styles.pressed]}
                  >
                    <Ionicons name="add" size={19} color={Colors.primary} />
                  </Pressable>
                </View>
                <SuggestedChips label="Suggested tags" itemType="tag" options={tags.length < MAX_POLL_TAGS ? SUGGESTED_POLL_TAGS : []} selected={tags} onSelect={(tag) => addTags([tag])} />
                {tags.length >= MAX_POLL_TAGS ? <Text style={styles.helperText}>You can add up to {MAX_POLL_TAGS} topics.</Text> : null}
              </View>

              {!hasExternalSurvey ? (
                <View style={styles.field}>
                  <View style={styles.sectionHeading}>
                    <Text style={styles.label}>Response options</Text>
                    <Text style={styles.optionCount}>{options.length}/{MAX_POLL_OPTIONS}</Text>
                  </View>
                  <View style={styles.optionList}>
                    {options.map((option, index) => (
                      <View key={`poll-option-${index}`} style={styles.optionRow}>
                        <View style={styles.optionNumber}>
                          <Text style={styles.optionNumberText}>{index + 1}</Text>
                        </View>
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
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  field: { gap: Spacing.sm },
  questionLabel: { color: Colors.textPrimary, fontSize: Typography.body, fontWeight: '600' },
  label: { color: Colors.textPrimary, fontSize: Typography.subhead, fontWeight: '600' },
  optional: { color: Colors.textMuted, fontWeight: '400' },
  questionInput: {
    minHeight: 54,
    paddingHorizontal: 0,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    backgroundColor: 'transparent',
    color: Colors.textPrimary,
    fontSize: Typography.body,
    fontWeight: '500',
  },
  input: {
    minHeight: 46,
    paddingHorizontal: 0,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    backgroundColor: 'transparent',
    color: Colors.textPrimary,
    fontSize: Typography.footnote,
  },
  descriptionInput: {
    minHeight: 92,
    paddingHorizontal: 0,
    paddingVertical: 11,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    backgroundColor: 'transparent',
    color: Colors.textPrimary,
    fontSize: Typography.footnote,
  },
  disclosureButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, alignSelf: 'flex-start' },
  disclosureText: { color: Colors.primary, fontSize: Typography.footnote, fontWeight: '600' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionCount: { color: Colors.textMuted, fontSize: Typography.caption },
  optionList: { gap: Spacing.sm },
  optionRow: {
    minHeight: 50,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceSubtle,
  },
  optionNumber: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.full, backgroundColor: Colors.surfaceHighlight },
  optionNumberText: { color: Colors.textMuted, fontSize: Typography.caption, fontWeight: '600' },
  optionInput: { flex: 1, minWidth: 0, borderWidth: 0, borderBottomWidth: 0, backgroundColor: 'transparent' },
  removeOptionButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tagEntryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  tagInput: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 5, paddingHorizontal: Spacing.sm, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.xs, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surfaceSubtle },
  tagChip: { minHeight: 32, paddingLeft: 10, paddingRight: 3, flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: BorderRadius.full, backgroundColor: Colors.surfaceElevated },
  tagText: { color: Colors.textSecondary, fontSize: Typography.caption },
  removeTagButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  tagDraft: { flex: 1, minWidth: 100, minHeight: 40, paddingHorizontal: Spacing.xs, color: Colors.textPrimary, fontSize: Typography.body },
  addTagButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.primaryBorder, borderRadius: BorderRadius.md, backgroundColor: Colors.primarySubtle },
  addTagButtonDisabled: { opacity: 0.45 },
  helperText: { color: Colors.textMuted, fontSize: Typography.caption, marginTop: Spacing.xs },
  settingsToggle: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 0,
  },
  settingsBody: { gap: Spacing.md, paddingTop: Spacing.sm },
  alternativeNote: {
    minHeight: 42,
    paddingHorizontal: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  alternativeText: { flex: 1, color: Colors.textSecondary, fontSize: Typography.caption },
  visibilityRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  visibilityControl: {
    width: 208,
    minHeight: 42,
    padding: 0,
    flexDirection: 'row',
  },
  visibilityOption: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  visibilityOptionSelected: { borderBottomColor: Colors.primary },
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
