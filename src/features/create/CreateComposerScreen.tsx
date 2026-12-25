import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, BorderRadius, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { PhotoAttachments, type PhotoAsset } from '@/components/ui/PhotoAttachments';
import { ServiceCategoryPicker } from '@/components/ui/ServiceCategoryPicker';
import { FormSkeleton } from '@/components/ui/Skeleton';
import { VisibilitySelector } from '@/components/ui/VisibilitySelector';
import { V2ContentDraft, type V2CreateInput } from '@/services/v2/content/v2ContentWriteRepository';
import { validateContentPhotos } from '@/services/v2/content/contentMediaService';
import { studentServicesService } from '@/services/studentServicesService';
import { getPollOptionsError, isValidPollSurveyUrl, normalizePollOptions, toPollCloseAt } from '@/components/poll/pollComposerUtils';
import { notifyCreatedContent } from './createEvents';
import { normalizeHashtagList } from '@/utils/hashtag';

type CreateType = 'story' | 'achievement' | 'idea' | 'problem' | 'project' | 'help_request' | 'service' | 'poll';
type TypeConfig = { id: CreateType; label: string; icon: keyof typeof Ionicons.glyphMap };
const TYPES: TypeConfig[] = [
  { id: 'story', label: 'Story', icon: 'book-outline' }, { id: 'achievement', label: 'Achievement', icon: 'ribbon-outline' },
  { id: 'idea', label: 'Idea', icon: 'bulb-outline' }, { id: 'problem', label: 'Problem', icon: 'help-circle-outline' },
  { id: 'project', label: 'Build', icon: 'construct-outline' }, { id: 'help_request', label: 'Help Needed', icon: 'hand-right-outline' },
  { id: 'service', label: 'Service', icon: 'briefcase-outline' }, { id: 'poll', label: 'Poll', icon: 'stats-chart-outline' },
];
type DetailsDraft = Record<string, string>;
type DynamicFieldConfig = { key: string; label: string; placeholder?: string; multiline?: boolean; choices?: string[]; serviceCategory?: boolean };
const DYNAMIC_FIELDS: Record<CreateType, DynamicFieldConfig[]> = {
  story: [],
  achievement: [
    { key: 'achievement_type', label: 'Achievement type', placeholder: 'award, certification, competition...' },
    { key: 'organization', label: 'Organization (optional)', placeholder: 'Issuing organization' },
    { key: 'date', label: 'Date (optional)', placeholder: 'YYYY-MM-DD' },
    { key: 'credential_url', label: 'Certificate link (optional)', placeholder: 'https://...' },
  ],
  idea: [
    { key: 'category', label: 'Category *', placeholder: 'Technology, education...' },
    { key: 'problem_statement', label: 'Problem statement *', placeholder: 'What problem does this solve?', multiline: true },
    { key: 'proposed_solution', label: 'Proposed solution *', placeholder: 'How might it be solved?', multiline: true },
    { key: 'target_audience', label: 'Who is this for? *', placeholder: 'Target users' },
    { key: 'stage', label: 'Stage', choices: ['concept','prototype','validation','launched'] },
    { key: 'roles_needed', label: 'Roles needed (optional)', placeholder: 'One role per line' },
    { key: 'collaboration_open', label: 'Open to collaborators', choices: ['Yes','No'] },
  ],
  problem: [
    { key: 'category', label: 'Category *', choices: ['Campus','Technology','Learning','Other'] },
    { key: 'context', label: 'Context (optional)', placeholder: 'Additional context', multiline: true },
    { key: 'expected_outcome', label: 'Expected outcome (optional)', placeholder: 'What would a useful solution achieve?', multiline: true },
  ],
  project: [
    { key: 'stage', label: 'Project stage', choices: ['planning','ongoing','completed'] },
    { key: 'github_url', label: 'Repository link (optional)', placeholder: 'https://github.com/...' },
    { key: 'demo_url', label: 'Demo link (optional)', placeholder: 'https://...' },
    { key: 'collaboration_open', label: 'Open to collaborators', choices: ['Yes','No'] },
  ],
  help_request: [
    { key: 'help_type', label: 'Type of help *', choices: ['collaboration','technical','mentorship','feedback','other'] },
    { key: 'deadline', label: 'Deadline (optional)', placeholder: 'YYYY-MM-DD' },
    { key: 'urgency', label: 'Urgency', choices: ['low','normal','high'] },
    { key: 'skills', label: 'Skills needed (optional)', placeholder: 'One skill per line' },
  ],
  service: [
    { key: 'service_category_id', label: 'Service category *', serviceCategory: true },
    { key: 'pricing_type', label: 'Pricing model', choices: ['negotiable','free','fixed','hourly'] },
    { key: 'price', label: 'Price (optional)', placeholder: '0.00' },
    { key: 'delivery_mode', label: 'Delivery mode', choices: ['online','offline','hybrid'] },
    { key: 'is_available', label: 'Available for requests', choices: ['Yes','No'] },
    { key: 'delivery_days_min', label: 'Minimum turnaround days (optional)' },
    { key: 'delivery_days_max', label: 'Maximum turnaround days (optional)' },
    { key: 'revisions', label: 'Included revisions (optional)' },
    { key: 'deliverables', label: 'Deliverables (optional)', placeholder: 'What is included?', multiline: true },
    { key: 'exclusions', label: 'Exclusions (optional)', placeholder: 'What is not included?', multiline: true },
    { key: 'skills', label: 'Skills offered (optional)', placeholder: 'One skill per line' },
  ],
  poll: [
    { key: 'options', label: 'Options *', placeholder: 'One option per line', multiline: true },
    { key: 'external_url', label: 'External survey link (optional)', placeholder: 'https://...' },
    { key: 'closes_at', label: 'Expiration (optional)', placeholder: 'YYYY-MM-DD' },
  ],
};
const LABELS: Record<CreateType, { title: string; description: string; titlePlaceholder: string; descriptionPlaceholder: string }> = {
  story: { title: 'Title', description: 'Your story', titlePlaceholder: 'Add a headline (optional)', descriptionPlaceholder: 'Share what happened...' },
  achievement: { title: 'Achievement', description: 'Details', titlePlaceholder: 'What did you accomplish?', descriptionPlaceholder: 'Share the context and impact...' },
  idea: { title: 'Idea title', description: 'Overview', titlePlaceholder: 'Give your idea a name', descriptionPlaceholder: 'What are you proposing?' },
  problem: { title: 'Problem title', description: 'Problem statement', titlePlaceholder: 'What needs solving?', descriptionPlaceholder: 'Describe the problem and who it affects...' },
  project: { title: 'Build name', description: 'Description', titlePlaceholder: 'What did you build?', descriptionPlaceholder: 'Describe the project...' },
  help_request: { title: 'Request title', description: 'What help do you need?', titlePlaceholder: 'Summarize your request', descriptionPlaceholder: 'Describe the help you are looking for...' },
  service: { title: 'Service name', description: 'Service description', titlePlaceholder: 'What service do you offer?', descriptionPlaceholder: 'Describe what you deliver...' },
  poll: { title: 'Question', description: 'Context (optional)', titlePlaceholder: 'What do you want to ask?', descriptionPlaceholder: 'Add a little context...' },
};

const validWebUrl = (value: string) => { if (!value.trim()) return true; try { const url = new URL(value.trim()); return url.protocol === 'http:' || url.protocol === 'https:'; } catch { return false; } };
const validCalendarDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
};
const cleanList = (value: string) => [...new Set(value.split(/[\n,]/).map((part) => part.trim()).filter(Boolean))];

export default function CreateComposerScreen() {
  const params = useLocalSearchParams<{ type?: string }>();
  const { session } = useAuth();
  const requestedType = TYPES.find((item) => item.id === params.type || (params.type === 'build' && item.id === 'project') || (params.type === 'help' && item.id === 'help_request'))?.id || 'story';
  const [type, setType] = useState<CreateType>(requestedType);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [linksInput, setLinksInput] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [photos, setPhotos] = useState<PhotoAsset[]>([]);
  const [details, setDetails] = useState<Record<CreateType, DetailsDraft>>({
    story: {}, achievement: {}, idea: { stage: 'concept', collaboration_open: 'Yes' }, problem: {},
    project: { stage: 'ongoing', collaboration_open: 'No' }, help_request: { help_type: 'collaboration', urgency: 'normal' },
    service: { pricing_type: 'negotiable', delivery_mode: 'online', is_available: 'Yes' }, poll: {},
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const publishLock = useRef(false);
  const drafts = useRef(new Map<CreateType, V2ContentDraft>());
  const selected = TYPES.find((item) => item.id === type)!;
  const copy = LABELS[type];
  const value = (key: string) => details[type]?.[key] || '';
  const update = (key: string, next: string) => setDetails((current) => ({ ...current, [type]: { ...current[type], [key]: next } }));
  const cancel = () => router.canGoBack() ? router.back() : router.replace('/(tabs)' as never);

  useEffect(() => { if (!session) router.replace('/login' as never); }, [session]);
  const setKind = (next: CreateType) => {
    if (busy || next === type) return;
    // Common values and each type's detail draft stay mounted in local state while switching.
    setType(next); setError('');
  };

  const validateAndBuild = (): V2CreateInput => {
    const body = description.trim();
    const finalTitle = title.trim() || (type === 'story' ? body.slice(0, 80) : '');
    if (!finalTitle) throw new Error(`${copy.title} is required.`);
    if (type === 'problem' || type === 'help_request') {
      if (finalTitle.length < 8 || finalTitle.length > 180) throw new Error('Titles must be 8 to 180 characters.');
      if (body.length < 80 || body.length > 6000) throw new Error(type === 'problem' ? 'Describe the problem in 80 to 6000 characters.' : 'Describe your request in 80 to 6000 characters.');
    }
    if (type !== 'poll' && !body) throw new Error(`${copy.description} is required.`);
    if (type === 'poll' && (finalTitle.length < 5 || finalTitle.length > 180)) throw new Error('Poll questions must be between 5 and 180 characters.');
    const tags = normalizeHashtagList(cleanList(tagsInput));
    const skills = cleanList(type === 'help_request' || type === 'service' ? value('skills') : skillsInput);
    const links = cleanList(linksInput);
    if (links.some((link) => !/^https:\/\/[^\s]+$/i.test(link))) throw new Error('Use complete HTTPS links for attachments.');
    const detailsPayload: Record<string, unknown> = {};
    const kind: V2CreateInput['kind'] = type;
    let finalDescription = body || finalTitle;
    let options: string[] | undefined;
    let categoryId: string | undefined;

    if (type === 'achievement') {
      detailsPayload.achievement_type = value('achievement_type') || 'other';
      detailsPayload.issuing_organization = value('organization').trim() || null;
      const achievementDate = value('date').trim();
      if (achievementDate && !validCalendarDate(achievementDate)) throw new Error('Enter a valid achievement date as YYYY-MM-DD.');
      detailsPayload.achieved_date = achievementDate || null;
      const credential = value('credential_url').trim();
      if (!validWebUrl(credential)) throw new Error('Enter a complete HTTP or HTTPS certificate link.');
      detailsPayload.credential_url = credential || null;
    }
    if (type === 'idea') {
      if (!value('category').trim() || !value('target_audience').trim() || !value('problem_statement').trim() || !value('proposed_solution').trim()) throw new Error('Add an idea category, target audience, problem, and proposed solution.');
      if (!skills.length) throw new Error('Add at least one required skill.');
      detailsPayload.idea_type = value('category').trim() || null;
      detailsPayload.problem_statement = value('problem_statement').trim();
      detailsPayload.proposed_solution = value('proposed_solution').trim();
      detailsPayload.target_audience = value('target_audience').trim() || null;
      detailsPayload.stage = (value('stage') || 'concept').trim().toLowerCase();
      detailsPayload.collaboration_open = value('collaboration_open') !== 'No';
      const roles = cleanList(value('roles_needed'));
      if (roles.length > 30 || roles.some((role) => role.length > 120)) throw new Error('Use up to 30 roles, each 120 characters or fewer.');
      detailsPayload.roles_needed = roles;
    }
    if (type === 'problem') {
      if (!value('category').trim()) throw new Error('Choose a problem category.');
      detailsPayload.domain = value('category').trim() || null;
      detailsPayload.context = value('context').trim() || null;
      detailsPayload.expected_outcome = value('expected_outcome').trim() || null;
    }
    if (type === 'project') {
      const github = value('github_url').trim(); const demo = value('demo_url').trim();
      if (!validWebUrl(github) || !validWebUrl(demo)) throw new Error('Build links must be complete HTTP or HTTPS URLs.');
      detailsPayload.project_status = value('stage') || 'ongoing';
      detailsPayload.github_url = github || null; detailsPayload.demo_url = demo || null;
      detailsPayload.collaboration_open = value('collaboration_open') === 'Yes';
    }
    if (type === 'help_request') {
      if (!['collaboration','technical','mentorship','feedback','other'].includes(value('help_type'))) throw new Error('Choose a type of help.');
      detailsPayload.help_type = value('help_type');
      const deadline = value('deadline').trim();
      if (deadline && !validCalendarDate(deadline)) throw new Error('Enter a valid deadline as YYYY-MM-DD.');
      detailsPayload.deadline = deadline || null;
      detailsPayload.urgency = value('urgency') || 'normal';
    }
    if (type === 'service') {
      categoryId = value('service_category_id') || undefined;
      if (!categoryId) throw new Error('Choose a service category.');
      const pricing = value('pricing_type') || 'negotiable';
      const rawPrice = value('price').trim();
      const price = rawPrice ? Number(rawPrice) : pricing === 'free' ? 0 : null;
      if (rawPrice && (!Number.isFinite(price) || !/^\d+(\.\d{1,2})?$/.test(rawPrice))) throw new Error('Enter a valid service price with up to two decimal places.');
      if (['fixed', 'hourly'].includes(pricing) && price == null) throw new Error('Enter a price for fixed or hourly services.');
      if (pricing === 'free' && price !== 0) throw new Error('Free services must have a price of 0.');
      detailsPayload.pricing_type = pricing; detailsPayload.price_amount = price;
      detailsPayload.currency = value('currency') || 'INR'; detailsPayload.delivery_mode = value('delivery_mode') || 'online';
      detailsPayload.is_available = value('is_available') !== 'No';
      detailsPayload.delivery_days_min = value('delivery_days_min').trim() ? Number(value('delivery_days_min')) : null;
      detailsPayload.delivery_days_max = value('delivery_days_max').trim() ? Number(value('delivery_days_max')) : null;
      detailsPayload.revisions_included = value('revisions').trim() ? Number(value('revisions')) : null;
      detailsPayload.deliverables = value('deliverables').trim() || null;
      detailsPayload.exclusions = value('exclusions').trim() || null;
      if (body.length < 10) throw new Error('Service descriptions must be at least 10 characters.');
      // The V2 service repository owns payload validation and canonical category verification.
      return { kind: 'service', title: finalTitle, description: body, visibility, details: detailsPayload as V2CreateInput['details'], tags, skills, mediaAssets: photos, categoryId };
    }
    if (type === 'poll') {
      const external = value('external_url').trim();
      if (external && !isValidPollSurveyUrl(external)) throw new Error('Use a valid HTTPS survey link.');
      options = normalizePollOptions(value('options').split('\n'));
      const pollError = getPollOptionsError(options, Boolean(external));
      if (pollError) throw new Error(pollError);
      if (!external && options.some((item) => item.length > 200)) throw new Error('Poll options must be 200 characters or fewer.');
      const closesAt = toPollCloseAt(value('closes_at'));
      if (!closesAt) throw new Error('Choose a future poll closing date.');
      detailsPayload.closes_at = closesAt;
      detailsPayload.poll_mode = external ? 'external' : 'native'; detailsPayload.external_url = external || null;
      detailsPayload.results_visibility = 'always';
    }
    return { kind, title: finalTitle, description: finalDescription, visibility, details: detailsPayload as V2CreateInput['details'], options, tags, skills, skillRelationship: ['idea', 'problem', 'help_request'].includes(type) ? 'required' : 'used', links, mediaAssets: photos };
  };

  const publish = async () => {
    if (busy || publishLock.current) return;
    publishLock.current = true;
    setError('');
    try {
      const input = validateAndBuild();
      setBusy(true);
      if (photos.length) await validateContentPhotos(photos);
      let id: string;
      if (type === 'service') {
        const service = await studentServicesService.create({
          title: input.title, description: input.description, categoryId: input.categoryId!, visibility,
          pricingType: String((input.details as Record<string, unknown> | undefined)?.pricing_type || 'negotiable') as 'free' | 'fixed' | 'hourly' | 'negotiable',
          priceFrom: (input.details as Record<string, unknown> | undefined)?.price_amount as number | null,
          currency: String((input.details as Record<string, unknown> | undefined)?.currency || 'INR'), deliveryMode: String((input.details as Record<string, unknown> | undefined)?.delivery_mode || 'online'),
          isAvailable: Boolean((input.details as Record<string, unknown> | undefined)?.is_available), deliveryDaysMin: (input.details as Record<string, unknown> | undefined)?.delivery_days_min as number | null,
          deliveryDaysMax: (input.details as Record<string, unknown> | undefined)?.delivery_days_max as number | null, revisionsIncluded: (input.details as Record<string, unknown> | undefined)?.revisions_included as number | null,
          deliverables: (input.details as Record<string, unknown> | undefined)?.deliverables as string | null, exclusions: (input.details as Record<string, unknown> | undefined)?.exclusions as string | null,
          skills: input.skills, mediaAssets: photos,
        });
        id = service.id;
      } else {
        let draft = drafts.current.get(type);
        if (!draft) { draft = new V2ContentDraft(); drafts.current.set(type, draft); }
        id = await draft.submit(input);
      }
      notifyCreatedContent({ id, kind: type });
      if (type === 'service') router.replace({ pathname: '/service/[id]', params: { id, source: 'v2' } } as never);
      else router.replace({ pathname: '/v2-content/[id]', params: { id } } as never);
    } catch (cause) {
      if (__DEV__) console.warn('[Create composer] publish failed', cause);
      setError(cause instanceof Error ? cause.message : 'Could not publish. Please try again.');
    } finally { publishLock.current = false; setBusy(false); }
  };

  if (!session) return <SafeAreaView style={styles.safe}><FormSkeleton rows={5} /></SafeAreaView>;
  const field = (key: string, label: string, placeholder = '', multiline = false) => <View style={styles.field} key={key}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value(key)} onChangeText={(next) => update(key, next)} placeholder={placeholder} placeholderTextColor={Colors.textMuted} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.multiline]}/></View>;
  const commonField = (key: string, label: string, current: string, onChange: (next: string) => void, placeholder = '', multiline = false) => <View style={styles.field} key={key}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={current} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={Colors.textMuted} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.multiline]}/></View>;
  const options = (key: string, label: string, items: string[]) => <View style={styles.field} key={key}><Text style={styles.label}>{label}</Text><View style={styles.options}>{items.map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: value(key) === item }} onPress={() => update(key,item)} style={[styles.option,value(key) === item && styles.optionSelected]}><Text style={[styles.optionText,value(key) === item && styles.optionTextSelected]}>{item}</Text></Pressable>)}</View></View>;
  const renderDynamicField = (config: DynamicFieldConfig) => config.serviceCategory
    ? <View style={styles.field} key={config.key}><Text style={styles.label}>{config.label}</Text><ServiceCategoryPicker value={value(config.key) || undefined} onChange={(id) => update(config.key,id)}/></View>
    : config.choices ? options(config.key,config.label,config.choices)
      : field(config.key,config.label,config.placeholder || '',Boolean(config.multiline));

  return <SafeAreaView style={styles.safe} edges={['top','bottom']}>
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.headerOuter}>
        <View style={styles.header}><View style={styles.headerCopy}><Text style={styles.heading}>Create</Text><Text style={styles.subheading}>Share something with your community</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close create composer" onPress={cancel} style={styles.close}><Ionicons name="close" size={22} color={Colors.textSecondary}/></Pressable></View>
      </View>
      <View style={styles.selectorOuter}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectorScroll} contentContainerStyle={styles.selector} keyboardShouldPersistTaps="handled">
          {TYPES.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: type === item.id }} onPress={() => setKind(item.id)} style={[styles.typeChip, type === item.id && styles.typeChipSelected]}><Ionicons name={item.icon} size={16} color={type === item.id ? Colors.primary : Colors.textMuted}/><Text style={[styles.typeText, type === item.id && styles.typeTextSelected]}>{item.label}</Text></Pressable>)}
        </ScrollView>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.currentType}><Ionicons name={selected.icon} size={18} color={Colors.primary}/><Text style={styles.currentTypeText}>{selected.label}</Text></View>
        {type !== 'poll' ? commonField('title', `${copy.title}${type === 'story' ? ' (optional)' : ' *'}`, title, setTitle, copy.titlePlaceholder) : commonField('title', 'Poll question *', title, setTitle, copy.titlePlaceholder)}
        {commonField('description', `${copy.description}${type === 'poll' ? ' (optional)' : ' *'}`, description, setDescription, copy.descriptionPlaceholder, true)}
        {DYNAMIC_FIELDS[type].map(renderDynamicField)}
        {type !== 'help_request' && type !== 'service' ? commonField('tags','Tags (optional)',tagsInput,setTagsInput,'Separate tags with commas') : null}
        {type !== 'help_request' && type !== 'service' ? commonField('skills','Skills / technologies (optional)',skillsInput,setSkillsInput,'Separate items with commas') : null}
        {type !== 'service' ? commonField('links','Supporting HTTPS links (optional)',linksInput,setLinksInput,'Paste one or more HTTPS URLs') : null}
        <PhotoAttachments assets={photos} onChange={setPhotos}/>
        <View style={styles.visibility}><Text style={styles.label}>Visibility</Text><VisibilitySelector value={visibility} onChange={setVisibility} compactSegmented minimal/></View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </ScrollView>
      <View style={styles.footerOuter}>
        <View style={styles.footer}><Pressable accessibilityRole="button" disabled={busy} onPress={cancel} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void publish()} style={[styles.publish,busy && styles.disabled]}>{busy ? <ActivityIndicator size="small" color="#fff"/> : <Ionicons name="send-outline" size={16} color="#fff"/>}<Text style={styles.publishText}>{busy ? 'Publishing…' : 'Publish'}</Text></Pressable></View>
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:Colors.background},fill:{flex:1,minHeight:0},headerOuter:{borderBottomWidth:1,borderBottomColor:Colors.divider,backgroundColor:Colors.background},header:{width:'100%',maxWidth:760,alignSelf:'center',minHeight:64,paddingHorizontal:20,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},headerCopy:{flex:1,minWidth:0},heading:{color:Colors.textPrimary,fontSize:Typography.title2,fontWeight:Typography.bold},subheading:{color:Colors.textMuted,fontSize:Typography.caption,marginTop:2},close:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:Colors.surfaceElevated},selectorOuter:{flexGrow:0,flexShrink:0,borderBottomWidth:1,borderBottomColor:Colors.divider,backgroundColor:Colors.background},selectorScroll:{width:'100%',maxWidth:760,alignSelf:'center',flexGrow:0,flexShrink:0},selector:{paddingHorizontal:20,paddingVertical:10,gap:8,alignItems:'center'},typeChip:{minHeight:38,paddingHorizontal:13,borderRadius:BorderRadius.full,borderWidth:1,borderColor:Colors.border,flexDirection:'row',alignItems:'center',gap:7,backgroundColor:Colors.surface},typeChipSelected:{borderColor:Colors.primary,backgroundColor:Colors.primarySubtle},typeText:{color:Colors.textMuted,fontSize:Typography.caption,fontWeight:Typography.medium},typeTextSelected:{color:Colors.primary},scroll:{flex:1,minHeight:0},content:{width:'100%',maxWidth:760,alignSelf:'center',paddingHorizontal:20,paddingTop:14,paddingBottom:28,gap:15,flexGrow:1},currentType:{flexDirection:'row',alignItems:'center',gap:8,paddingBottom:3},currentTypeText:{color:Colors.textPrimary,fontSize:Typography.subhead,fontWeight:Typography.semiBold},field:{gap:7},label:{color:Colors.textSecondary,fontSize:Typography.caption,fontWeight:Typography.semiBold},input:{minHeight:46,borderRadius:12,borderWidth:1,borderColor:Colors.border,backgroundColor:Colors.surface,paddingHorizontal:13,color:Colors.textPrimary,fontSize:Typography.body},multiline:{minHeight:112,paddingTop:12},options:{flexDirection:'row',flexWrap:'wrap',gap:7},option:{minHeight:38,paddingHorizontal:12,borderRadius:10,borderWidth:1,borderColor:Colors.border,alignItems:'center',justifyContent:'center'},optionSelected:{borderColor:Colors.primary,backgroundColor:Colors.primarySubtle},optionText:{color:Colors.textMuted,fontSize:Typography.caption,textTransform:'capitalize'},optionTextSelected:{color:Colors.primary,fontWeight:Typography.semiBold},visibility:{gap:4,paddingTop:2},error:{color:Colors.error,fontSize:Typography.caption,lineHeight:18,padding:11,borderRadius:10,backgroundColor:`${Colors.error}14`},footerOuter:{borderTopWidth:1,borderTopColor:Colors.divider,backgroundColor:Colors.background},footer:{width:'100%',maxWidth:760,alignSelf:'center',minHeight:66,paddingHorizontal:20,paddingTop:10,paddingBottom:10,flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:10},cancel:{minHeight:44,paddingHorizontal:16,alignItems:'center',justifyContent:'center'},cancelText:{color:Colors.textSecondary,fontSize:Typography.subhead,fontWeight:Typography.semiBold},publish:{minHeight:44,minWidth:128,paddingHorizontal:17,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,borderRadius:12,backgroundColor:Colors.primary},publishText:{color:'#fff',fontSize:Typography.subhead,fontWeight:Typography.semiBold},disabled:{opacity:.55},
});
