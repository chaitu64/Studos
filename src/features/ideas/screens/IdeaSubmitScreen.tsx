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
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { VisibilitySelector, type ContentVisibility } from '@/components/ui/VisibilitySelector';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { useApp } from '@/context/AppContext';
import { V2ContentDraft } from '@/services/v2/content/v2ContentWriteRepository';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { SuggestedChips, SUGGESTED_SKILLS } from '@/components/ui/SuggestedChips';
import { PhotoAttachments, type PhotoAsset } from '@/components/ui/PhotoAttachments';
import { ProjectStage, StudentRole } from '@/types/index';
import { addUniqueStrings, adjustTeamSize, parseIdeaLinks, splitCommittedValues } from '@/utils/ideaSubmission';
import { appAlert } from '@/utils/appAlert';

const CATEGORIES = [
  'AI / GenAI',
  'HealthTech',
  'Climate / CleanTech',
  'EdTech',
  'Web3 / FinTech',
  'Robotics & IoT',
  'Developer Tools',
] as const;

type DropdownName = 'category' | 'stage' | null;

const STAGES: ProjectStage[] = ['Concept', 'Research', 'Prototype', 'MVP', 'Launched'];
const AVAILABLE_ROLES: StudentRole[] = [
  'Developer',
  'AI/ML Engineer',
  'UI/UX Designer',
  'Hardware Engineer',
  'Researcher',
  'Founder / Product',
  'Business / Growth',
];

export default function SubmitIdeaScreen() {
  const routeParams = useLocalSearchParams<{ source?: string }>();
  const v2Mode = routeParams.source === 'v2' || isV2Enabled('V2_IDEA_HUB') || isV2Enabled('V2_HOME_FEED');
  const v2Draft = useRef(new V2ContentDraft());
  const { submitIdea } = useApp();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [category, setCategory] = useState('');
  const [stage, setStage] = useState('');
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [customStages, setCustomStages] = useState<string[]>([]);
  const [dropdownDraft, setDropdownDraft] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState('');
  const [roleDraft, setRoleDraft] = useState('');
  const [links, setLinks] = useState<string[]>([]);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(v2Mode ? [] : ['Developer']);
  const [teamSizeNeeded, setTeamSizeNeeded] = useState(3);
  const [showPreview, setShowPreview] = useState(false);
  const [moreDetailsExpanded, setMoreDetailsExpanded] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DropdownName>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [visibility, setVisibility] = useState<ContentVisibility>('public');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [photoAssets, setPhotoAssets] = useState<PhotoAsset[]>([]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.id = 'idea-submit-textarea-scrollbars';
    style.textContent = '#idea-problem-description, #idea-proposed-solution, #idea-target-audience { overflow-y: auto !important; scrollbar-width: none; -ms-overflow-style: none; } #idea-problem-description::-webkit-scrollbar, #idea-proposed-solution::-webkit-scrollbar, #idea-target-audience::-webkit-scrollbar { display: none; width: 0; height: 0; }';
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const toggleRole = (role: string) => {
    setSelectedRoles((current) => {
      if (current.includes(role)) {
        return v2Mode || current.length > 1 ? current.filter((item) => item !== role) : current;
      }
      return [...current, role];
    });
  };

  const addRole = () => {
    const value = roleDraft.trim();
    if (!value) return;
    setSelectedRoles((current) => addUniqueStrings(current, [value]));
    setRoleDraft('');
  };

  const addSkill = () => {
    if (!skillDraft.trim()) return;
    setSkills((current) => addUniqueStrings(current, [skillDraft]));
    setSkillDraft('');
    setErrors((current) => ({ ...current, skills: '' }));
  };

  const addSuggestedSkill = (skill: string) => {
    setSkills((current) => addUniqueStrings(current, [skill]));
    setErrors((current) => ({ ...current, skills: '' }));
  };

  const updateSkillDraft = (value: string) => {
    const { committed, draft } = splitCommittedValues(value);
    if (committed.length) {
      setSkills((current) => addUniqueStrings(current, committed));
      setErrors((current) => ({ ...current, skills: '' }));
    }
    setSkillDraft(draft);
  };

  const addLink = () => {
    const parsed = parseIdeaLinks(linkDraft);
    if (!linkDraft.trim() || parsed.invalidLinks.length || !parsed.links.length) {
      setLinkError('Enter a complete HTTP or HTTPS link.');
      return;
    }
    setLinks((current) => addUniqueStrings(current, parsed.links));
    setLinkDraft('');
    setLinkError('');
    setErrors((current) => ({ ...current, links: '' }));
  };

  const validate = (parsedSkills: string[], invalidLinks: string[]) => {
    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = 'Idea title is required.';
    if (!tagline.trim()) nextErrors.tagline = 'Tagline is required.';
    if (!category) nextErrors.category = 'Choose a domain.';
    if (!stage) nextErrors.stage = 'Choose a stage.';
    if (!problemStatement.trim()) nextErrors.problem = 'The problem is required.';
    if (!proposedSolution.trim()) nextErrors.solution = 'Your solution is required.';
    if (!targetAudience.trim()) nextErrors.targetAudience = 'Target audience is required.';
    if (!parsedSkills.length) nextErrors.skills = 'Add at least one skill.';
    if (invalidLinks.length) nextErrors.links = 'Use complete HTTP or HTTPS links.';
    setErrors(nextErrors);
    setLinkError(nextErrors.links || '');
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    const parsedSkills = addUniqueStrings(skills, [skillDraft]);
    const parsed = parseIdeaLinks([...links, linkDraft].filter(Boolean).join('\n'));
    if (!validate(parsedSkills, parsed.invalidLinks) || !category || !stage) {
      appAlert('Required fields', 'Complete the highlighted fields before submitting.');
      return;
    }

    setSubmitError('');
    setIsSubmitting(true);
    try {
      if (v2Mode) {
        const roles = addUniqueStrings(selectedRoles, [roleDraft]);
        if (roles.length > 30 || roles.some((role) => role.trim().length < 1 || role.trim().length > 120)) throw new Error('Use up to 30 roles, with each role between 1 and 120 characters.');
        const id = await v2Draft.current.submit({
          kind: 'idea', title: title.trim(),
          description: tagline.trim() || proposedSolution.trim() || problemStatement.trim(),
          visibility: visibility === 'private' ? 'private' : 'public',
          details: { problem_statement: problemStatement.trim(), proposed_solution: proposedSolution.trim(),
            target_audience: targetAudience.trim(), stage: stage.toLowerCase(), collaboration_open: true, roles_needed: roles },
            tags: [category, stage], skills: parsedSkills, skillRelationship: 'required', links: parsed.links, mediaAssets: photoAssets,
        });
        router.replace({ pathname: '/v2-content/[id]', params: { id } } as never);
        return;
      }
      await submitIdea({
        title: title.trim(),
        tagline: tagline.trim(),
        problemStatement: problemStatement.trim(),
        proposedSolution: proposedSolution.trim(),
        targetAudience: targetAudience.trim(),
        category,
        stage,
        requiredSkills: parsedSkills,
        teamSizeNeeded,
        currentTeamSize: 1,
        rolesNeeded: selectedRoles,
        visibility: visibility === 'private' ? 'Private' : 'Public',
        roadmap: [
          { phase: 'Phase 1', title: 'Problem Discovery & Architecture Spec', completed: true },
          { phase: 'Phase 2', title: 'Prototype & Core MVP Development', completed: false },
          { phase: 'Phase 3', title: 'Collegiate Beta Testing', completed: false },
        ],
        tags: [category, stage],
        resources: parsed.links.map((url) => ({ label: 'Related link', url })),
        mediaAssets: photoAssets,
      });

      router.replace('/(tabs)' as never);
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'The idea could not be published. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeForm = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)' as never);
  };

  const dropdownOptions: readonly string[] = openDropdown === 'category'
    ? addUniqueStrings([...CATEGORIES], customCategories)
    : addUniqueStrings([...STAGES], customStages);
  const openOptions = (name: Exclude<DropdownName, null>) => {
    setDropdownDraft('');
    setOpenDropdown(name);
  };
  const addDropdownOption = () => {
    const value = dropdownDraft.trim();
    if (!value || !openDropdown) return;
    const existing = dropdownOptions.find((option) => option.toLocaleLowerCase() === value.toLocaleLowerCase());
    const selected = existing || value;
    if (!existing) {
      if (openDropdown === 'category') setCustomCategories((current) => addUniqueStrings(current, [value]));
      else setCustomStages((current) => addUniqueStrings(current, [value]));
    }
    if (openDropdown === 'category') {
      setCategory(selected);
      setErrors((current) => ({ ...current, category: '' }));
    } else {
      setStage(selected);
      setErrors((current) => ({ ...current, stage: '' }));
    }
    setDropdownDraft('');
    setOpenDropdown(null);
  };
  const selectDropdownOption = (option: string) => {
    if (openDropdown === 'category') {
      setCategory(option);
      setErrors((current) => ({ ...current, category: '' }));
    } else if (openDropdown === 'stage') {
      setStage(option);
      setErrors((current) => ({ ...current, stage: '' }));
    }
    setOpenDropdown(null);
  };

  const renderDropdown = (
    name: Exclude<DropdownName, null>,
    label: string,
    value: string,
    placeholder: string,
  ) => (
    <View style={[styles.dropdownField, isWide && styles.dropdownFieldWide]}>
      <Text style={styles.fieldLabel}>{label} <Text style={styles.required}>*</Text></Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: openDropdown === name }}
        onPress={() => openOptions(name)}
        style={[styles.dropdownButton, errors[name] ? styles.inputError : null]}
      >
        <Text style={[styles.dropdownValue, !value && styles.placeholder]}>{value || placeholder}</Text>
        <Ionicons name="chevron-down" size={17} color={Colors.textMuted} />
      </Pressable>
      {errors[name] ? <Text accessibilityRole="alert" style={styles.errorText}>{errors[name]}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.composer, isWide ? styles.composerDesktop : styles.composerMobile]}>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Preview idea" onPress={() => setShowPreview((current) => !current)} style={styles.headerAction}>
              <Ionicons name={showPreview ? 'create-outline' : 'eye-outline'} size={20} color={Colors.textSecondary} />
            </Pressable>
            <Text style={styles.headerTitle}>Submit an idea</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close idea form" onPress={closeForm} style={styles.headerAction}>
              <Ionicons name="close" size={23} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {showPreview ? (
              <Card variant="elevated" style={styles.previewCard}>
                <View style={styles.previewBadgeRow}>
                  <Badge label={category || 'Domain'} variant="primary" size="sm" />
                  <Badge label={stage || 'Stage'} variant="purple" size="sm" />
                </View>
                <Text style={styles.previewTitle}>{title || 'Your idea title'}</Text>
                <Text style={styles.previewTagline}>{tagline || 'Your one-line idea summary'}</Text>
                <View style={styles.previewSection}>
                  <Text style={styles.previewLabel}>THE PROBLEM</Text>
                  <Text style={styles.previewBody}>{problemStatement || 'What problem are you solving?'}</Text>
                </View>
                <View style={styles.previewSection}>
                  <Text style={styles.previewLabel}>YOUR SOLUTION</Text>
                  <Text style={styles.previewBody}>{proposedSolution || 'How will your idea solve it?'}</Text>
                </View>
                <View style={styles.previewSection}>
                  <Text style={styles.previewLabel}>SKILLS NEEDED</Text>
                  <View style={styles.previewChipsRow}>
                    {skills.map((skill) => <Badge key={skill} label={skill} variant="cyan" size="sm" />)}
                    {!skills.length ? <Text style={styles.previewBody}>Add skills to find collaborators.</Text> : null}
                  </View>
                </View>
                <Text style={styles.previewBody}>Team of {teamSizeNeeded}, including you · {visibility}</Text>
              </Card>
            ) : (
              <View style={styles.form}>
                <View style={styles.section}>
                  <Text style={styles.sectionEyebrow}>01 <Text style={styles.sectionDot}>/</Text> YOUR IDEA</Text>

                  <Input
                    label="Idea title *"
                    inputWrapperStyle={styles.minimalInputWrapper}
                    value={title}
                    onChangeText={(value) => { setTitle(value); setErrors((current) => ({ ...current, title: '' })); }}
                    placeholder="Give your idea a name..."
                    error={errors.title}
                    maxLength={180}
                    returnKeyType="next"
                  />
                  <Input
                    label="Tagline *"
                    inputWrapperStyle={styles.minimalInputWrapper}
                    value={tagline}
                    onChangeText={(value) => { setTagline(value); setErrors((current) => ({ ...current, tagline: '' })); }}
                    placeholder="Explain your idea in one line..."
                    error={errors.tagline}
                    maxLength={180}
                    returnKeyType="next"
                  />

                  <View style={[styles.dropdownRow, isWide && styles.dropdownRowWide]}>
                    {renderDropdown('category', 'Domain', category, 'Choose domain')}
                    {renderDropdown('stage', 'Stage', stage, 'Select stage')}
                  </View>

                  <Input
                    label="The problem *"
                    multiline
                    numberOfLines={3}
                    nativeID="idea-problem-description"
                    scrollEnabled
                    inputWrapperStyle={styles.minimalInputWrapper}
                    inputStyle={styles.textArea}
                    value={problemStatement}
                    onChangeText={(value) => { setProblemStatement(value); setErrors((current) => ({ ...current, problem: '' })); }}
                    placeholder="What problem are you solving?"
                    error={errors.problem}
                  />
                  <Input
                    label="Your solution *"
                    multiline
                    numberOfLines={3}
                    nativeID="idea-proposed-solution"
                    scrollEnabled
                    inputWrapperStyle={styles.minimalInputWrapper}
                    inputStyle={styles.textArea}
                    value={proposedSolution}
                    onChangeText={(value) => { setProposedSolution(value); setErrors((current) => ({ ...current, solution: '' })); }}
                    placeholder="How will your idea solve it?"
                    error={errors.solution}
                  />
                  <Input
                    label="Who is it for? *"
                    multiline
                    numberOfLines={3}
                    nativeID="idea-target-audience"
                    scrollEnabled
                    inputWrapperStyle={styles.minimalInputWrapper}
                    inputStyle={styles.textArea}
                    value={targetAudience}
                    onChangeText={(value) => { setTargetAudience(value); setErrors((current) => ({ ...current, targetAudience: '' })); }}
                    placeholder="Describe your target audience..."
                    error={errors.targetAudience}
                  />
                  <PhotoAttachments assets={photoAssets} onChange={setPhotoAssets} />
                </View>

                <View style={styles.teamSection}>
                  <Text style={styles.sectionEyebrow}>02 <Text style={styles.sectionDot}>/</Text> BUILD YOUR TEAM</Text>

                  <View style={styles.fieldSection}>
                    <Text style={styles.fieldLabel}>Skills needed <Text style={styles.required}>*</Text></Text>
                    <View style={[styles.chipInput, styles.minimalChipInput, errors.skills ? styles.inputError : null]}>
                      <View style={styles.chipWrap}>
                        {skills.map((skill) => (
                          <Pressable
                            key={skill}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove skill ${skill}`}
                            onPress={() => setSkills((current) => current.filter((item) => item !== skill))}
                            style={styles.skillChip}
                          >
                            <Text style={styles.skillChipText}>{skill}</Text>
                            <Ionicons name="close" size={14} color={Colors.accentCyan} />
                          </Pressable>
                        ))}
                      </View>
                      <View style={styles.entryRow}>
                        <TextInput
                          accessibilityLabel="Add a skill"
                          value={skillDraft}
                          onChangeText={updateSkillDraft}
                          onSubmitEditing={addSkill}
                          placeholder="Type a skill, then press +"
                          placeholderTextColor={Colors.textSubtle}
                          autoCapitalize="words"
                          returnKeyType="done"
                          style={styles.chipTextInput}
                        />
                        <Pressable accessibilityRole="button" accessibilityLabel="Add skill" accessibilityState={{ disabled: !skillDraft.trim() }} disabled={!skillDraft.trim()} onPress={addSkill} style={[styles.entryAddButton, !skillDraft.trim() && styles.entryAddButtonDisabled]}>
                          <Ionicons name="add" size={19} color={Colors.primary} />
                        </Pressable>
                      </View>
                    </View>
                    {errors.skills ? <Text accessibilityRole="alert" style={styles.errorText}>{errors.skills}</Text> : <Text style={styles.helperText}>Students with matching skills can find your idea.</Text>}
                    <SuggestedChips
                      label="Suggested skills"
                      itemType="skill"
                      options={SUGGESTED_SKILLS}
                      selected={skills}
                      onSelect={addSuggestedSkill}
                    />
                  </View>

                  <View style={styles.fieldSection}>
                    <Text style={styles.fieldLabel}>Looking for</Text>
                    {v2Mode ? <Text style={styles.helperText}>Choose the roles you hope to collaborate with. These appear on your public idea card.</Text> : null}
                    <View style={styles.rolesGrid}>
                      {AVAILABLE_ROLES.map((role) => {
                        const selected = selectedRoles.includes(role);
                        return (
                          <Pressable
                            key={role}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: selected }}
                            onPress={() => toggleRole(role)}
                            style={[styles.roleChip, selected && styles.roleChipSelected]}
                          >
                            {selected ? <Ionicons name="checkmark" size={14} color={Colors.accentGreen} /> : null}
                            <Text style={[styles.roleChipText, selected && styles.roleChipTextSelected]}>{role}</Text>
                          </Pressable>
                        );
                      })}
                      {selectedRoles.filter((role) => !AVAILABLE_ROLES.some((availableRole) => availableRole.toLowerCase() === role.toLowerCase())).map((role) => (
                        <Pressable
                          key={role}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: true }}
                          accessibilityLabel={`Remove role ${role}`}
                          onPress={() => toggleRole(role)}
                          style={[styles.roleChip, styles.roleChipSelected]}
                        >
                          <Ionicons name="checkmark" size={14} color={Colors.accentGreen} />
                          <Text style={[styles.roleChipText, styles.roleChipTextSelected]}>{role}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <View style={styles.entryRow}>
                      <TextInput
                        accessibilityLabel="Add a custom role"
                        value={roleDraft}
                        onChangeText={setRoleDraft}
                        onSubmitEditing={addRole}
                        placeholder="Add another role..."
                        placeholderTextColor={Colors.textSubtle}
                        autoCapitalize="words"
                        returnKeyType="done"
                        style={styles.chipTextInput}
                      />
                      <Pressable accessibilityRole="button" accessibilityLabel="Add custom role" accessibilityState={{ disabled: !roleDraft.trim() }} disabled={!roleDraft.trim()} onPress={addRole} style={[styles.addButton, !roleDraft.trim() && styles.entryAddButtonDisabled]}>
                        <Ionicons name="add" size={19} color={Colors.primary} />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.teamSizeRow}>
                    <View style={styles.teamSizeCopy}>
                      <Text style={styles.fieldLabel}>Team size</Text>
                      <Text style={styles.helperText}>Includes you</Text>
                    </View>
                    <View style={styles.stepper}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Decrease team size"
                        accessibilityState={{ disabled: teamSizeNeeded <= 2 }}
                        disabled={teamSizeNeeded <= 2}
                        onPress={() => setTeamSizeNeeded((size) => adjustTeamSize(size, -1))}
                        style={[styles.stepperButton, teamSizeNeeded <= 2 && styles.stepperButtonDisabled]}
                      >
                        <Ionicons name="remove" size={18} color={teamSizeNeeded <= 2 ? Colors.textDisabled : Colors.textPrimary} />
                      </Pressable>
                      <Text accessibilityLabel={`Team size ${teamSizeNeeded}`} style={styles.teamSizeValue}>{teamSizeNeeded}</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Increase team size"
                        accessibilityState={{ disabled: teamSizeNeeded >= 6 }}
                        disabled={teamSizeNeeded >= 6}
                        onPress={() => setTeamSizeNeeded((size) => adjustTeamSize(size, 1))}
                        style={[styles.stepperButton, teamSizeNeeded >= 6 && styles.stepperButtonDisabled]}
                      >
                        <Ionicons name="add" size={18} color={teamSizeNeeded >= 6 ? Colors.textDisabled : Colors.textPrimary} />
                      </Pressable>
                    </View>
                  </View>
                </View>

                <View style={styles.detailsSection}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: moreDetailsExpanded }}
                    onPress={() => setMoreDetailsExpanded((current) => !current)}
                    style={styles.moreDetailsToggle}
                  >
                    <Text style={styles.moreDetailsText}>More details</Text>
                    <Ionicons name={moreDetailsExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted} />
                  </Pressable>

                  {moreDetailsExpanded ? (
                    <View style={styles.linkSection}>
                      <Text style={styles.fieldLabel}>Related links <Text style={styles.optional}>(optional)</Text></Text>
                      <View style={styles.linkEntryRow}>
                        <TextInput
                          accessibilityLabel="Related link URL"
                          value={linkDraft}
                          onChangeText={(value) => { setLinkDraft(value); setLinkError(''); }}
                          onSubmitEditing={addLink}
                          placeholder="https://..."
                          placeholderTextColor={Colors.textSubtle}
                          autoCapitalize="none"
                          autoCorrect={false}
                          keyboardType="url"
                          returnKeyType="done"
                          style={styles.linkInput}
                        />
                        <Pressable accessibilityRole="button" accessibilityLabel="Add related link" onPress={addLink} style={styles.addButton}>
                          <Ionicons name="add" size={19} color={Colors.primary} />
                        </Pressable>
                      </View>
                      {linkError ? <Text accessibilityRole="alert" style={styles.errorText}>{linkError}</Text> : null}
                      {links.map((url) => (
                        <View key={url} style={styles.linkRow}>
                          <Ionicons name="link-outline" size={16} color={Colors.textMuted} />
                          <Text numberOfLines={1} style={styles.linkText}>{url}</Text>
                          <Pressable accessibilityRole="button" accessibilityLabel={`Remove link ${url}`} onPress={() => setLinks((current) => current.filter((item) => item !== url))} style={styles.removeLinkButton}>
                            <Ionicons name="close" size={17} color={Colors.textMuted} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>

                <View style={styles.visibilitySection}>
                  <Text style={[styles.fieldLabel, styles.visibilityLabel]}>Visibility</Text>
                  <VisibilitySelector
                    compactSegmented
                    minimal
                    value={visibility}
                    onChange={setVisibility}
                    style={styles.visibilityControl}
                  />
                </View>
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            {submitError ? <Text accessibilityRole="alert" style={styles.submitError}>{submitError}</Text> : null}
            <Button
              title="Submit idea"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              disabled={isSubmitting}
              onPress={() => void handleSubmit()}
              style={styles.submitButton}
            />
          </View>

          <Modal
            visible={openDropdown !== null}
            transparent
            animationType="fade"
            onRequestClose={() => setOpenDropdown(null)}
            statusBarTranslucent
          >
            <View style={styles.dropdownOverlay} accessibilityViewIsModal>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close options"
                onPress={() => setOpenDropdown(null)}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.dropdownPanel}>
                <View style={styles.dropdownModalHeader}>
                  <View style={styles.dropdownModalTitleGroup}>
                    <Text style={styles.dropdownModalTitle}>
                      {openDropdown === 'category' ? 'Choose a domain' : 'Choose a stage'}
                    </Text>
                    <Text style={styles.dropdownModalSubtitle}>Select one option</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close options"
                    onPress={() => setOpenDropdown(null)}
                    style={styles.headerAction}
                  >
                    <Ionicons name="close" size={21} color={Colors.textSecondary} />
                  </Pressable>
                </View>
                <View style={styles.customOptionRow}>
                  <TextInput
                    accessibilityLabel={openDropdown === 'category' ? 'Add a custom domain' : 'Add a custom stage'}
                    value={dropdownDraft}
                    onChangeText={setDropdownDraft}
                    onSubmitEditing={addDropdownOption}
                    placeholder={openDropdown === 'category' ? 'Add a domain...' : 'Add a stage...'}
                    placeholderTextColor={Colors.textSubtle}
                    autoCapitalize="words"
                    returnKeyType="done"
                    style={styles.customOptionInput}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={openDropdown === 'category' ? 'Add custom domain' : 'Add custom stage'}
                    accessibilityState={{ disabled: !dropdownDraft.trim() }}
                    disabled={!dropdownDraft.trim()}
                    onPress={addDropdownOption}
                    style={[styles.addButton, !dropdownDraft.trim() && styles.entryAddButtonDisabled]}
                  >
                    <Ionicons name="add" size={19} color={Colors.primary} />
                  </Pressable>
                </View>
                <ScrollView style={styles.dropdownModalList} keyboardShouldPersistTaps="handled">
                  {dropdownOptions.map((option) => {
                    const selected = openDropdown === 'category' ? category === option : stage === option;
                    return (
                      <Pressable
                        key={option}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => selectDropdownOption(option)}
                        style={[styles.dropdownOption, selected && styles.dropdownOptionSelected]}
                      >
                        <Text style={[styles.dropdownOptionText, selected && styles.dropdownOptionSelectedText]}>{option}</Text>
                        {selected ? <Ionicons name="checkmark" size={18} color={Colors.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          </Modal>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  composer: {
    width: '100%',
    backgroundColor: Colors.background,
    flexDirection: 'column',
    overflow: 'hidden',
  },
  composerMobile: {
    flex: 1,
  },
  composerDesktop: {
    height: '90%',
    maxHeight: '90%',
    maxWidth: 720,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
  },
  header: {
    minHeight: 58,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerAction: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.full,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: Colors.textPrimary,
    fontSize: Typography.headline,
    fontWeight: Typography.semiBold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  form: {
    gap: Spacing.xl,
  },
  section: {
    gap: 0,
  },
  sectionEyebrow: {
    color: Colors.textPrimary,
    fontSize: Typography.subhead,
    fontWeight: Typography.bold,
    letterSpacing: 0.6,
    marginBottom: Spacing.lg,
  },
  sectionDot: {
    color: Colors.primary,
  },
  fieldLabel: {
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
    fontWeight: Typography.semiBold,
    marginBottom: Spacing.sm,
  },
  required: {
    color: Colors.primary,
  },
  optional: {
    color: Colors.textMuted,
    fontWeight: Typography.regular,
  },
  dropdownRow: {
    gap: Spacing.md,
  },
  dropdownRowWide: {
    flexDirection: 'row',
  },
  dropdownField: {
    flex: 1,
    marginBottom: Spacing.lg,
  },
  dropdownFieldWide: {
    minWidth: 0,
  },
  dropdownButton: {
    minHeight: 48,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownValue: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: Typography.body,
  },
  placeholder: {
    color: Colors.textSubtle,
  },
  dropdownOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    backgroundColor: Colors.overlay,
  },
  dropdownPanel: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '75%',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  dropdownModalHeader: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  dropdownModalTitleGroup: {
    flex: 1,
  },
  dropdownModalTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.headline,
    fontWeight: Typography.semiBold,
  },
  dropdownModalSubtitle: {
    marginTop: 2,
    color: Colors.textMuted,
    fontSize: Typography.caption,
  },
  customOptionRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  customOptionInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    color: Colors.textPrimary,
    fontSize: Typography.body,
  },
  dropdownModalList: {
    flexShrink: 1,
  },
  dropdownOption: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  dropdownOptionSelected: {
    backgroundColor: Colors.primarySubtle,
  },
  dropdownOptionText: {
    color: Colors.textSecondary,
    fontSize: Typography.subhead,
  },
  dropdownOptionSelectedText: {
    color: Colors.textPrimary,
  },
  inputError: { borderColor: Colors.error, borderBottomColor: Colors.error },
  errorText: {
    color: Colors.error,
    fontSize: Typography.caption,
    marginTop: Spacing.xs,
  },
  textArea: {
    height: 128,
    minHeight: 128,
    textAlignVertical: 'top',
    overflow: 'scroll',
  },
  minimalInputWrapper: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 0,
  },
  teamSection: {
    paddingTop: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  fieldSection: {
    marginBottom: Spacing.lg,
  },
  chipInput: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceElevated,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  minimalChipInput: {
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
  },
  chipWrap: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  entryRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  skillChip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accentCyanSubtle,
  },
  skillChipText: {
    color: Colors.accentCyan,
    fontSize: Typography.caption,
    fontWeight: Typography.medium,
  },
  chipTextInput: {
    flex: 1,
    minWidth: 100,
    minHeight: 40,
    color: Colors.textPrimary,
    fontSize: Typography.body,
    paddingHorizontal: Spacing.xs,
  },
  addButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primarySubtle,
  },
  entryAddButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryAddButtonDisabled: {
    opacity: 0.45,
  },
  helperText: {
    color: Colors.textMuted,
    fontSize: Typography.caption,
    marginTop: Spacing.xs,
  },
  rolesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  roleChip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
  },
  roleChipSelected: {
    borderColor: Colors.accentGreen,
    backgroundColor: Colors.accentGreenSubtle,
  },
  roleChipText: {
    color: Colors.textMuted,
    fontSize: Typography.caption,
  },
  roleChipTextSelected: {
    color: Colors.accentGreen,
    fontWeight: Typography.semiBold,
  },
  teamSizeRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  teamSizeCopy: {
    flex: 1,
  },
  stepper: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stepperButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceElevated,
  },
  stepperButtonDisabled: {
    opacity: 0.45,
  },
  teamSizeValue: {
    minWidth: 28,
    textAlign: 'center',
    color: Colors.textPrimary,
    fontSize: Typography.headline,
    fontWeight: Typography.bold,
    fontVariant: ['tabular-nums'],
  },
  detailsSection: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  moreDetailsToggle: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  moreDetailsText: {
    color: Colors.textPrimary,
    fontSize: Typography.subhead,
    fontWeight: Typography.semiBold,
  },
  linkSection: {
    paddingBottom: Spacing.md,
  },
  linkEntryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  linkInput: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 0,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    backgroundColor: 'transparent',
    color: Colors.textPrimary,
    fontSize: Typography.body,
  },
  linkRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
    paddingLeft: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  linkText: {
    flex: 1,
    minWidth: 0,
    color: Colors.textSecondary,
    fontSize: Typography.caption,
  },
  removeLinkButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visibilitySection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  visibilityLabel: {
    flexShrink: 0,
    marginBottom: 0,
  },
  visibilityControl: {
    flex: 1,
    alignItems: 'flex-end',
    marginTop: 0,
    marginBottom: 0,
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  submitButton: {
    width: '100%',
  },
  submitError: {
    color: Colors.error,
    fontSize: Typography.footnote,
    marginBottom: Spacing.sm,
  },
  previewCard: {
    padding: Spacing.xl,
  },
  previewBadgeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  previewTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.title2,
    fontWeight: Typography.bold,
    marginBottom: Spacing.xs,
  },
  previewTagline: {
    color: Colors.textSecondary,
    fontSize: Typography.body,
    marginBottom: Spacing.lg,
  },
  previewSection: {
    marginBottom: Spacing.md,
  },
  previewLabel: {
    color: Colors.primary,
    fontSize: Typography.caption,
    fontWeight: Typography.bold,
    marginBottom: Spacing.xs,
  },
  previewBody: {
    color: Colors.textMuted,
    fontSize: Typography.footnote,
    lineHeight: 19,
  },
  previewChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
});
