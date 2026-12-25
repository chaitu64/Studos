import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { BorderRadius, Colors, TextStyles, Typography } from '@/constants/theme';
import { SectionCardSkeleton } from '@/components/ui/Skeleton';
import { experienceApi, EXPERIENCE_FILE_LIMIT, type ExperienceAttachment, type ExperienceItem, type ExperiencePayload, type ExperienceUploadRequest } from '@/features/profile/services/experienceApi';
import { readOwnerExperiences } from '@/features/profile/services/experienceRepository';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { appAlert } from '@/utils/appAlert';
import { getModalAccessibilityProps } from '@/utils/modalAccessibility';

type Mode = 'owner' | 'visitor';
type Props = { mode: Mode; profileUserId: string };
type CategoryChoice = { key: string; category: string; label: string; title: string; organization: string; role: string; detail: string; attachment: ExperienceAttachment['attachment_kind'] };
type SelectedFile = { asset: DocumentPicker.DocumentPickerAsset; mime: string; size: number; kind: ExperienceAttachment['attachment_kind']; upload?: ExperienceUploadRequest; uploaded?: boolean };
type Draft = { title: string; organization: string; role_title: string; description: string; start_date: string; end_date: string; credential_id: string; credential_url: string; visibility: 'private' | 'public' };

const choices: CategoryChoice[] = [
  { key: 'hackathon', category: 'hackathon', label: 'Hackathon or competition', title: 'Event or competition name', organization: 'Organizer', role: 'Team role', detail: 'Describe your participation, project, outcome and evidence.', attachment: 'certificate' },
  { key: 'internship', category: 'internship', label: 'Internship or employment', title: 'Position or role', organization: 'Company', role: 'Position', detail: 'Describe responsibilities and skills gained.', attachment: 'certificate' },
  { key: 'certification', category: 'certification', label: 'Course or certification', title: 'Course or certificate name', organization: 'Issuer', role: 'Completion type', detail: 'Add completion details.', attachment: 'certificate' },
  { key: 'award', category: 'award', label: 'Award', title: 'Award title', organization: 'Issuing organization', role: 'Award type', detail: 'Describe the award and evidence.', attachment: 'certificate' },
  { key: 'achievement', category: 'achievement', label: 'Award or achievement', title: 'Achievement title', organization: 'Issuing organization', role: 'Achievement type', detail: 'Describe the achievement and evidence.', attachment: 'photo' },
  { key: 'leadership', category: 'leadership', label: 'Leadership or volunteering', title: 'Organization or initiative', organization: 'Organization', role: 'Position', detail: 'Describe responsibilities and contribution.', attachment: 'document' },
  { key: 'workshop', category: 'workshop', label: 'Workshop or event', title: 'Event name', organization: 'Organizer', role: 'Participation type', detail: 'Describe what you learned or contributed.', attachment: 'certificate' },
  { key: 'research', category: 'research', label: 'Research or publication', title: 'Research or publication title', organization: 'Institution or publisher', role: 'Role', detail: 'Describe the research. Use the link field for a publication URL.', attachment: 'document' },
  { key: 'other', category: 'other', label: 'Other experience', title: 'Title', organization: 'Organization', role: 'Role', detail: 'Describe this milestone.', attachment: 'document' },
  { key: 'competition', category: 'competition', label: 'Competitions', title: 'Competition name', organization: 'Organizer', role: 'Team role', detail: 'Describe your participation and outcome.', attachment: 'certificate' },
  { key: 'course', category: 'course', label: 'Courses', title: 'Course name', organization: 'Issuer', role: 'Completion type', detail: 'Add course details.', attachment: 'certificate' },
  { key: 'employment', category: 'employment', label: 'Employment', title: 'Position or role', organization: 'Company', role: 'Position', detail: 'Describe responsibilities and outcomes.', attachment: 'certificate' },
  { key: 'volunteering', category: 'volunteering', label: 'Volunteering', title: 'Organization or initiative', organization: 'Organization', role: 'Role', detail: 'Describe your contribution.', attachment: 'document' },
  { key: 'publication', category: 'publication', label: 'Publications', title: 'Publication title', organization: 'Publisher or institution', role: 'Author role', detail: 'Describe the publication.', attachment: 'document' },
  { key: 'event', category: 'event', label: 'Events', title: 'Event name', organization: 'Organizer', role: 'Participation type', detail: 'Add participation details.', attachment: 'certificate' },
];
const mainFilters = [
  { key: 'all', label: 'All' }, { key: 'hackathon', label: 'Hackathons' }, { key: 'internship', label: 'Internships' },
  { key: 'certification', label: 'Certifications' }, { key: 'achievement', label: 'Achievements' }, { key: 'leadership', label: 'Leadership' },
  { key: 'volunteering', label: 'Volunteering' }, { key: 'employment', label: 'Work experience' },
];
const moreFilters = choices.map(({ key, label }) => ({ key, label }));
const emptyDraft = (): Draft => ({ title: '', organization: '', role_title: '', description: '', start_date: '', end_date: '', credential_id: '', credential_url: '', visibility: 'public' });
const allowedMime = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function categoryChoice(value: string) { return choices.find(item => item.category === value) || choices.find(item => item.category === 'other')!; }
function mimeFor(asset: DocumentPicker.DocumentPickerAsset) {
  const byExtension: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  const extensionMime = byExtension[asset.name.split('.').pop()?.toLowerCase() || ''];
  return (asset.mimeType || extensionMime || '').toLowerCase();
}
function dateLabel(start: string | null, end: string | null) {
  const date = (value: string) => { const parsed = new Date(`${value}T00:00:00`); return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }); };
  if (start && end) return `${date(start)} - ${date(end)}`;
  return start ? date(start) : end ? date(end) : '';
}
function fileSize(value: number) { return value < 1024 * 1024 ? `${Math.max(1, Math.round(value / 1024))} KB` : `${(value / 1024 / 1024).toFixed(1)} MB`; }
function errorText(error: unknown) {
  if (__DEV__) console.warn('[Profile experience] request failed', { message: error instanceof Error ? error.message : 'Unknown error', code: (error as { code?: string } | null)?.code });
  const message = error instanceof Error ? error.message : '';
  if (/^(Choose a |Files must be|Resume must be|Enter |End date|Use YYYY-MM-DD|Allow photo access|The selected file)/.test(message)) return message;
  if (/sign in|session|auth/i.test(message)) return 'Sign in again to manage your experience.';
  return 'Couldn’t update your experience. Please try again.';
}

export function ExperienceTab({ mode, profileUserId }: Props) {
  const owner = mode === 'owner';
  const [items, setItems] = useState<ExperienceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [writesEnabled, setWritesEnabled] = useState(false);
  const [error, setError] = useState('');
  const [writeAccessUnavailable, setWriteAccessUnavailable] = useState(false);
  const [formError, setFormError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [filter, setFilter] = useState('all');
  const [showMore, setShowMore] = useState(false);
  const [categoryPicker, setCategoryPicker] = useState(false);
  const [choice, setChoice] = useState<CategoryChoice | null>(null);
  const [editing, setEditing] = useState<ExperienceItem | null>(null);
  const [draftExperienceId, setDraftExperienceId] = useState('');
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState<ExperienceItem | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!profileUserId) { setItems([]); setLoading(false); setWritesEnabled(false); return; }
    setLoading(true); setError(''); setWriteAccessUnavailable(false); if (owner) setWritesEnabled(false);
    try {
      let rows: ExperienceItem[];
      if (owner) rows = await readOwnerExperiences(profileUserId);
      else {
        const { data, error } = await v2ReadRepository.schema().rpc('read_public_portfolio', { p_user_id: profileUserId });
        if (error) throw error;
        const portfolio = data && typeof data === 'object' ? data as { experiences?: Record<string, unknown>[] } : null;
        rows = (portfolio?.experiences || []).map(item => ({
          id: String(item.id), category: String(item.category || 'experience'), title: String(item.title || ''),
          organization: typeof item.organization === 'string' ? item.organization : null,
          role_title: typeof item.role_title === 'string' ? item.role_title : null,
          description: typeof item.description === 'string' ? item.description : null,
          start_date: typeof item.start_date === 'string' ? item.start_date : null,
          end_date: typeof item.end_date === 'string' ? item.end_date : null,
          credential_id: null, credential_url: typeof item.credential_url === 'string' ? item.credential_url : null,
          visibility: 'public', verification_status: item.verification_status === 'verified' ? 'verified' : 'self_reported',
          created_at: null, updated_at: null, source_work_experience_id: null, source_content_id: null, attachments: [],
        }));
      }
      if (owner) {
        // Keep this small capability probe independent of the effect's abort
        // signal. React can clean up/restart the effect while the async auth
        // session lookup is pending; passing that signal through makes fetch
        // reject with “signal is aborted without reason” and falsely marks
        // editing unavailable. The signal still guards all state updates.
        try { const capabilities = await experienceApi.capabilities(); if (!signal?.aborted) { setWritesEnabled(capabilities.writes_enabled && capabilities.uploads_enabled); setWriteAccessUnavailable(!capabilities.writes_enabled); } }
        catch (cause) { if (!signal?.aborted) { setWritesEnabled(false); setWriteAccessUnavailable(true); if (__DEV__) console.warn('[Profile experience] capabilities unavailable', cause); } }
      }
      if (!signal?.aborted) setItems(rows);
    } catch (cause) {
      if (!signal?.aborted) { setItems([]); if (__DEV__) console.warn('[Profile experience] load failed', cause); setError('Couldn’t load your experience. Please try again.'); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [owner, profileUserId]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => { void load(controller.signal); }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [load]);

  const visible = useMemo(() => items.filter(item => {
    if (filter === 'all') return true;
    if (filter === 'hackathon') return item.category === 'hackathon' || item.category === 'competition';
    if (filter === 'internship') return item.category === 'internship';
    if (filter === 'employment') return item.category === 'employment' || item.category === 'internship';
    if (filter === 'certification') return item.category === 'certification' || item.category === 'course';
    if (filter === 'achievement') return item.category === 'achievement' || item.category === 'award';
    if (filter === 'leadership') return item.category === 'leadership';
    return item.category === filter;
  }), [filter, items]);

  const startNew = () => { setEditing(null); setDraftExperienceId(''); setDraft(emptyDraft()); setFiles([]); setRemovedAttachmentIds([]); setFormError(''); setSaveNotice(''); setChoice(null); setCategoryPicker(true); };
  const openNewForm = (value: CategoryChoice) => { setCategoryPicker(false); setChoice(value); setEditing(null); setDraftExperienceId(''); setDraft(emptyDraft()); setFiles([]); setRemovedAttachmentIds([]); setFormError(''); setSaveNotice(''); };
  const openEdit = (item: ExperienceItem) => {
    if (item.verification_status === 'verified') { appAlert('Verified record', 'Verified experience records cannot be edited by students. Contact support if a correction is needed.'); return; }
    if (!uuidPattern.test(item.id)) { appAlert('This record is read-only', 'Legacy experience records can be viewed here. Add a new Experience record to make changes.'); return; }
    setDetails(null); setEditing(item); setDraftExperienceId(item.id); setChoice(categoryChoice(item.category));
    setDraft({ title: item.title, organization: item.organization || '', role_title: item.role_title || '', description: item.description || '', start_date: item.start_date || '', end_date: item.end_date || '', credential_id: item.credential_id || '', credential_url: item.credential_url || '', visibility: item.visibility });
    setFiles([]); setRemovedAttachmentIds([]); setFormError(''); setSaveNotice('');
  };
  const closeForm = () => { if (saving) return; if (draftExperienceId) void load(); setChoice(null); setEditing(null); setDraftExperienceId(''); setFiles([]); setRemovedAttachmentIds([]); setFormError(''); };

  const addSelectedFiles = async (assets: DocumentPicker.DocumentPickerAsset[], forcedKind?: ExperienceAttachment['attachment_kind']) => {
    const accepted: SelectedFile[] = [];
    const rejected: string[] = [];
    for (const asset of assets) {
      const mime = mimeFor(asset);
      if (!allowedMime.has(mime)) { rejected.push(`${asset.name}: unsupported file type`); continue; }
      let size = asset.size ?? asset.file?.size;
      if (size == null) {
        try { size = (await fetch(asset.uri).then(response => response.blob())).size; }
        catch { size = undefined; }
      }
      if (size == null || !Number.isFinite(size) || size < 1 || size > EXPERIENCE_FILE_LIMIT) { rejected.push(`${asset.name}: file size is unavailable or exceeds 10 MB`); continue; }
      accepted.push({ asset, mime, size, kind: forcedKind || (mime.startsWith('image/') ? 'photo' : choice?.attachment || 'document') });
    }
    if (files.length + accepted.length > 5) rejected.push('You can attach up to 5 files to an experience.');
    if (accepted.length) setFiles(current => [...current, ...accepted].slice(0, 5));
    if (rejected.length) setFormError(rejected.join('\n'));
  };

  const pickFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true, multiple: true });
      if (result.canceled) return;
      await addSelectedFiles(result.assets);
    } catch (cause) { setFormError(errorText(cause)); }
  };

  const pickPhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { setFormError('Allow photo access to attach an experience photo.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 5, quality: 0.9 });
      if (result.canceled) return;
      const assets = result.assets.map((asset, index) => ({
        uri: asset.uri,
        name: asset.fileName || `experience-photo-${Date.now()}-${index}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
        file: undefined,
      })) as DocumentPicker.DocumentPickerAsset[];
      await addSelectedFiles(assets, 'photo');
    } catch (cause) { setFormError(errorText(cause)); }
  };

  const save = async () => {
    if (!choice || saving) return;
    setFormError('');
    setSaveNotice('');
    const wasEditing = Boolean(draftExperienceId);
    const title = draft.title.trim();
    if (!title) { setFormError('Enter a title before saving.'); return; }
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if ((draft.start_date && !datePattern.test(draft.start_date)) || (draft.end_date && !datePattern.test(draft.end_date))) { setFormError('Enter dates in YYYY-MM-DD format.'); return; }
    if (draft.start_date && draft.end_date && draft.end_date < draft.start_date) { setFormError('End date must be on or after start date.'); return; }
    if (draft.credential_url && !/^https:\/\//i.test(draft.credential_url.trim())) { setFormError('Credential and publication links must use HTTPS.'); return; }
    setSaving(true);
    try {
      const payload: ExperiencePayload = {
        category: choice.category, title, organization: draft.organization.trim() || null, role_title: draft.role_title.trim() || null,
        description: draft.description.trim() || null, start_date: draft.start_date || null, end_date: draft.end_date || null,
        credential_id: draft.credential_id.trim() || null, credential_url: draft.credential_url.trim() || null, visibility: draft.visibility,
      };
      const recordId = draftExperienceId || (await experienceApi.create(payload)).id;
      if (draftExperienceId) await experienceApi.update(recordId, payload);
      else setDraftExperienceId(recordId);
      for (let index = 0; index < files.length; index += 1) {
        const selected = files[index];
        const upload = selected.upload || await experienceApi.requestUpload(recordId, { attachment_kind: selected.kind, original_filename: selected.asset.name, mime_type: selected.mime, file_size_bytes: selected.size });
        if (!selected.upload) {
          setFiles(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, upload } : item));
        }
        if (!selected.uploaded) {
          try { await experienceApi.uploadFile(upload, selected.asset, selected.mime); }
          catch (uploadError) {
            try {
              await experienceApi.confirmUpload(recordId, upload.upload_request_id, selected.kind, selected.asset.name);
              setFiles(current => current.filter((_, itemIndex) => itemIndex !== index));
              index -= 1;
              continue;
            } catch {
              setFiles(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, upload: undefined } : item));
              throw uploadError;
            }
          }
          setFiles(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, upload, uploaded: true } : item));
        }
        await experienceApi.confirmUpload(recordId, upload.upload_request_id, selected.kind, selected.asset.name);
        setFiles(current => current.filter((_, itemIndex) => itemIndex !== index));
        index -= 1;
      }
      for (const attachmentId of [...removedAttachmentIds]) {
        await experienceApi.removeAttachment(recordId, attachmentId);
        setRemovedAttachmentIds(current => current.filter(value => value !== attachmentId));
      }
      setChoice(null); setEditing(null); setDraftExperienceId(''); setFiles([]); setRemovedAttachmentIds([]);
      await load();
      setSaveNotice(wasEditing ? 'Experience updated successfully. Your changes are saved to your profile.' : 'Experience added successfully. It is now saved to your profile.');
    } catch (cause) {
      setFormError(errorText(cause));
      void load();
    } finally { setSaving(false); }
  };

  const removeExperience = (item: ExperienceItem) => {
    if (item.verification_status === 'verified') { appAlert('Verified record', 'Verified experience records cannot be removed by students. Contact support if a correction is needed.'); return; }
    if (!uuidPattern.test(item.id)) { appAlert('This record is read-only', 'Legacy records are not changed from the Experience screen.'); return; }
    appAlert('Delete experience?', 'This removes the experience from your portfolio and its attached files.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void experienceApi.remove(item.id).then(() => { setDetails(null); void load(); }).catch(cause => appAlert('Could not delete', errorText(cause))); } },
    ]);
  };

  const openAttachment = async (item: ExperienceItem, attachment: ExperienceAttachment) => {
    try { const result = await experienceApi.downloadUrl(item.id, attachment.id, owner ? undefined : profileUserId); await Linking.openURL(result.signed_url); }
    catch (cause) { appAlert('Certificate unavailable', errorText(cause)); }
  };

  return <View style={styles.root}>
    <View style={styles.pageHead}>
      <View style={styles.pageCopy}><Text style={styles.pageTitle}>Experience</Text><Text style={styles.subtitle}>Your achievements and milestones</Text></View>
      {owner ? <Pressable accessibilityRole="button" onPress={startNew} style={styles.addButton}><Ionicons name="add" size={18} color={Colors.textOnPrimary}/><Text style={styles.addText}>Add</Text></Pressable> : null}
    </View>
    {saveNotice ? <Text accessibilityLiveRegion="polite" style={styles.successNotice}>{saveNotice}</Text> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} accessibilityLabel="Filter experiences by category">
      {(showMore ? [...mainFilters, ...moreFilters.filter(item => !mainFilters.some(main => main.key === item.key))] : mainFilters).map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: filter === item.key }} onPress={() => setFilter(item.key)} style={[styles.filterChip, filter === item.key && styles.filterChipActive]}><Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showMore }} onPress={() => setShowMore(value => !value)} style={styles.moreChip}><Text style={styles.filterText}>{showMore ? 'Less' : 'More'}</Text></Pressable>
    </ScrollView>
    {loading ? <SectionCardSkeleton count={3} /> : null}
    {error ? <View accessibilityRole="alert" style={styles.errorCard}><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
    {!loading && !error && owner && writeAccessUnavailable ? <Text style={styles.readOnlyNotice}>Experience editing is unavailable right now. Your records remain viewable.</Text> : null}
    {!loading && !error && visible.length === 0 ? <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name="ribbon-outline" size={21} color={Colors.primary}/></View>
      <Text style={styles.emptyTitle}>{owner ? 'Your journey starts here' : 'No public experiences yet'}</Text>
      <Text style={styles.emptyText}>{owner ? 'Add hackathons, internships, certificates and achievements to showcase your experience.' : 'This student has not shared any experiences yet.'}</Text>
      {owner ? <Pressable accessibilityRole="button" onPress={startNew} style={styles.emptyAction}><Ionicons name="add" size={18} color={Colors.textOnPrimary}/><Text style={styles.addText}>Add your first experience</Text></Pressable> : null}
    </View> : null}
    {visible.map(item => <ExperienceCard key={item.id} item={item} owner={owner} writesEnabled={writesEnabled} onOpen={() => setDetails(item)} onEdit={() => openEdit(item)} onDelete={() => removeExperience(item)}/>)}

    <Modal visible={categoryPicker} transparent animationType="slide" onRequestClose={() => setCategoryPicker(false)}>
      <View style={styles.scrim}><View {...getModalAccessibilityProps()} style={styles.sheet}><View style={styles.sheetHead}><View><Text style={styles.sheetTitle}>What would you like to add?</Text><Text style={styles.sheetSubtitle}>Choose an experience type</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setCategoryPicker(false)} style={styles.close}><Ionicons name="close" size={21} color={Colors.textSecondary}/></Pressable></View>
        <ScrollView>{choices.map(category => <Pressable key={category.key} accessibilityRole="button" onPress={() => openNewForm(category)} style={styles.categoryOption}><View style={styles.categoryMark}><Ionicons name="ribbon-outline" size={17} color={Colors.primary}/></View><Text style={styles.optionText}>{category.label}</Text><Ionicons name="chevron-forward" size={17} color={Colors.textMuted}/></Pressable>)}</ScrollView>
      </View></View>
    </Modal>

    <Modal visible={Boolean(choice)} transparent animationType="slide" onRequestClose={closeForm}>
      <View style={styles.scrim}><View {...getModalAccessibilityProps()} style={[styles.sheet, styles.formSheet]}><ScrollView keyboardShouldPersistTaps="handled">
        <View style={styles.sheetHead}><View><Text style={styles.sheetTitle}>{editing ? 'Edit experience' : choice?.label}</Text><Text style={styles.sheetSubtitle}>Details are saved to your student profile.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close" disabled={saving} onPress={closeForm} style={styles.close}><Ionicons name="close" size={21} color={Colors.textSecondary}/></Pressable></View>
        <Field label={choice?.title || 'Title'} value={draft.title} onChange={title => setDraft(value => ({ ...value, title }))} required/>
        <Field label={choice?.organization || 'Organization'} value={draft.organization} onChange={organization => setDraft(value => ({ ...value, organization }))}/>
        <Field label={choice?.role || 'Role or participation type'} value={draft.role_title} onChange={role_title => setDraft(value => ({ ...value, role_title }))}/>
        <Field label="Start date (YYYY-MM-DD)" value={draft.start_date} onChange={start_date => setDraft(value => ({ ...value, start_date }))}/>
        <Field label="End date (YYYY-MM-DD)" value={draft.end_date} onChange={end_date => setDraft(value => ({ ...value, end_date }))}/>
        <Field label="Description" value={draft.description} onChange={description => setDraft(value => ({ ...value, description }))} hint={choice?.detail} multiline/>
        {['certification', 'achievement', 'course'].includes(choice?.category || '') ? <Field label="Credential ID" value={draft.credential_id} onChange={credential_id => setDraft(value => ({ ...value, credential_id }))}/> : null}
        {['certification', 'achievement', 'course', 'research', 'publication'].includes(choice?.category || '') ? <Field label={choice?.category === 'research' || choice?.category === 'publication' ? 'Publication link (HTTPS)' : 'Credential URL (HTTPS)'} value={draft.credential_url} onChange={credential_url => setDraft(value => ({ ...value, credential_url }))}/> : null}
        <Text style={styles.fieldLabel}>Visibility</Text><View style={styles.visibilityRow}>{(['private', 'public'] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: draft.visibility === value }} onPress={() => setDraft(current => ({ ...current, visibility: value }))} style={[styles.visibilityChip, draft.visibility === value && styles.visibilityChipActive]}><Text style={[styles.filterText, draft.visibility === value && styles.filterTextActive]}>{value === 'private' ? 'Private' : 'Public'}</Text></Pressable>)}</View>
        <Text style={styles.fieldHint}>Public experiences are visible to other accounts. Choose Private to limit this entry to you.</Text>
        {editing?.attachments.filter(file => !removedAttachmentIds.includes(file.id)).map(file => <AttachmentPreview key={file.id} name={file.original_filename || 'Attached file'} size={file.file_size_bytes} mime={file.mime_type} canRemove={writesEnabled} onRemove={() => setRemovedAttachmentIds(current => [...current, file.id])}/>)}
        {files.map((file, index) => <SelectedFilePreview key={`${file.asset.uri}:${index}`} file={file} onRemove={() => setFiles(current => current.filter((_, currentIndex) => currentIndex !== index))}/>)}
        <View style={styles.attachmentActions}>
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void pickPhoto()} style={styles.pickButton}><Ionicons name="images-outline" size={17} color={Colors.primary}/><Text style={styles.pickText}>Add photo</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void pickFiles()} style={styles.pickButton}><Ionicons name="attach-outline" size={17} color={Colors.primary}/><Text style={styles.pickText}>Add file</Text></Pressable>
        </View>
        <Text style={styles.fileLimit}>PDF, JPEG, PNG or WebP. Maximum 10 MB per file. Files remain private to you.</Text>
        {!writesEnabled ? <Text style={styles.blocker}>Save and upload are disabled on this backend. Selected files remain on this device and will not be uploaded.</Text> : null}
        {formError ? <Text accessibilityRole="alert" style={styles.formError}>{formError}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: saving || !writesEnabled }} disabled={saving || !writesEnabled} onPress={() => void save()} style={[styles.saveButton, (saving || !writesEnabled) && styles.disabled]}>{saving ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.saveText}>{writesEnabled ? (editing ? 'Save changes' : 'Save experience') : 'Saving disabled'}</Text>}</Pressable>
      </ScrollView></View></View>
    </Modal>

    <Modal visible={Boolean(details)} transparent animationType="slide" onRequestClose={() => setDetails(null)}>
      {details ? <View style={styles.scrim}><View {...getModalAccessibilityProps()} style={[styles.sheet, styles.detailSheet]}><ScrollView><View style={styles.sheetHead}><Text style={styles.sheetTitle}>Experience details</Text><Pressable accessibilityRole="button" accessibilityLabel="Close details" onPress={() => setDetails(null)} style={styles.close}><Ionicons name="close" size={21} color={Colors.textSecondary}/></Pressable></View>
        <Text style={styles.categoryLabel}>{categoryChoice(details.category).label.toUpperCase()}</Text><Text style={styles.detailTitle}>{details.title}</Text>
        {details.organization ? <Text style={styles.detailMeta}>{details.organization}</Text> : null}{dateLabel(details.start_date, details.end_date) ? <Text style={styles.detailMeta}>{dateLabel(details.start_date, details.end_date)}</Text> : null}{details.role_title ? <Text style={styles.detailMeta}>{details.role_title}</Text> : null}{details.verification_status === 'self_reported' ? <Text style={styles.selfReported}>Student submitted · not independently verified</Text> : null}{details.description ? <Text style={styles.detailDescription}>{details.description}</Text> : null}
        {details.credential_id ? <Text style={styles.detailMeta}>Credential ID: {details.credential_id}</Text> : null}
        {details.credential_url && /^https:\/\//i.test(details.credential_url) ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(details.credential_url!)} style={styles.linkButton}><Text style={styles.linkText}>Open credential</Text><Ionicons name="open-outline" size={16} color={Colors.primary}/></Pressable> : null}
        {details.attachments.map(attachment => <Pressable key={attachment.id} accessibilityRole="button" onPress={() => void openAttachment(details, attachment)} style={styles.attachment}><Ionicons name={attachment.mime_type.startsWith('image/') ? 'image-outline' : 'document-text-outline'} size={18} color={Colors.primary}/><Text style={styles.attachmentName}>{attachment.original_filename || 'Attachment'} · {fileSize(attachment.file_size_bytes)}</Text><Ionicons name="open-outline" size={15} color={Colors.textMuted}/></Pressable>)}
        {owner && uuidPattern.test(details.id) ? <View style={styles.ownerActions}><Pressable accessibilityRole="button" accessibilityState={{ disabled: !writesEnabled }} disabled={!writesEnabled} onPress={() => openEdit(details)} style={[styles.ownerAction, !writesEnabled && styles.disabled]}><Text style={styles.ownerActionText}>Edit</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ disabled: !writesEnabled }} disabled={!writesEnabled} onPress={() => removeExperience(details)} style={[styles.ownerAction, !writesEnabled && styles.disabled]}><Text style={styles.deleteText}>Delete</Text></Pressable></View> : null}
      </ScrollView></View></View> : null}
    </Modal>
  </View>;
}

function ExperienceCard({ item, owner, writesEnabled, onOpen, onEdit, onDelete }: { item: ExperienceItem; owner: boolean; writesEnabled: boolean; onOpen: () => void; onEdit: () => void; onDelete: () => void }) {
  return <View style={styles.card}>
    <View style={styles.cardHead}><View style={styles.categoryBadge}><View style={styles.categoryDot}/><Text style={styles.categoryText}>{categoryChoice(item.category).label}</Text></View>{owner ? <Text style={styles.visibility}>{item.visibility === 'public' ? 'Public' : 'Private'}</Text> : null}</View>
    <Text style={styles.cardTitle}>{item.title}</Text>
    {item.organization ? <Text style={styles.cardOrganization}>{item.organization}</Text> : null}
    {dateLabel(item.start_date, item.end_date) ? <Text style={styles.cardDate}>{dateLabel(item.start_date, item.end_date)}</Text> : null}
    {item.role_title ? <Text style={styles.cardRole}>{item.role_title}</Text> : null}
    <Text style={styles.selfReported}>{item.verification_status === 'verified' ? 'Verified' : 'Student submitted · not independently verified'}</Text>
    {item.description ? <Text style={styles.cardDescription} numberOfLines={3}>{item.description}</Text> : null}
    {item.credential_url && /^https:\/\//i.test(item.credential_url) ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(item.credential_url!)} style={styles.credentialLink}><Text style={styles.linkText}>Open credential</Text><Ionicons name="open-outline" size={14} color={Colors.primary}/></Pressable> : null}
    {item.attachments[0] ? <View style={styles.cardFile}>{item.attachments[0].preview_url ? <Image source={{ uri: item.attachments[0].preview_url }} accessibilityLabel={item.attachments[0].original_filename || 'Experience photo'} style={styles.cardThumbnail}/> : <Ionicons name={item.attachments[0].mime_type.startsWith('image/') ? 'image-outline' : 'document-text-outline'} size={17} color={Colors.primary}/>}<Text style={styles.fileName} numberOfLines={1}>{item.attachments[0].original_filename || 'Attached file'}</Text></View> : null}
    <View style={styles.cardActions}><Pressable accessibilityRole="button" onPress={onOpen} style={styles.viewButton}><Text style={styles.viewText}>View details</Text><Ionicons name="arrow-forward" size={15} color={Colors.primary}/></Pressable>{owner && item.verification_status !== 'verified' && uuidPattern.test(item.id) ? <View style={styles.cardOwnerActions}><Pressable accessibilityRole="button" accessibilityState={{ disabled: !writesEnabled }} disabled={!writesEnabled} onPress={onEdit} style={[styles.smallAction, !writesEnabled && styles.disabled]}><Text style={styles.smallActionText}>Edit</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ disabled: !writesEnabled }} disabled={!writesEnabled} onPress={onDelete} style={[styles.smallAction, !writesEnabled && styles.disabled]}><Text style={styles.deleteText}>Delete</Text></Pressable></View> : null}</View>
  </View>;
}

function SelectedFilePreview({ file, onRemove }: { file: SelectedFile; onRemove: () => void }) {
  const isImage = file.mime.startsWith('image/');
  return <View style={styles.filePreview}>{isImage ? <Image source={{ uri: file.asset.uri }} style={styles.thumbnail}/> : <View style={styles.fileIcon}><Ionicons name="document-text-outline" size={20} color={Colors.primary}/></View>}<View style={styles.fileCopy}><Text style={styles.fileName} numberOfLines={1}>{file.asset.name}</Text><Text style={styles.fileMeta}>{fileSize(file.size)} · {file.uploaded ? 'Uploaded; awaiting confirmation' : 'Ready to upload'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${file.asset.name}`} onPress={onRemove} style={styles.removeFile}><Ionicons name="close" size={18} color={Colors.textSecondary}/></Pressable></View>;
}

function AttachmentPreview({ name, size, mime, canRemove, onRemove }: { name: string; size: number; mime: string; canRemove: boolean; onRemove: () => void }) {
  return <View style={styles.filePreview}><View style={styles.fileIcon}><Ionicons name={mime.startsWith('image/') ? 'image-outline' : 'document-text-outline'} size={20} color={Colors.primary}/></View><View style={styles.fileCopy}><Text style={styles.fileName} numberOfLines={1}>{name}</Text><Text style={styles.fileMeta}>{fileSize(size)} · Attached</Text></View><Pressable accessibilityRole="button" accessibilityState={{ disabled: !canRemove }} disabled={!canRemove} accessibilityLabel={`Remove ${name}`} onPress={onRemove} style={[styles.removeFile, !canRemove && styles.disabled]}><Ionicons name="close" size={18} color={Colors.textSecondary}/></Pressable></View>;
}

function Field({ label, value, onChange, hint, multiline, required }: { label: string; value: string; onChange: (value: string) => void; hint?: string; multiline?: boolean; required?: boolean }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}{required ? ' *' : ''}</Text>{hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}<TextInput accessibilityLabel={label} value={value} onChangeText={onChange} multiline={multiline} placeholder={hint || `Enter ${label.toLowerCase()}`} placeholderTextColor={Colors.textSubtle} style={[styles.input, multiline && styles.multiline]}/></View>;
}

const styles = StyleSheet.create({
  root: { width: '100%', maxWidth: 940, alignSelf: 'center', gap: 12, paddingTop: 12, paddingBottom: 24 },
  pageHead: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, pageCopy: { flex: 1, gap: 3 }, pageTitle: { ...TextStyles.title2, color: Colors.textPrimary }, subtitle: { color: Colors.textMuted, fontSize: 12 },
  addButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 15, borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, addText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  successNotice: { color: Colors.success, fontSize: 12, lineHeight: 18, padding: 11, borderRadius: 11, backgroundColor: Colors.successSubtle },
  readOnlyNotice: { color: Colors.warning, fontSize: 11, lineHeight: 16, padding: 11, borderRadius: 11, backgroundColor: Colors.warningSubtle }, blocker: { color: Colors.warning, fontSize: 11, lineHeight: 17, marginTop: 12, padding: 11, borderRadius: 9, backgroundColor: Colors.warningSubtle },
  filters: { alignItems: 'center', gap: 7, paddingVertical: 2, paddingRight: 10 }, filterChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 22, backgroundColor: Colors.surface }, filterChipActive: { borderWidth: 1, borderColor: Colors.primary, backgroundColor: Colors.primarySubtle }, filterText: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.semiBold }, filterTextActive: { color: Colors.primary }, moreChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: Colors.border },
  loading: { marginVertical: 28 }, errorCard: { gap: 8, padding: 14, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface }, errorText: { color: Colors.warning, fontSize: 12, lineHeight: 18 }, retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 8 }, retryText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  empty: { alignItems: 'center', gap: 9, paddingHorizontal: 22, paddingVertical: 38, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface }, emptyIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Colors.primarySubtle }, emptyTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold, textAlign: 'center' }, emptyText: { maxWidth: 420, color: Colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center' }, emptyAction: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, paddingHorizontal: 14, borderRadius: 11, backgroundColor: Colors.primary },
  card: { gap: 8, padding: 16, borderWidth: 1, borderColor: Colors.border, borderRadius: 15, backgroundColor: Colors.surface }, cardHead: { minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, categoryBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: Colors.primarySubtle }, categoryDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.primary }, categoryText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }, visibility: { color: Colors.textMuted, fontSize: 11 }, cardTitle: { color: Colors.textPrimary, fontSize: 17, lineHeight: 22, fontWeight: Typography.bold }, cardOrganization: { color: Colors.textSecondary, fontSize: 13 }, cardDate: { color: Colors.textMuted, fontSize: 11 }, cardRole: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, selfReported: { color: Colors.textMuted, fontSize: 11, marginTop: 5 }, cardDescription: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 },
  cardFile: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 8 }, cardThumbnail: { width: 52, height: 40, borderRadius: 6, backgroundColor: Colors.background }, fileName: { flex: 1, color: Colors.textSecondary, fontSize: 11 }, cardActions: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }, viewButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 }, viewText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, cardOwnerActions: { flexDirection: 'row', gap: 6 }, smallAction: { minHeight: 44, minWidth: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }, smallActionText: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.semiBold }, deleteText: { color: Colors.warning, fontSize: 11, fontWeight: Typography.semiBold },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, sheet: { width: '100%', maxWidth: 680, maxHeight: '86%', alignSelf: 'center', padding: 18, paddingBottom: 30, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surfaceElevated }, formSheet: { maxHeight: '94%' }, detailSheet: { maxHeight: '86%' }, sheetHead: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }, sheetTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, sheetSubtitle: { color: Colors.textMuted, fontSize: 11, marginTop: 3 }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, categoryOption: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 7, borderTopWidth: 1, borderTopColor: Colors.border }, categoryMark: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.primarySubtle }, optionText: { flex: 1, color: Colors.textPrimary, fontSize: 13 }, field: { gap: 5, marginTop: 12 }, fieldLabel: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.semiBold }, fieldHint: { color: Colors.textMuted, fontSize: 11, lineHeight: 15 }, input: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface }, multiline: { minHeight: 108, textAlignVertical: 'top' }, visibilityRow: { flexDirection: 'row', gap: 8, marginTop: 6 }, visibilityChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: Colors.border, borderRadius: 20 }, visibilityChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySubtle },
  attachmentActions: { flexDirection: 'row', gap: 8, marginTop: 16 }, pickButton: { minHeight: 46, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface }, pickText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, fileLimit: { color: Colors.textMuted, fontSize: 11, lineHeight: 15, marginTop: 6 }, filePreview: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, paddingHorizontal: 8, borderRadius: 10, backgroundColor: Colors.surface }, thumbnail: { width: 42, height: 42, borderRadius: 7, backgroundColor: Colors.background }, fileIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: Colors.primarySubtle }, fileCopy: { flex: 1, gap: 3 }, fileMeta: { color: Colors.textMuted, fontSize: 11 }, removeFile: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, formError: { color: Colors.warning, fontSize: 11, lineHeight: 17, marginTop: 10 }, saveButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 14, borderRadius: 11, backgroundColor: Colors.primary }, saveText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, disabled: { opacity: 0.55 },
  credentialLink: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5 }, linkButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }, linkText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, categoryLabel: { color: Colors.primary, fontSize: 11, fontWeight: Typography.bold, letterSpacing: 1 }, detailTitle: { color: Colors.textPrimary, fontSize: 24, lineHeight: 28, fontWeight: Typography.bold, marginTop: 6 }, detailMeta: { color: Colors.textSecondary, fontSize: 12, lineHeight: 18, marginTop: 4 }, detailDescription: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20, marginTop: 12 }, attachment: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderTopColor: Colors.border }, attachmentName: { flex: 1, color: Colors.textSecondary, fontSize: 12 }, ownerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15, paddingTop: 9, borderTopWidth: 1, borderTopColor: Colors.border }, ownerAction: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.surface }, ownerActionText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold },
});
