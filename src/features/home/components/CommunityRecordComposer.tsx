import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import {
  appendUniqueChips,
  appendUniqueLinks,
  normalizePostTag,
  parseHttpsLinks,
  splitChipInput,
} from '@/components/modals/postComposerUtils';
import { VisibilitySelector, type ContentVisibility } from '@/components/ui/VisibilitySelector';
import { SuggestedChips, SUGGESTED_SKILLS } from '@/components/ui/SuggestedChips';
import { PhotoAttachments, type PhotoAsset } from '@/components/ui/PhotoAttachments';
import type { StudentHelpRequest, StudentProblem } from '@/services/studentCommunityService';

export type CommunityDraft = {
  title: string;
  description: string;
  context?: string;
  expectedSolution?: string;
  attachments: string[];
  category: string;
  tags: string[];
  skillsNeeded: string[];
  helpType: string;
  visibility: ContentVisibility;
  mediaAssets: PhotoAsset[];
};

type Props = {
  visible: boolean;
  kind: 'problem' | 'help';
  initial?: StudentProblem | StudentHelpRequest;
  onClose: () => void;
  onSubmit: (draft: CommunityDraft) => Promise<void>;
};

const PROBLEM_CATEGORIES = ['Campus', 'Technology', 'Learning', 'Other'];
const HELP_TYPE_OPTIONS = [
  { value: 'collaboration', label: 'Collaboration', icon: 'people-outline' },
  { value: 'technical', label: 'Technical', icon: 'code-slash-outline' },
  { value: 'mentorship', label: 'Mentorship', icon: 'school-outline' },
  { value: 'feedback', label: 'Feedback', icon: 'chatbubble-ellipses-outline' },
  { value: 'other', label: 'Other', icon: 'ellipsis-horizontal' },
] as const;

const isActivationKey = (key: string) => key === 'Enter' || key === ' ' || key === 'Space' || key === 'Spacebar';

export function CommunityRecordComposer({ visible, kind, initial, onClose, onSubmit }: Props) {
  const { width } = useWindowDimensions();
  const isHelp = kind === 'help';
  const initialProblem = kind === 'problem' && initial ? initial as StudentProblem : undefined;
  const initialHelpRequest = isHelp && initial ? initial as StudentHelpRequest : undefined;
  const savedCategory = initialProblem?.category || initialHelpRequest?.category || '';
  const savedCategoryIsPreset = PROBLEM_CATEGORIES.includes(savedCategory);
  const [title, setTitle] = useState(initialProblem?.title || initialHelpRequest?.title || '');
  const [description, setDescription] = useState(initialProblem?.description || initialHelpRequest?.description || '');
  const [context, setContext] = useState(initialProblem?.context || '');
  const [expectedSolution, setExpectedSolution] = useState(initialProblem?.expectedSolution || '');
  const [category, setCategory] = useState(savedCategory && !savedCategoryIsPreset ? 'Other' : savedCategory);
  const [customCategory, setCustomCategory] = useState(savedCategory && !savedCategoryIsPreset ? savedCategory : '');
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [tags, setTags] = useState<string[]>(() => appendUniqueChips([], initialProblem?.tags || [], normalizePostTag));
  const [tagDraft, setTagDraft] = useState('');
  const [skills, setSkills] = useState<string[]>(initialHelpRequest?.skillsNeeded || initialProblem?.skillsNeeded || []);
  const [skillDraft, setSkillDraft] = useState('');
  const [helpType, setHelpType] = useState(initialHelpRequest?.helpType || 'technical');
  const [focusedHelpType, setFocusedHelpType] = useState('');
  const [visibility, setVisibility] = useState<ContentVisibility>(initialProblem?.visibility || initialHelpRequest?.visibility || 'public');
  const [photoAssets, setPhotoAssets] = useState<PhotoAsset[]>([]);
  const [supportingLinks, setSupportingLinks] = useState<string[]>(initialProblem?.attachments || initialHelpRequest?.attachments || []);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [moreDetailsExpanded, setMoreDetailsExpanded] = useState(Boolean(initialHelpRequest?.attachments.length));
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success'>('idle');
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (successTimer.current) clearTimeout(successTimer.current);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.id = 'community-record-description-scrollbar';
    style.textContent = '#community-record-description { overflow-y: auto !important; scrollbar-width: none; -ms-overflow-style: none; } #community-record-description::-webkit-scrollbar { display: none; width: 0; height: 0; }';
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const addTags = (candidates: string[]) => setTags((current) => appendUniqueChips(current, candidates, normalizePostTag));
  const commitTag = () => {
    addTags([tagDraft]);
    setTagDraft('');
  };
  const handleTagInput = (value: string) => {
    const parsed = splitChipInput(value);
    addTags(parsed.committed);
    setTagDraft(parsed.draft);
  };

  const addSkills = (candidates: string[]) => setSkills((current) => appendUniqueChips(current, candidates));
  const commitSkill = () => {
    addSkills([skillDraft]);
    setSkillDraft('');
  };
  const handleSkillInput = (value: string) => {
    const parsed = splitChipInput(value);
    addSkills(parsed.committed);
    setSkillDraft(parsed.draft);
  };

  const renderSkillsField = (fieldStyle?: StyleProp<ViewStyle>) => (
    <View style={[styles.field, fieldStyle]}>
      <Text style={styles.label}>Skills needed <Text style={styles.optional}>(optional)</Text></Text>
      <View style={styles.skillEntryRow}>
        <View style={[styles.tagInput, styles.skillInput]}>
          {skills.map((skill) => (
            <View key={skill.toLocaleLowerCase()} style={styles.skillChip}>
              <Text style={styles.skillText}>{skill}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove skill ${skill}`} hitSlop={7} onPress={() => setSkills((current) => current.filter((value) => value !== skill))} style={styles.skillRemove}>
                <Ionicons name="close" size={14} color={Colors.textSecondary} />
              </Pressable>
            </View>
          ))}
          <TextInput
            accessibilityLabel="Add a skill"
            placeholder={skills.length ? 'Add skill' : 'Type a skill, then press +'}
            placeholderTextColor={Colors.textMuted}
            value={skillDraft}
            onChangeText={handleSkillInput}
            onSubmitEditing={commitSkill}
            returnKeyType="done"
            blurOnSubmit={false}
            style={styles.tagTextInput}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add skill"
          accessibilityState={{ disabled: !skillDraft.trim() }}
          disabled={!skillDraft.trim()}
          onPress={commitSkill}
          style={[styles.addChipButton, !skillDraft.trim() && styles.addChipButtonDisabled]}
        >
          <Ionicons name="add" size={19} color={Colors.primary} />
        </Pressable>
      </View>
      <Text style={styles.helperText}>Students with matching skills can find this post.</Text>
      <SuggestedChips label="Suggested skills" itemType="skill" options={SUGGESTED_SKILLS} selected={skills} onSelect={(skill) => addSkills([skill])} />
    </View>
  );

  const addSupportingLinks = () => {
    if (!linkDraft.trim()) return;
    try {
      const parsed = parseHttpsLinks(linkDraft);
      setSupportingLinks((current) => appendUniqueLinks(current, parsed));
      setLinkDraft('');
      setLinkError('');
    } catch (cause) {
      setLinkError(cause instanceof Error ? cause.message : 'Enter valid HTTPS links.');
    }
  };

  const submit = async () => {
    if (status === 'submitting' || status === 'success') return;
    const submittedTags = appendUniqueChips(tags, [tagDraft], normalizePostTag);
    const submittedSkills = appendUniqueChips(skills, [skillDraft]);
    let submittedLinks = supportingLinks;
    if (linkDraft.trim()) {
      try {
        submittedLinks = appendUniqueLinks(supportingLinks, parseHttpsLinks(linkDraft));
      } catch (cause) {
        setMoreDetailsExpanded(true);
        setLinkError(cause instanceof Error ? cause.message : 'Enter valid HTTPS links.');
        setError('Review the supporting links and try again.');
        return;
      }
    }

    const resolvedCategory = category === 'Other' ? customCategory.trim() || 'Other' : category.trim();
    if (title.trim().length < 8 || title.trim().length > 180) {
      setError('Titles must be 8 to 180 characters.');
      return;
    }
    if (description.trim().length < 80 || description.trim().length > 6000) {
      setError(isHelp ? 'Describe your request in 80 to 6000 characters.' : 'Describe the problem in 80 to 6000 characters.');
      return;
    }
    if (!resolvedCategory || (isHelp && !HELP_TYPE_OPTIONS.some((option) => option.value === helpType))) {
      setError(isHelp ? 'Choose a category and type of help.' : 'Choose a category.');
      return;
    }
    setError('');
    setLinkError('');
    setStatus('submitting');
    try {
      await onSubmit({
        title,
        description,
        context,
        expectedSolution,
        attachments: submittedLinks,
        category: resolvedCategory,
        tags: isHelp ? [] : submittedTags,
        skillsNeeded: submittedSkills,
        helpType: isHelp ? helpType : '',
        visibility,
        mediaAssets: photoAssets,
      });
      setSupportingLinks(submittedLinks);
      setStatus('success');
      successTimer.current = setTimeout(onClose, 850);
    } catch (cause) {
      const message = cause instanceof Error
        ? cause.message
        : cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string'
          ? cause.message
          : '';
      setError(message || 'This post could not be published. Please try again.');
      setStatus('idle');
    }
  };

  const removeTag = (tag: string) => setTags((current) => current.filter((value) => value !== tag));
  const removeLink = (link: string) => setSupportingLinks((current) => current.filter((value) => value !== link));

  return (
    <>
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.scrim} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close composer" style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <View style={[styles.modalCard, width >= 768 && styles.modalCardDesktop]}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.title}>{isHelp ? 'Request help' : initial ? 'Edit problem' : 'Post a problem'}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={21} color={Colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

              <View style={styles.field}>
                <Text style={styles.label}>{isHelp ? 'Help request title' : 'Problem title'}</Text>
                <TextInput
                  accessibilityLabel={isHelp ? 'Help request title' : 'Problem title'}
                  placeholder={isHelp ? 'What do you need help with?' : "What's the problem?"}
                  placeholderTextColor={Colors.textMuted}
                  value={title}
                  onChangeText={setTitle}
                  maxLength={180}
                  style={styles.input}
                  returnKeyType="next"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Description</Text>
                <TextInput
                  accessibilityLabel="Description"
                  nativeID="community-record-description"
                  placeholder={isHelp ? "Explain what you're stuck on and what support you need..." : 'Describe the problem clearly...'}
                  placeholderTextColor={Colors.textMuted}
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={6}
                  maxLength={6000}
                  scrollEnabled
                  textAlignVertical="top"
                  style={[styles.input, styles.descriptionInput]}
                />
              </View>
              <PhotoAttachments assets={photoAssets} onChange={setPhotoAssets} />

              {!isHelp ? renderSkillsField() : null}

              {!isHelp ? (
                <View style={[styles.fieldsRow, width >= 768 && styles.fieldsRowDesktop]}>
                  <View style={[styles.field, styles.rowField, width >= 768 && styles.rowFieldDesktop]}>
                    <Text style={styles.label}>Category</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Choose category"
                      accessibilityState={{ expanded: categoryOpen }}
                      onPress={() => setCategoryOpen((open) => !open)}
                      style={styles.dropdown}
                    >
                      <Text style={[styles.dropdownText, !category && styles.placeholder]}>{category || 'Select category'}</Text>
                      <Ionicons name={categoryOpen ? 'chevron-up' : 'chevron-down'} size={17} color={Colors.textMuted} />
                    </Pressable>
                    {categoryOpen ? (
                      <View style={styles.dropdownOptions}>
                        {PROBLEM_CATEGORIES.map((option) => (
                          <Pressable
                            key={option}
                            accessibilityRole="button"
                            accessibilityState={{ selected: category === option }}
                            onPress={() => {
                              setCategory(option);
                              setCategoryOpen(false);
                            }}
                            style={[styles.dropdownOption, category === option && styles.dropdownOptionSelected]}
                          >
                            <Text style={[styles.dropdownOptionText, category === option && styles.dropdownOptionTextSelected]}>{option}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                    {category === 'Other' ? (
                      <TextInput
                        accessibilityLabel="Custom category"
                        placeholder="Your category"
                        placeholderTextColor={Colors.textMuted}
                        value={customCategory}
                        onChangeText={setCustomCategory}
                        style={[styles.input, styles.customCategoryInput]}
                      />
                    ) : null}
                  </View>

                  <View style={[styles.field, styles.rowField, width >= 768 && styles.rowFieldDesktop]}>
                    <Text style={styles.label}>Tags</Text>
                    <View style={styles.tagEntryRow}>
                      <View style={[styles.tagInput, styles.tagInputFlex]}>
                        {tags.map((tag) => (
                          <View key={tag.toLocaleLowerCase()} style={styles.tagChip}>
                            <Text style={styles.tagText}>{tag}</Text>
                            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${tag}`} hitSlop={5} onPress={() => removeTag(tag)}>
                              <Ionicons name="close" size={14} color={Colors.textSecondary} />
                            </Pressable>
                          </View>
                        ))}
                        <TextInput
                          accessibilityLabel="Add tags"
                          placeholder={tags.length ? 'Add tag' : 'Type a tag'}
                          placeholderTextColor={Colors.textMuted}
                          value={tagDraft}
                          onChangeText={handleTagInput}
                          onSubmitEditing={commitTag}
                          returnKeyType="done"
                          blurOnSubmit={false}
                          style={styles.tagTextInput}
                        />
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Add tag"
                        accessibilityState={{ disabled: !tagDraft.trim() }}
                        disabled={!tagDraft.trim()}
                        onPress={commitTag}
                        style={[styles.addChipButton, !tagDraft.trim() && styles.addChipButtonDisabled]}
                      >
                        <Ionicons name="add" size={19} color={Colors.primary} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ) : (
                <>
                  <View style={[styles.fieldsRow, width >= 768 && styles.fieldsRowDesktop]}>
                    <View style={[styles.field, styles.rowField, width >= 768 && styles.rowFieldDesktop]}>
                      <Text style={styles.label}>Category</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Choose category"
                        accessibilityState={{ expanded: categoryOpen }}
                        onPress={() => setCategoryOpen(true)}
                        style={styles.dropdown}
                      >
                        <Text style={[styles.dropdownText, !category && styles.placeholder]}>{category || 'Select category'}</Text>
                        <Ionicons name="chevron-down" size={17} color={Colors.textMuted} />
                      </Pressable>
                      {category === 'Other' ? (
                        <TextInput
                          accessibilityLabel="Custom category"
                          placeholder="Your category"
                          placeholderTextColor={Colors.textMuted}
                          value={customCategory}
                          onChangeText={setCustomCategory}
                          style={[styles.input, styles.customCategoryInput]}
                        />
                      ) : null}
                    </View>
                    {renderSkillsField(width >= 768 ? styles.rowFieldDesktop : undefined)}
                  </View>
                  <View style={styles.field}>
                    <Text style={styles.label}>Type of help</Text>
                    <View accessibilityRole="radiogroup" accessibilityLabel="Type of help" style={styles.typeOptions}>
                      {HELP_TYPE_OPTIONS.map((option) => (
                        <Pressable
                          key={option.value}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: helpType === option.value }}
                          aria-checked={helpType === option.value}
                          onFocus={() => setFocusedHelpType(option.value)}
                          onBlur={() => setFocusedHelpType('')}
                          onKeyDown={(event) => {
                            if (isActivationKey(event.nativeEvent.key)) {
                              event.preventDefault();
                              setHelpType(option.value);
                            }
                          }}
                          onPress={() => setHelpType(option.value)}
                          style={[
                            styles.typeChip,
                            helpType === option.value && styles.typeChipSelected,
                            focusedHelpType === option.value && styles.typeChipFocused,
                          ]}
                        >
                          <Ionicons name={option.icon} size={16} color={helpType === option.value ? Colors.primary : Colors.textSecondary} />
                          <Text style={[styles.typeText, helpType === option.value && styles.typeTextSelected]}>{option.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </>
              )}

              {isHelp ? (
                <View style={styles.field}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: moreDetailsExpanded }}
                    onPress={() => setMoreDetailsExpanded((expanded) => !expanded)}
                    style={styles.moreDetailsButton}
                  >
                    <Text style={styles.moreDetailsText}>Supporting links <Text style={styles.optional}>(optional)</Text></Text>
                    <View style={styles.moreDetailsAction}>
                      {supportingLinks.length ? <Text style={styles.linkCount}>{supportingLinks.length}</Text> : null}
                      <Ionicons name={moreDetailsExpanded ? 'chevron-up' : 'chevron-down'} size={17} color={Colors.textSecondary} />
                    </View>
                  </Pressable>
                  {moreDetailsExpanded ? (
                    <View style={styles.details}>
                      <SupportingLinks
                        links={supportingLinks}
                        draft={linkDraft}
                        error={linkError}
                        onDraftChange={setLinkDraft}
                        onAdd={addSupportingLinks}
                        onRemove={removeLink}
                        showLabel={false}
                      />
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={styles.field}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: moreDetailsExpanded }}
                    onPress={() => setMoreDetailsExpanded((expanded) => !expanded)}
                    style={styles.moreDetailsButton}
                  >
                    <Text style={styles.moreDetailsText}>More details</Text>
                    <Ionicons name={moreDetailsExpanded ? 'chevron-up' : 'chevron-down'} size={17} color={Colors.textSecondary} />
                  </Pressable>
                  {moreDetailsExpanded ? (
                    <View style={styles.details}>
                      <View style={styles.field}>
                        <Text style={styles.label}>Context <Text style={styles.optional}>(optional)</Text></Text>
                        <TextInput
                          accessibilityLabel="Context (optional)"
                          placeholder="Add relevant background..."
                          placeholderTextColor={Colors.textMuted}
                          value={context}
                          onChangeText={setContext}
                          multiline
                          textAlignVertical="top"
                          style={[styles.input, styles.optionalTextArea]}
                        />
                      </View>
                      <View style={styles.field}>
                        <Text style={styles.label}>Expected solution <Text style={styles.optional}>(optional)</Text></Text>
                        <TextInput
                          accessibilityLabel="Expected solution (optional)"
                          placeholder="What outcome would help?"
                          placeholderTextColor={Colors.textMuted}
                          value={expectedSolution}
                          onChangeText={setExpectedSolution}
                          multiline
                          textAlignVertical="top"
                          style={[styles.input, styles.optionalTextArea]}
                        />
                      </View>
                      <SupportingLinks
                        links={supportingLinks}
                        draft={linkDraft}
                        error={linkError}
                        onDraftChange={setLinkDraft}
                        onAdd={addSupportingLinks}
                        onRemove={removeLink}
                      />
                    </View>
                  ) : null}
                </View>
              )}

              <View style={styles.visibility}>
                <Text style={styles.label}>Visibility</Text>
                <VisibilitySelector
                  value={visibility}
                  onChange={setVisibility}
                  compactSegmented
                  minimal
                  style={isHelp ? styles.helpVisibilitySelector : undefined}
                />
              </View>
            </ScrollView>

            <View style={styles.footer}>
              <Pressable
                accessibilityRole="button"
                disabled={status === 'submitting' || status === 'success'}
                onPress={submit}
                style={({ pressed }) => [styles.publishButton, pressed && status === 'idle' && styles.publishButtonPressed, status !== 'idle' && styles.publishButtonDisabled]}
              >
                {status === 'success' ? (
                  <Ionicons name="checkmark-circle" size={18} color={Colors.textOnPrimary} />
                ) : status === 'submitting' ? (
                  <Ionicons name="hourglass-outline" size={17} color={Colors.textOnPrimary} />
                ) : null}
                <Text style={styles.publishText}>
                  {status === 'submitting'
                    ? (initial ? 'Saving...' : 'Publishing...')
                    : status === 'success'
                      ? (initial ? 'Changes saved' : 'Published')
                      : initial
                        ? 'Save changes'
                        : isHelp
                          ? 'Post help request'
                          : 'Publish problem'}
                </Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
    {isHelp ? (
      <Modal visible={categoryOpen} transparent animationType="fade" onRequestClose={() => setCategoryOpen(false)}>
        <View style={styles.categoryModalScrim}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close category selector" style={StyleSheet.absoluteFill} onPress={() => setCategoryOpen(false)} />
          <View style={styles.categoryModal}>
            <Text style={styles.categoryModalTitle}>Choose category</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Category options" style={styles.categoryOptions}>
              {PROBLEM_CATEGORIES.map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: category === option }}
                  aria-checked={category === option}
                  onKeyDown={(event) => {
                    if (isActivationKey(event.nativeEvent.key)) {
                      event.preventDefault();
                      setCategory(option);
                      setCategoryOpen(false);
                    }
                  }}
                  onPress={() => {
                    setCategory(option);
                    setCategoryOpen(false);
                  }}
                  style={[styles.categoryOption, category === option && styles.categoryOptionSelected]}
                >
                  <Text style={[styles.categoryOptionText, category === option && styles.categoryOptionTextSelected]}>{option}</Text>
                  {category === option ? <Ionicons name="checkmark" size={17} color={Colors.primary} /> : null}
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    ) : null}
    </>
  );
}

type SupportingLinksProps = {
  links: string[];
  draft: string;
  error: string;
  onDraftChange: (value: string) => void;
  onAdd: () => void;
  onRemove: (link: string) => void;
  showLabel?: boolean;
};

function SupportingLinks({ links, draft, error, onDraftChange, onAdd, onRemove, showLabel = true }: SupportingLinksProps) {
  return (
    <View style={styles.field}>
      {showLabel ? <Text style={styles.label}>Supporting links <Text style={styles.optional}>(optional)</Text></Text> : null}
      <View style={styles.linkEntry}>
        <TextInput
          accessibilityLabel="Supporting link"
          placeholder="Paste an HTTPS link"
          placeholderTextColor={Colors.textMuted}
          value={draft}
          onChangeText={onDraftChange}
          onSubmitEditing={onAdd}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[styles.input, styles.linkInput]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Add supporting link" onPress={onAdd} style={styles.addLinkButton}>
          <Ionicons name="add" size={19} color={Colors.textOnPrimary} />
          <Text style={styles.addLinkText}>Add link</Text>
        </Pressable>
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.linkError}>{error}</Text> : null}
      {links.map((link) => (
        <View key={link} style={styles.linkRow}>
          <Ionicons name="link-outline" size={15} color={Colors.textSecondary} />
          <Text numberOfLines={1} style={styles.linkText}>{link}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove supporting link" hitSlop={7} onPress={() => onRemove(link)} style={styles.removeLinkButton}>
            <Ionicons name="close" size={16} color={Colors.textSecondary} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', justifyContent: 'center', alignItems: 'center' },
  safeArea: { width: '100%', flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing.md },
  modalCard: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '90%',
    flexShrink: 1,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalCardDesktop: { maxWidth: 680 },
  header: {
    minHeight: 64,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerText: { flex: 1 },
  title: { color: Colors.textPrimary, fontSize: Typography.title2, fontWeight: Typography.bold },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.full },
  scroll: { flexShrink: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.lg, gap: Spacing.md },
  field: { gap: 7 },
  label: { color: Colors.textSecondary, fontSize: Typography.caption, fontWeight: Typography.semiBold },
  optional: { color: Colors.textMuted, fontWeight: Typography.regular },
  input: {
    minHeight: 46,
    paddingHorizontal: 0,
    paddingVertical: 11,
    backgroundColor: 'transparent',
    color: Colors.textPrimary,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    fontSize: Typography.body,
  },
  descriptionInput: { minHeight: 152, maxHeight: 240, paddingTop: 12, lineHeight: 22 },
  fieldsRow: { gap: Spacing.md },
  fieldsRowDesktop: { flexDirection: 'row', alignItems: 'flex-start' },
  rowField: { minWidth: 0 },
  rowFieldDesktop: { flex: 1 },
  dropdown: {
    minHeight: 46,
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownText: { color: Colors.textPrimary, fontSize: Typography.body },
  placeholder: { color: Colors.textMuted },
  dropdownOptions: { padding: 4, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md },
  dropdownOption: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 10, borderRadius: BorderRadius.sm },
  dropdownOptionSelected: { backgroundColor: `${Colors.primary}20` },
  dropdownOptionText: { color: Colors.textSecondary, fontSize: Typography.body },
  dropdownOptionTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  customCategoryInput: { marginTop: 2 },
  categoryModalScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  categoryModal: { width: '100%', maxWidth: 360, padding: Spacing.md, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.lg },
  categoryModalTitle: { marginBottom: Spacing.sm, color: Colors.textPrimary, fontSize: Typography.subhead, fontWeight: Typography.semiBold },
  categoryOptions: { gap: 4 },
  categoryOption: { minHeight: 44, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  categoryOptionSelected: { backgroundColor: `${Colors.primary}20` },
  categoryOptionText: { color: Colors.textSecondary, fontSize: Typography.body },
  categoryOptionTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  tagInput: {
    minHeight: 48,
    paddingVertical: 5,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  tagEntryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tagInputFlex: { flex: 1, minWidth: 0 },
  skillEntryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  skillInput: { flex: 1, minWidth: 0 },
  tagChip: { minHeight: 29, paddingLeft: 9, paddingRight: 6, backgroundColor: Colors.surfaceElevated, borderRadius: BorderRadius.full, flexDirection: 'row', alignItems: 'center', gap: 4 },
  tagText: { color: Colors.textSecondary, fontSize: Typography.caption },
  skillChip: { minHeight: 32, paddingLeft: 10, paddingRight: 3, backgroundColor: Colors.surfaceElevated, borderRadius: BorderRadius.full, flexDirection: 'row', alignItems: 'center', gap: 3 },
  skillText: { color: Colors.textSecondary, fontSize: Typography.caption },
  skillRemove: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.full },
  addChipButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.primaryBorder, borderRadius: BorderRadius.md, backgroundColor: Colors.primarySubtle },
  addChipButtonDisabled: { opacity: 0.45 },
  helperText: { color: Colors.textMuted, fontSize: Typography.caption, marginTop: Spacing.xs },
  tagTextInput: { flexGrow: 1, minWidth: 110, minHeight: 34, paddingHorizontal: 7, color: Colors.textPrimary, fontSize: Typography.body },
  typeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: Colors.surfaceSubtle, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.full },
  typeChipSelected: { borderColor: Colors.primary, backgroundColor: `${Colors.primary}20` },
  typeChipFocused: { borderColor: Colors.primary, borderWidth: 2 },
  typeText: { color: Colors.textSecondary, fontSize: Typography.caption, textTransform: 'capitalize' },
  typeTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  moreDetailsButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moreDetailsText: { color: Colors.textPrimary, fontSize: Typography.body, fontWeight: Typography.semiBold },
  moreDetailsAction: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkCount: { color: Colors.textMuted, fontSize: Typography.caption },
  details: { gap: Spacing.md, paddingTop: Spacing.xs },
  optionalTextArea: { minHeight: 78, maxHeight: 160, paddingTop: 11 },
  linkEntry: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkInput: { flex: 1, minWidth: 0 },
  addLinkButton: { minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: Colors.primary, borderRadius: BorderRadius.md },
  addLinkText: { color: Colors.textOnPrimary, fontSize: Typography.caption, fontWeight: Typography.semiBold },
  linkError: { color: Colors.error, fontSize: Typography.caption },
  linkRow: { minHeight: 38, paddingHorizontal: 0, backgroundColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkText: { flex: 1, minWidth: 0, color: Colors.textSecondary, fontSize: Typography.caption },
  removeLinkButton: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
  visibility: { gap: 2 },
  helpVisibilitySelector: { marginTop: 0, marginBottom: 0 },
  error: { padding: 10, color: Colors.error, backgroundColor: `${Colors.error}12`, borderRadius: BorderRadius.md, fontSize: Typography.caption },
  footer: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  publishButton: { minHeight: 48, paddingHorizontal: 18, backgroundColor: Colors.primary, borderRadius: BorderRadius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  publishButtonPressed: { opacity: 0.88 },
  publishButtonDisabled: { opacity: 0.72 },
  publishText: { color: Colors.textOnPrimary, fontSize: Typography.body, fontWeight: Typography.bold },
});
