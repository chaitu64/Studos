import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius } from '../../constants/theme';
import { Input as BaseInput, type InputProps } from '../ui/Input';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { ServiceCategoryPicker } from '../ui/ServiceCategoryPicker';
import { parseServicePrice } from '../../utils/serviceListing';
import { SuggestedChips, SUGGESTED_SKILLS } from '../ui/SuggestedChips';
import { PhotoAttachments, type PhotoAsset } from '../ui/PhotoAttachments';
import { CommunityPostType, CommunityPost, StudentRole, ProjectStage } from '../../types/index';
import { VisibilitySelector, type ContentVisibility } from '../ui/VisibilitySelector';
import { appendUniqueChips, isValidHttpsUrl, normalizePostTag, splitChipInput } from './postComposerUtils';
import { appAlert } from '@/utils/appAlert';

interface PostComposerModalProps {
  visible: boolean;
  v2RolesUnavailable?: boolean;
  initialType?: CommunityPostType;
  allowedTypes?: CommunityPostType[];
  onClose: () => void;
  onSubmit: (post: Omit<CommunityPost, 'id' | 'createdAt' | 'createdAtTimestamp' | 'likesCount' | 'commentsCount' | 'author'>) => Promise<any>;
}

const POST_TYPES: { id: CommunityPostType; label: string; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { id: 'idea', label: 'Idea', icon: 'bulb-outline', color: Colors.accentAmber },
  { id: 'service', label: 'Service', icon: 'construct-outline', color: Colors.accentCyan },
  { id: 'story', label: 'Story', icon: 'book-outline', color: Colors.accentPurple },
  { id: 'event_collab', label: 'Event Collab', icon: 'trophy-outline', color: Colors.primary },
  { id: 'project', label: 'Build', icon: 'rocket-outline', color: Colors.accentGreen },
  { id: 'question', label: 'Question', icon: 'help-circle-outline', color: Colors.info },
  { id: 'achievement', label: 'Achievement', icon: 'ribbon-outline', color: Colors.accentAmber },
];

const COMPOSER_COPY: Record<CommunityPostType, {
  heading: string;
  titleLabel: string;
  titlePlaceholder: string;
  contentLabel: string;
  contentPlaceholder: string;
  submitLabel: string;
  linkLabel: string;
  addLinkLabel: string;
  linkInputLabel: string;
}> = {
  idea: {
    heading: 'Share an idea', titleLabel: 'Idea title', titlePlaceholder: 'Give your idea a name',
    contentLabel: 'Idea overview', contentPlaceholder: 'Describe the idea and what it could change...',
    submitLabel: 'Publish idea', linkLabel: 'Related links', addLinkLabel: 'Add link', linkInputLabel: 'Link URL',
  },
  service: {
    heading: 'Offer a service', titleLabel: 'Service name', titlePlaceholder: 'What service do you offer?',
    contentLabel: 'Service description', contentPlaceholder: 'Describe your service...',
    submitLabel: 'Publish Service', linkLabel: 'Portfolio links', addLinkLabel: 'Add portfolio link', linkInputLabel: 'Portfolio URL',
  },
  story: {
    heading: 'Create post', titleLabel: 'Headline (optional)', titlePlaceholder: 'Add a headline',
    contentLabel: 'Your post', contentPlaceholder: 'Write your post...',
    submitLabel: 'Publish Post', linkLabel: 'Certificates', addLinkLabel: 'Add certificate', linkInputLabel: 'Certificate URL',
  },
  event_collab: {
    heading: 'Post an event collaboration', titleLabel: 'Collaboration title', titlePlaceholder: 'Name your event or collaboration',
    contentLabel: 'Event details', contentPlaceholder: 'Share the details and who you are looking for...',
    submitLabel: 'Publish Event', linkLabel: 'Event links', addLinkLabel: 'Add event link', linkInputLabel: 'Event URL',
  },
  project: {
    heading: 'Share a build', titleLabel: 'Build name', titlePlaceholder: 'Give your build a name',
    contentLabel: 'Build description', contentPlaceholder: 'What did you build?',
    submitLabel: 'Share Build', linkLabel: 'Build links', addLinkLabel: 'Add build link', linkInputLabel: 'Build URL',
  },
  question: {
    heading: 'Ask a question', titleLabel: 'Question', titlePlaceholder: 'What would you like to know?',
    contentLabel: 'Details', contentPlaceholder: 'Add context so the community can help...',
    submitLabel: 'Post Question', linkLabel: 'Reference links', addLinkLabel: 'Add reference', linkInputLabel: 'Reference URL',
  },
  study_material: {
    heading: 'Share study material', titleLabel: 'Resource title', titlePlaceholder: 'Name this resource',
    contentLabel: 'Resource details', contentPlaceholder: 'Tell students what they will find...',
    submitLabel: 'Share Resource', linkLabel: 'Resource links', addLinkLabel: 'Add resource link', linkInputLabel: 'Resource URL',
  },
  poll: {
    heading: 'Create a poll', titleLabel: 'Poll question', titlePlaceholder: 'What do you want to ask?',
    contentLabel: 'Poll context', contentPlaceholder: 'Add context for the poll...',
    submitLabel: 'Publish Poll', linkLabel: 'Survey links', addLinkLabel: 'Add survey link', linkInputLabel: 'Survey URL',
  },
  achievement: {
    heading: 'Share an achievement', titleLabel: 'Achievement', titlePlaceholder: 'What did you accomplish?',
    contentLabel: 'Your story', contentPlaceholder: 'Share how you got there...',
    submitLabel: 'Share Achievement', linkLabel: 'Achievement links', addLinkLabel: 'Add link', linkInputLabel: 'Link URL',
  },
};

const AVAILABLE_ROLES: StudentRole[] = [
  'Developer',
  'AI/ML Engineer',
  'UI/UX Designer',
  'Hardware Engineer',
  'Researcher',
  'Founder / Product',
  'Business / Growth',
];

const Input: React.FC<InputProps> = ({ inputWrapperStyle, ...props }) => (
  <BaseInput {...props} inputWrapperStyle={[styles.minimalInputWrapper, inputWrapperStyle]} />
);

export const PostComposerModal: React.FC<PostComposerModalProps> = ({
  visible,
  v2RolesUnavailable = false,
  initialType = 'idea',
  allowedTypes,
  onClose,
  onSubmit,
}) => {
  const [postType, setPostType] = useState<CommunityPostType>(initialType);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState('');
  const [collaborationNeedsInput, setCollaborationNeedsInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [linksInput, setLinksInput] = useState('');
  const [certificateLinks, setCertificateLinks] = useState<string[]>([]);
  const [certificateDraft, setCertificateDraft] = useState('');
  const [certificateInputOpen, setCertificateInputOpen] = useState(false);
  const [certificateError, setCertificateError] = useState('');
  const [moreDetailsExpanded, setMoreDetailsExpanded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [visibility, setVisibility] = useState<ContentVisibility>('public');
  const [photoAssets, setPhotoAssets] = useState<PhotoAsset[]>([]);

  // Idea fields
  const [problemStatement, setProblemStatement] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [stage] = useState<ProjectStage>('Concept');
  const [selectedRoles, setSelectedRoles] = useState<StudentRole[]>(v2RolesUnavailable ? [] : ['Developer']);

  // Service fields
  const [servicePricing, setServicePricing] = useState('');
  const [serviceAvailability, setServiceAvailability] = useState('');
  const [serviceCategory, setServiceCategory] = useState<string>();

  // Event Collab fields
  const [eventName, setEventName] = useState('');
  const [eventRoleNeeded, setEventRoleNeeded] = useState('');
  const [eventDate, setEventDate] = useState('');

  // Project fields
  const [demoUrl, setDemoUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const composerCopy = COMPOSER_COPY[postType];
  const primarySkills = ['idea', 'service', 'project'].includes(postType);
  const skillsLabel = postType === 'idea' ? 'Skills needed' : postType === 'service' ? 'Skills offered' : postType === 'project' ? 'Technologies' : 'Skills';
  const addSuggestedSkill = (skill: string) => setSkills((current) => appendUniqueChips(current, [skill]));

  const renderSkillsField = () => (
    <View style={styles.fieldSection}>
      <Text style={styles.sectionLabel}>{skillsLabel}</Text>
      <View style={styles.chips}>
        {skills.map((skill) => (
          <View key={skill.toLocaleLowerCase()} style={styles.chip}>
            <Text style={styles.chipText}>{skill}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Remove skill ${skill}`}
              onPress={() => setSkills((current) => current.filter((value) => value !== skill))}
              style={styles.chipRemove}
            >
              <Ionicons name="close" size={15} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>
        ))}
      </View>
      <Input
        label={`Add ${skillsLabel.toLowerCase()}`}
        value={skillDraft}
        onChangeText={(value) => updateChipDraft(value, setSkillDraft, setSkills)}
        placeholder={`Type ${skillsLabel.toLowerCase()} and press Enter`}
        returnKeyType="done"
        onSubmitEditing={commitSkill}
        containerStyle={styles.chipInput}
      />
      <SuggestedChips
        label="Suggested skills"
        itemType="skill"
        options={SUGGESTED_SKILLS}
        selected={skills}
        onSelect={addSuggestedSkill}
      />
    </View>
  );

  const resetForm = () => {
    setTitle('');
    setContent('');
    setSkills([]);
    setSkillDraft('');
    setTags([]);
    setTagDraft('');
    setLinksInput('');
    setCertificateLinks([]);
    setCertificateDraft('');
    setCertificateInputOpen(false);
    setCertificateError('');
    setMoreDetailsExpanded(false);
    setProblemStatement('');
    setProposedSolution('');
    setServicePricing('');
    setServiceAvailability('');
    setServiceCategory(undefined);
    setEventName('');
    setEventRoleNeeded('');
    setEventDate('');
    setDemoUrl('');
    setGithubUrl('');
    setCollaborationNeedsInput('');
    setSelectedRoles(['Developer']);
    setVisibility('public');
    setPhotoAssets([]);
  };

  const updateChipDraft = (value: string, setDraft: (next: string) => void, setValues: React.Dispatch<React.SetStateAction<string[]>>, normalize?: (value: string) => string) => {
    const parsed = splitChipInput(value);
    if (parsed.committed.length) {
      setValues((current) => appendUniqueChips(current, parsed.committed, normalize));
    }
    setDraft(parsed.draft);
  };

  const commitTag = () => {
    setTags((current) => appendUniqueChips(current, [tagDraft], normalizePostTag));
    setTagDraft('');
  };

  const commitSkill = () => {
    setSkills((current) => appendUniqueChips(current, [skillDraft]));
    setSkillDraft('');
  };

  const addCertificate = () => {
    const value = certificateDraft.trim();
    if (!value) {
      setCertificateInputOpen(false);
      setCertificateError('');
      return;
    }
    if (!isValidHttpsUrl(value)) {
      setCertificateError('Enter a valid HTTPS link.');
      return;
    }
    setCertificateLinks((current) => appendUniqueChips(current, [value]));
    setCertificateDraft('');
    setCertificateInputOpen(false);
    setCertificateError('');
  };

  const toggleRole = (r: StudentRole) => {
    if (selectedRoles.includes(r)) {
      if (v2RolesUnavailable || selectedRoles.length > 1) {
        setSelectedRoles(selectedRoles.filter((item) => item !== r));
      }
    } else {
      setSelectedRoles([...selectedRoles, r]);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!title.trim() && postType !== 'story') {
      appAlert('Missing Field', `Please enter ${composerCopy.titleLabel.toLowerCase()}.`);
      return;
    }
    if (!content.trim()) {
      appAlert('Missing Field', `Please add ${composerCopy.contentLabel.toLowerCase()}.`);
      return;
    }
    if (postType === 'service') {
      if (!serviceCategory) {
        appAlert('Missing Field', 'Choose a service category.');
        return;
      }
      try {
        parseServicePrice(servicePricing);
      } catch (cause) {
        appAlert('Check pricing', cause instanceof Error ? cause.message : 'Enter a starting price.');
        return;
      }
    }
    if (postType === 'project') {
      for (const value of [demoUrl, githubUrl]) {
        if (!value.trim()) continue;
        try { const parsed = new URL(value.trim()); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(); }
        catch { appAlert('Check build links', 'Use complete http or https links.'); return; }
      }
    }

    const pendingCertificate = certificateDraft.trim();
    if (pendingCertificate && !isValidHttpsUrl(pendingCertificate)) {
      setCertificateInputOpen(true);
      setCertificateError('Enter a valid HTTPS link.');
      return;
    }

    setIsSubmitting(true);
    try {
      const submittedSkills = appendUniqueChips(skills, [skillDraft]);
      const submittedTags = appendUniqueChips(tags, [tagDraft], normalizePostTag);
      const links = appendUniqueChips(
        linksInput.split(/[\s,]+/).map((value) => value.trim()).filter(Boolean),
        [...certificateLinks, pendingCertificate],
      );
      for (const link of links) {
        try { const parsed = new URL(link); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(); }
        catch { appAlert('Check your links', 'Use complete http or https links.'); return; }
      }

      await onSubmit({
        type: postType,
        title: title.trim() || content.trim().slice(0, 80),
        content: content.trim(),
        category: postType === 'service' ? serviceCategory : undefined,
        skills: postType !== 'project' && submittedSkills.length > 0 ? submittedSkills : undefined,
        tags: submittedTags.length > 0 ? submittedTags : undefined,
        links: links.length ? links : undefined,
        visibility,
        // Idea fields
        problemStatement: postType === 'idea' ? problemStatement.trim() || undefined : undefined,
        proposedSolution: postType === 'idea' ? proposedSolution.trim() || undefined : undefined,
        stage: postType === 'idea' ? stage : undefined,
        // Service fields
        servicePricing: postType === 'service' ? servicePricing.trim() || undefined : undefined,
        serviceAvailability: postType === 'service' ? serviceAvailability.trim() || undefined : undefined,
        // Event fields
        eventName: postType === 'event_collab' ? eventName.trim() || undefined : undefined,
        eventRoleNeeded: postType === 'event_collab' ? eventRoleNeeded.trim() || undefined : undefined,
        eventDate: postType === 'event_collab' ? eventDate.trim() || undefined : undefined,
        // Project fields
        demoUrl: postType === 'project' ? demoUrl.trim() || undefined : undefined,
        githubUrl: postType === 'project' ? githubUrl.trim() || undefined : undefined,
        technologies: postType === 'project' && submittedSkills.length > 0 ? submittedSkills : undefined,
        rolesNeeded: postType === 'project' ? collaborationNeedsInput.split(',').map((value) => value.trim()).filter(Boolean) as StudentRole[] : postType === 'idea' ? selectedRoles : undefined,
        document: undefined,
        mediaAssets: photoAssets,
      });

      resetForm();
      onClose();
    } catch (cause) {
      appAlert('Unable to publish', cause instanceof Error ? cause.message : 'Please check your inputs and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <View style={styles.modalContent}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>{composerCopy.heading}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Close ${composerCopy.heading.toLowerCase()}`}
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {(allowedTypes?.length ?? POST_TYPES.length) > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.typeSelectorRow}
            >
              {POST_TYPES.filter((type) => !allowedTypes || allowedTypes.includes(type.id)).map((type) => {
                const selected = postType === type.id;
                return (
                  <TouchableOpacity
                    key={type.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[
                      styles.typeChip,
                      selected && { borderColor: type.color, backgroundColor: type.color + '1A' },
                    ]}
                    onPress={() => setPostType(type.id)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name={type.icon} size={15} color={selected ? type.color : Colors.textMuted} />
                    <Text style={[styles.typeChipText, selected && { color: type.color, fontWeight: '700' }]}>
                      {type.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          <ScrollView
            style={styles.formScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.formContainer}
          >
            <Input
              label={composerCopy.titleLabel}
              value={title}
              onChangeText={setTitle}
              placeholder={composerCopy.titlePlaceholder}
              returnKeyType="next"
            />
            <Input
              label={composerCopy.contentLabel}
              value={content}
              onChangeText={setContent}
              placeholder={composerCopy.contentPlaceholder}
              multiline
              numberOfLines={6}
              style={styles.storyInput}
            />
            <PhotoAttachments assets={photoAssets} onChange={setPhotoAssets} />

            {postType === 'project' ? (
              <View style={styles.typeFields}>
                <Text style={styles.sectionLabel}>Build details</Text>
                <Input label="Live demo link" value={demoUrl} onChangeText={setDemoUrl} placeholder="https://" autoCapitalize="none" keyboardType="url" />
                <Input label="GitHub link" value={githubUrl} onChangeText={setGithubUrl} placeholder="https://github.com/..." autoCapitalize="none" keyboardType="url" />
                <Input label="Looking for collaborators" value={collaborationNeedsInput} onChangeText={setCollaborationNeedsInput} placeholder="Backend developer, UI designer" />
                {renderSkillsField()}
              </View>
            ) : null}

            {postType === 'service' ? (
              <View style={styles.typeFields}>
                <Text style={styles.sectionLabel}>Service details</Text>
                <Text style={styles.sectionLabel}>Category</Text>
                <ServiceCategoryPicker value={serviceCategory} onChange={setServiceCategory} />
                <Input label="Starting price (₹, enter 0 for free)" value={servicePricing} onChangeText={setServicePricing} keyboardType="decimal-pad" placeholder="0" />
                <Input label="Availability" value={serviceAvailability} onChangeText={setServiceAvailability} placeholder="e.g. 10 hrs/week" />
                {renderSkillsField()}
              </View>
            ) : null}

            {postType === 'idea' ? (
              <View style={styles.typeFields}>
                <Text style={styles.sectionLabel}>Idea details</Text>
                <Input label="Problem statement" value={problemStatement} onChangeText={setProblemStatement} placeholder="What problem does this address?" multiline numberOfLines={2} />
                <Input label="Proposed solution" value={proposedSolution} onChangeText={setProposedSolution} placeholder="How could it be solved?" multiline numberOfLines={2} />
                <View style={styles.fieldSection}>
                  <Text style={styles.sectionLabel}>Roles needed</Text>
                  {v2RolesUnavailable ? <Text style={styles.sectionLabel}>Structured role requirements are unavailable for new V2 ideas. Leave roles unselected to publish.</Text> : null}
                  <View style={styles.rolesGrid}>
                    {AVAILABLE_ROLES.map((role) => (
                      <Chip key={role} label={role} selected={selectedRoles.includes(role)} onPress={() => toggleRole(role)} />
                    ))}
                  </View>
                </View>
                {renderSkillsField()}
              </View>
            ) : null}

            {postType === 'event_collab' ? (
              <View style={styles.typeFields}>
                <Text style={styles.sectionLabel}>Event collaboration details</Text>
                <Input label="Event name / host club" value={eventName} onChangeText={setEventName} placeholder="Event or club name" />
                <Input label="Roles / help needed" value={eventRoleNeeded} onChangeText={setEventRoleNeeded} placeholder="Volunteers, mentors, designers" />
                <Input label="Target date / deadline" value={eventDate} onChangeText={setEventDate} placeholder="Optional" />
              </View>
            ) : null}

            <View style={styles.tagsSection}>
              <Text style={styles.sectionLabel}>Tags</Text>
              <View style={styles.chips}>
                {tags.map((tag) => (
                  <View key={tag.toLocaleLowerCase()} style={styles.chip}>
                    <Text style={styles.chipText}>{tag}</Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Remove tag ${tag}`}
                      onPress={() => setTags((current) => current.filter((value) => value !== tag))}
                      style={styles.chipRemove}
                    >
                      <Ionicons name="close" size={15} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
              <Input
                label="Add a tag"
                value={tagDraft}
                onChangeText={(value) => updateChipDraft(value, setTagDraft, setTags, normalizePostTag)}
                placeholder="Type a tag and press Enter"
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={commitTag}
                containerStyle={styles.chipInput}
              />
            </View>

            <View style={styles.certificateSection}>
              <View style={styles.sectionHeadingRow}>
                <Text style={styles.sectionLabel}>{composerCopy.linkLabel}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={composerCopy.addLinkLabel}
                  onPress={() => { setCertificateInputOpen(true); setCertificateError(''); }}
                  style={styles.addCertificateButton}
                >
                  <Ionicons name="add" size={17} color={Colors.primary} />
                  <Text style={styles.addCertificateText}>{composerCopy.addLinkLabel}</Text>
                </TouchableOpacity>
              </View>
              {certificateLinks.map((link) => (
                <View key={link} style={styles.certificateRow}>
                  <Ionicons name="link-outline" size={16} color={Colors.textMuted} />
                  <Text style={styles.certificateLink} numberOfLines={1}>{link}</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${composerCopy.linkLabel.toLowerCase()}`}
                    onPress={() => setCertificateLinks((current) => current.filter((value) => value !== link))}
                    style={styles.certificateRemove}
                  >
                    <Ionicons name="close" size={17} color={Colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
              {certificateInputOpen ? (
                <View style={styles.certificateInputRow}>
                  <Input
                    label={composerCopy.linkInputLabel}
                    value={certificateDraft}
                    onChangeText={(value) => { setCertificateDraft(value); setCertificateError(''); }}
                    placeholder="Paste an HTTPS link"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    returnKeyType="done"
                    onSubmitEditing={addCertificate}
                    error={certificateError}
                    containerStyle={styles.certificateInput}
                  />
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Attach certificate"
                    onPress={addCertificate}
                    style={styles.attachCertificateButton}
                  >
                    <Ionicons name="checkmark" size={20} color={Colors.textOnPrimary} />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            <VisibilitySelector compactSegmented minimal value={visibility} onChange={setVisibility} style={styles.visibilityRow} />

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ expanded: moreDetailsExpanded }}
              onPress={() => setMoreDetailsExpanded((expanded) => !expanded)}
              style={styles.moreDetailsToggle}
            >
              <Text style={styles.moreDetailsText}>More details</Text>
              <Ionicons name={moreDetailsExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted} />
            </TouchableOpacity>

            {moreDetailsExpanded ? (
              <View style={styles.moreDetailsContent}>
                {!primarySkills ? renderSkillsField() : null}

                <Input
                  label="Additional links"
                  value={linksInput}
                  onChangeText={setLinksInput}
                  placeholder="Paste links separated by spaces or commas"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Button
              title={composerCopy.submitLabel}
              variant="primary"
              size="md"
              onPress={handleSubmit}
              disabled={isSubmitting}
              loading={isSubmitting}
              style={styles.submitBtn}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '90%',
    flexShrink: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  header: {
    minHeight: 60,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  headerTitle: {
    fontSize: Typography.title3,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeSelectorRow: {
    paddingHorizontal: Spacing.xl,
    paddingTop: 12,
    gap: 8,
  },
  typeChip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.full,
    gap: 6,
  },
  typeChipText: {
    fontSize: Typography.caption,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  formScroll: {
    flexShrink: 1,
  },
  formContainer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  storyInput: {
    minHeight: 160,
    textAlignVertical: 'top',
  },
  minimalInputWrapper: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 0,
  },
  typeFields: {
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  sectionLabel: {
    fontSize: Typography.footnote,
    fontWeight: Typography.semiBold,
    color: Colors.textSecondary,
  },
  tagsSection: {
    marginBottom: Spacing.lg,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
  },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 2,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  chipText: {
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
  },
  chipRemove: {
    width: 40,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 3,
  },
  chipInput: {
    marginBottom: 0,
  },
  certificateSection: {
    marginBottom: Spacing.sm,
  },
  sectionHeadingRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addCertificateButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  addCertificateText: {
    color: Colors.primary,
    fontSize: Typography.footnote,
    fontWeight: Typography.semiBold,
  },
  certificateRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  certificateLink: {
    flex: 1,
    minWidth: 0,
    color: Colors.textSecondary,
    fontSize: Typography.caption,
  },
  certificateRemove: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certificateInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  certificateInput: {
    flex: 1,
    marginBottom: 0,
  },
  attachCertificateButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
  },
  visibilityRow: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  moreDetailsToggle: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  moreDetailsText: {
    color: Colors.textSecondary,
    fontSize: Typography.subhead,
    fontWeight: Typography.semiBold,
  },
  moreDetailsContent: {
    paddingTop: Spacing.sm,
  },
  fieldSection: {
    marginBottom: Spacing.lg,
  },
  rolesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  submitBtn: {
    width: '100%',
  },
});
