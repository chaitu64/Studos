import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { fetchResource, getStudyResourceByDriveId, ResourceInput, sanitizeResourceDatabaseError, updateStudyResource } from '@/services/resourceApi';
import { normalizeDriveUrl } from '@/services/shared/storage/driveUrl';
import { normalizeResourceLinkUrl } from '@/services/studyResourceLinkValidation';
import { notifyStudyResourceChanged } from '@/services/shared/events/studyResourceEvents';
import { StudyResource, StudyResourceType, UserProfile } from '@/types/index';
import { useApp } from '@/context/AppContext';
import { getStudentProfile } from '@/services/shared/profiles/profileService';
import { resourceReaderRoute } from '@/navigation/resourceReader';
import { STUDY_RESOURCE_CATEGORIES } from '@/utils/studyResourceCategories';
import { VisibilitySelector, type ContentVisibility } from '@/components/ui/VisibilitySelector';
import { FormSkeleton } from '@/components/ui/Skeleton';
import { v2AcademicResourceRepository } from '@/services/v2/academic/v2AcademicResourceRepository';
import { toV2AcademicResource } from '@/services/v2/academic/v2AcademicResourceAdapter';
import { v2AcademicResourceWriteRepository } from '@/services/v2/academic/v2AcademicResourceWriteRepository';
import { runSingleFlight } from '@/services/v2/services/submissionGuard.mjs';
import { appAlert } from '@/utils/appAlert';
import { formatAcademicInfo } from '@/utils/academicDisplay';

const semesters = ['1', '2', '3', '4', '5', '6', '7', '8'];
type AcademicDetails = { college: string; degree: string; study_year: string };
const emptyAcademic: AcademicDetails = { college: '', degree: '', study_year: '' };
const cleanAcademic = (profile: UserProfile): AcademicDetails => ({
  college: profile.college?.trim() || '',
  degree: profile.branch?.trim() || profile.degree?.trim() || '',
  study_year: profile.studyYear?.trim() || '',
});
const resourceErrorMessage = (cause: unknown): string => {
  const error = cause as { code?: string; message?: string } | null;
  switch (error?.code) {
    case '23505': return 'PDF already shared.';
    case '42501': return 'Supabase denied this V2 resource operation. Confirm the authenticated RPC grant and authorization policy; no legacy-table fallback was attempted.';
    default: {
      const safe = sanitizeResourceDatabaseError(error);
      return [safe.message || 'Could not save this PDF. Check your connection and try again.', safe.code && `Supabase ${safe.code}`].filter(Boolean).join(' · ');
    }
  }
};

export default function ShareResourceScreen() {
  const { user, refreshAll } = useApp();
  const { id, source: routeSource } = useLocalSearchParams<{ id?: string; source?: string | string[] }>();
  const source = Array.isArray(routeSource) ? routeSource[0] : routeSource;
  const v2Mode = source === 'v2' || (!id && source !== 'legacy');
  const [academic, setAcademic] = useState<AcademicDetails>(emptyAcademic);
  const [academicDraft, setAcademicDraft] = useState<AcademicDetails>(emptyAcademic);
  const [academicEditorOpen, setAcademicEditorOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(Boolean(user.id));
  const [profileError, setProfileError] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<StudyResourceType | null>(null);
  const [semester, setSemester] = useState('');
  const [semesterOpen, setSemesterOpen] = useState(false);
  const [youtubeLink, setYoutubeLink] = useState('');
  const [chatgptLink, setChatgptLink] = useState('');
  const [visibility, setVisibility] = useState<ContentVisibility>('public');
  const [relatedLinksExpanded, setRelatedLinksExpanded] = useState(false);
  const [duplicateState, setDuplicateState] = useState<'idle' | 'checking' | 'available' | 'duplicate' | 'error'>('idle');
  const [duplicateResource, setDuplicateResource] = useState<StudyResource | null>(null);
  const [busy, setBusy] = useState(false);
  const resourceSubmitPromise = React.useRef<Promise<void> | null>(null);
  const [loadingResource, setLoadingResource] = useState(Boolean(id));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user.id) return;
    let active = true;
    void getStudentProfile(user.id, user).then((profile) => {
      if (active) { setAcademic(cleanAcademic(profile)); setProfileError(''); }
    }).catch((cause) => {
      if (active) setProfileError(cause instanceof Error ? cause.message : 'Could not load your academic details.');
    }).finally(() => { if (active) setProfileLoading(false); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const loadResource = v2Mode
      ? v2AcademicResourceRepository.get(id).then((row) => row ? toV2AcademicResource(row) : null)
      : fetchResource(id);
    void loadResource.then((resource: StudyResource | null) => {
      if (!active) return;
      if (!resource) throw new Error('This resource is unavailable to your account.');
      setDriveUrl(resource.pdfUrl || '');
      setTitle(resource.title || '');
      setSubject(resource.subject || '');
      setCategory(resource.type as StudyResourceType);
      setSemester(resource.semester || '');
      setYoutubeLink(resource.youtubeLink || ''); setChatgptLink(resource.chatgptLink || ''); setVisibility(resource.visibility || 'public');
      setRelatedLinksExpanded(Boolean(resource.youtubeLink || resource.chatgptLink));
      setAcademic((current) => ({
        college: resource.college || current.college,
        degree: resource.degree || current.degree,
        study_year: resource.studyYear || current.study_year,
      }));
    }).catch((cause) => setError(resourceErrorMessage(cause)))
      .finally(() => { if (active) setLoadingResource(false); });
    return () => { active = false; };
  }, [id, v2Mode]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (v2Mode || !driveUrl.trim()) { setDuplicateState('idle'); setDuplicateResource(null); return; }
      try { normalizeDriveUrl(driveUrl); }
      catch { if (active) { setDuplicateState('idle'); setDuplicateResource(null); } return; }
      setDuplicateState('checking');
      void getStudyResourceByDriveId(driveUrl, id).then((existing) => {
        if (active) { setDuplicateResource(existing); setDuplicateState(existing ? 'duplicate' : 'available'); }
      }).catch(() => { if (active) setDuplicateState('error'); });
    }, 450);
    return () => { active = false; clearTimeout(timer); };
  }, [driveUrl, id, v2Mode]);

  const applyAcademicEdit = () => {
    setAcademic({
      college: academicDraft.college.trim(),
      degree: academicDraft.degree.trim(),
      study_year: academicDraft.study_year.trim(),
    });
    setAcademicEditorOpen(false);
  };

  const submitOnce = async () => {
    if (busy) return;
    setError('');
    if (!driveUrl.trim() || !title.trim() || !category || !subject.trim()) {
      setError('Add a Drive URL, PDF title, category, and subject.');
      return;
    }
    let normalizedDriveUrl: string;
    try {
      const parsedDrive = normalizeDriveUrl(driveUrl);
      if (parsedDrive.kind !== 'file') throw new Error('Choose a Google Drive PDF file link, not a folder link.');
      normalizedDriveUrl = parsedDrive.url;
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Enter a valid Google Drive file URL.'); return; }
    try {
      if (youtubeLink.trim()) normalizeResourceLinkUrl('youtube', youtubeLink);
      if (chatgptLink.trim()) normalizeResourceLinkUrl('chatgpt', chatgptLink);
      if (academic.study_year) {
        const studyYear = Number(academic.study_year);
        if (!Number.isSafeInteger(studyYear) || studyYear < 1 || studyYear > 20) throw new Error('Study year must be a whole number between 1 and 20.');
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Check the academic details and related links.'); return; }

    setBusy(true);
    try {
      if (!v2Mode) {
        const duplicate = await getStudyResourceByDriveId(normalizedDriveUrl, id);
        if (duplicate) { setDuplicateResource(duplicate); setDuplicateState('duplicate'); return; }
      }
      const input: ResourceInput = {
        title: title.trim(),
        category,
        subject: subject.trim(),
        drive_url: normalizedDriveUrl,
        college: academic.college,
        degree: academic.degree,
        study_year: academic.study_year,
        semester: semester || undefined,
        youtube_link: youtubeLink.trim() || null,
        chatgpt_link: chatgptLink.trim() || null,
        visibility,
      };
      let savedId: string;
      if (id && v2Mode) {
        await v2AcademicResourceWriteRepository.updateResource(id, {
          title: input.title, description: '', subject: input.subject, resourceType: input.category,
          semester: input.semester || undefined, studyYear: input.study_year ? Number(input.study_year) : undefined,
          degree: input.degree || undefined, driveUrl: input.drive_url, youtubeLink: input.youtube_link || undefined,
          chatgptLink: input.chatgpt_link || undefined, visibility: input.visibility,
        });
        savedId = id;
      } else if (id) {
        const saved = await updateStudyResource(id, input);
        savedId = saved.id;
      } else {
        savedId = await v2AcademicResourceWriteRepository.createResource({
          title: input.title, subject: input.subject, resourceType: input.category,
          semester: input.semester || undefined, studyYear: input.study_year ? Number(input.study_year) : undefined,
          degree: input.degree || undefined, driveUrl: input.drive_url, youtubeLink: input.youtube_link || undefined,
          chatgptLink: input.chatgpt_link || undefined, visibility: input.visibility,
        });
      }
      notifyStudyResourceChanged();
      try { await refreshAll(); } catch (refreshError) { if (__DEV__) console.warn('[Study Hub] App refresh after resource save failed.', { operation: 'refresh', code: (refreshError as any)?.code || 'unknown' }); }
      setDriveUrl(''); setTitle(''); setSubject(''); setCategory(null); setSemester(''); setYoutubeLink(''); setChatgptLink('');
      if (id) { appAlert('PDF updated', 'Your Study Hub entry was updated.'); safeBack(); }
      else router.replace({ pathname: '/academic-library', params: { sharedResource: savedId } } as never);
    } catch (cause) {
      if (!v2Mode && (cause as { code?: string })?.code === '23505') {
        try {
          const duplicate = await getStudyResourceByDriveId(normalizedDriveUrl);
          if (duplicate) { setDuplicateResource(duplicate); setDuplicateState('duplicate'); return; }
        } catch { /* Keep the database conflict as the useful fallback message. */ }
      }
      setError(resourceErrorMessage(cause));
    } finally { setBusy(false); }
  };
  const submit = () => runSingleFlight(resourceSubmitPromise, submitOnce);

  if (profileLoading || loadingResource) return <SafeAreaView style={styles.safe}><FormSkeleton rows={5} /></SafeAreaView>;

  const academicSummary = formatAcademicInfo({ college: academic.college, degree: academic.degree, studyYear: academic.study_year }, { includeBranch: false, includeGradYear: false });
  const semesterOptions = semester && !semesters.includes(semester) ? [semester, ...semesters] : semesters;
  return <SafeAreaView style={styles.safe} edges={['bottom']}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>Drive link *</Text>
        <View style={styles.urlField}>
          <Ionicons name="clipboard-outline" size={17} color={COLORS.muted} accessible={false} />
          <TextInput
            accessibilityLabel="Google Drive shareable link"
            value={driveUrl}
            onChangeText={(value) => { setDriveUrl(value); setDuplicateState('idle'); setDuplicateResource(null); }}
            onBlur={() => { try { setDriveUrl(normalizeDriveUrl(driveUrl).url); } catch { /* Keep invalid input visible for correction. */ } }}
            placeholder="https://drive.google.com/file/d/..."
            placeholderTextColor={COLORS.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={styles.urlInput}
          />
        </View>
        {visibility === 'public' ? <Text style={styles.hint}>For classmates to open a public listing, make sure the PDF&apos;s Google Drive sharing settings allow them to view it.</Text> : null}
        {duplicateState === 'checking' ? <View accessibilityRole="text" accessibilityLiveRegion="polite" style={styles.checkingRow}><ActivityIndicator size="small" color={COLORS.accent}/><Text style={styles.hint}>Checking resource availability…</Text></View> : null}
        {duplicateState === 'available' ? <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={styles.validText}>Drive PDF link is ready.</Text> : null}
        {duplicateState === 'duplicate' ? <View accessibilityRole="text" accessibilityLiveRegion="polite" style={styles.duplicateRow}><Text style={styles.duplicateText}>This PDF is already listed.</Text>{duplicateResource ? <Pressable accessibilityRole="button" onPress={() => router.replace(resourceReaderRoute(duplicateResource))} style={styles.viewDuplicate}><Text style={styles.viewDuplicateText}>View PDF</Text></Pressable> : null}</View> : null}
        {duplicateState === 'error' ? <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={styles.hint}>Could not verify duplicates. A final check runs when you share.</Text> : null}

        <Text style={styles.label}>Title *</Text>
        <TextInput accessibilityLabel="PDF title" value={title} onChangeText={setTitle} maxLength={200} placeholder="PDF title" placeholderTextColor={COLORS.placeholder} style={styles.input}/>

        <Text style={styles.label}>Category *</Text>
        <View style={styles.chips}>{STUDY_RESOURCE_CATEGORIES.filter((item) => item.value !== 'all').map((item) => <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: category === item.value }} onPress={() => setCategory(item.value as StudyResourceType)} style={[styles.chip, category === item.value && styles.chipSelected]}><Text style={[styles.chipText, category === item.value && styles.chipTextSelected]}>{item.label}</Text></Pressable>)}</View>

        <Text style={styles.label}>Subject *</Text>
        <TextInput accessibilityLabel="Subject" value={subject} onChangeText={setSubject} placeholder="e.g. Data structures" placeholderTextColor={COLORS.placeholder} style={styles.input}/>

        <View style={styles.semesterHeading}><Text style={styles.label}>Semester</Text><Text style={styles.optional}>Optional</Text></View>
        <View style={styles.semesterSelect}>
          <Pressable accessibilityRole="button" accessibilityLabel={semester ? `Semester ${semester}` : 'Choose semester, optional'} accessibilityState={{ expanded: semesterOpen }} onPress={() => setSemesterOpen(true)} style={styles.semesterChoose}>
            <Text style={[styles.semesterValue, !semester && styles.semesterPlaceholder]}>{semester ? `Semester ${semester}` : 'Select semester'}</Text>
            <Ionicons name="chevron-down" size={16} color={COLORS.muted}/>
          </Pressable>
          {semester ? <Pressable accessibilityRole="button" accessibilityLabel="Clear semester" hitSlop={6} onPress={() => setSemester('')} style={styles.clearSemesterButton}><Ionicons name="close-circle" size={18} color={COLORS.muted}/></Pressable> : null}
        </View>

        <View style={styles.relatedLinksEdit}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: relatedLinksExpanded }} onPress={() => setRelatedLinksExpanded((value) => !value)} style={styles.relatedHeading}>
            <View style={styles.relatedTitleWrap}><Text style={styles.relatedTitle}>Add learning links (optional)</Text><Text style={styles.optional}>YouTube and public ChatGPT links</Text></View>
            <Ionicons name={relatedLinksExpanded ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.muted}/>
          </Pressable>
          {relatedLinksExpanded ? <>
            <Text style={styles.label}>YouTube</Text>
            <TextInput accessibilityLabel="YouTube related link" value={youtubeLink} onChangeText={setYoutubeLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://youtube.com/watch?..." placeholderTextColor={COLORS.placeholder} style={styles.input}/>
            <Text style={styles.label}>ChatGPT</Text>
            <TextInput accessibilityLabel="ChatGPT shared conversation link" value={chatgptLink} onChangeText={setChatgptLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://chatgpt.com/share/..." placeholderTextColor={COLORS.placeholder} style={styles.input}/>
          </> : null}
        </View>

        <View style={styles.academicCard}>
          <View style={styles.academicCopy}><Text style={styles.academicTitle}>Academic details for this PDF</Text><Text style={styles.academicSummary} numberOfLines={2}>{academicSummary || 'Values come from your profile; edit them for this PDF only.'}</Text>{academicSummary ? <Text style={styles.academicHint}>Defaults from your profile · PDF-specific</Text> : null}</View>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit academic details" onPress={() => { setAcademicDraft(academic); setAcademicEditorOpen(true); }} style={styles.editAction}><Ionicons name="create-outline" size={17} color={COLORS.accent}/></Pressable>
        </View>

        {profileError ? <Text accessibilityRole="alert" style={styles.error}>{profileError}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Text style={styles.rightsNotice}>By sharing, you confirm you have permission to distribute this material.</Text>
        <VisibilitySelector compactSegmented value={visibility} onChange={setVisibility} />
        <Pressable accessibilityRole="button" disabled={busy || duplicateState === 'duplicate'} onPress={() => void submit()} style={[styles.submit, (busy || duplicateState === 'duplicate') && styles.disabled]}>{busy ? <ActivityIndicator color={COLORS.white}/> : <Text style={styles.submitText}>{id ? 'Save PDF' : 'Share PDF'}</Text>}</Pressable>
      </ScrollView>
    </KeyboardAvoidingView>

    <Modal visible={academicEditorOpen} transparent animationType="slide" onRequestClose={() => setAcademicEditorOpen(false)}>
      <View style={styles.scrim}><Pressable accessibilityRole="button" accessibilityLabel="Close academic details" style={StyleSheet.absoluteFill} onPress={() => setAcademicEditorOpen(false)}/>
        <View style={styles.sheet}><View style={styles.handle}/><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Academic details</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setAcademicEditorOpen(false)}><Ionicons name="close" size={21} color={COLORS.muted}/></Pressable></View>
          <Text style={styles.label}>College or university</Text><TextInput value={academicDraft.college} onChangeText={(value) => setAcademicDraft((current) => ({ ...current, college: value }))} placeholder="College or university" placeholderTextColor={COLORS.placeholder} style={styles.input}/>
          <Text style={styles.label}>Branch</Text><TextInput value={academicDraft.degree} onChangeText={(value) => setAcademicDraft((current) => ({ ...current, degree: value }))} placeholder="Branch or program" placeholderTextColor={COLORS.placeholder} style={styles.input}/>
          <Text style={styles.label}>Study year</Text><TextInput value={academicDraft.study_year} onChangeText={(value) => setAcademicDraft((current) => ({ ...current, study_year: value.replace(/[^0-9]/g, '') }))} keyboardType="number-pad" placeholder="Study year" placeholderTextColor={COLORS.placeholder} style={styles.input}/>
          <Pressable accessibilityRole="button" onPress={applyAcademicEdit} style={styles.saveAcademic}><Text style={styles.submitText}>Save details</Text></Pressable>
        </View>
      </View>
    </Modal>
    <Modal visible={semesterOpen} transparent animationType="fade" onRequestClose={() => setSemesterOpen(false)}>
      <View style={styles.semesterScrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close semester selector" onPress={() => setSemesterOpen(false)} style={StyleSheet.absoluteFill}/>
        <View style={styles.semesterPanel}><Text style={styles.semesterTitle}>Semester</Text><View style={styles.semesterOptions}>{semesterOptions.map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: semester === value }} onPress={() => { setSemester(value); setSemesterOpen(false); }} style={[styles.semesterOption, semester === value && styles.chipSelected]}><Text style={[styles.chipText, semester === value && styles.chipTextSelected]} numberOfLines={1}>{value}</Text></Pressable>)}</View><Pressable accessibilityRole="button" onPress={() => { setSemester(''); setSemesterOpen(false); }}><Text style={styles.clearSemester}>Clear semester</Text></Pressable></View>
      </View>
    </Modal>
  </SafeAreaView>;
}

const COLORS = { background: Colors.background, surface: Colors.card, border: Colors.border, accent: Colors.primary, white: Colors.white, text: Colors.textPrimary, secondary: Colors.textSecondary, muted: Colors.textMuted, placeholder: Colors.textSubtle, hint: Colors.textMuted, error: Colors.error };
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background }, flex: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 22 },
  label: { color: COLORS.text, fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 5 },
  urlField: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 11, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, backgroundColor: COLORS.surface },
  urlInput: { flex: 1, minWidth: 0, minHeight: 40, color: COLORS.white, fontSize: 13, paddingVertical: 8, outlineStyle: 'none' as any },
  input: { minHeight: 41, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, color: COLORS.white, paddingHorizontal: 11, paddingVertical: 8, fontSize: 13, outlineStyle: 'none' as any },
  hint: { color: COLORS.hint, fontSize: 11, marginTop: 5 }, validText: { color: '#8FB59A', fontSize: 11, lineHeight: 16, marginTop: 5 }, error: { color: COLORS.error, fontSize: 12, lineHeight: 18, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 17, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  chipSelected: { borderColor: Colors.primaryBorder, backgroundColor: Colors.primarySubtle },
  chipText: { color: COLORS.secondary, fontSize: 11, fontWeight: '600' }, chipTextSelected: { color: COLORS.accent },
  semesterHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, optional: { color: COLORS.hint, fontSize: 11, marginTop: 5 },
  semesterSelect: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, backgroundColor: COLORS.surface }, semesterChoose: { flex: 1, minWidth: 0, minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8 }, clearSemesterButton: { minWidth: 28, minHeight: 36, alignItems: 'center', justifyContent: 'center' }, semesterValue: { flex: 1, color: COLORS.text, fontSize: 12 }, semesterPlaceholder: { color: COLORS.muted },
  relatedLinksEdit: { marginTop: 12, padding: 11, borderWidth: 1, borderColor: COLORS.border, borderRadius: 11, backgroundColor: COLORS.surface }, relatedHeading: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, relatedTitleWrap: { flex: 1, minWidth: 0 }, relatedTitle: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  academicCard: { minHeight: 56, marginTop: 12, paddingHorizontal: 11, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderRadius: 11, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  academicCopy: { flex: 1, minWidth: 0, gap: 4 }, academicTitle: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  academicSummary: { color: COLORS.secondary, fontSize: 11, lineHeight: 15 }, academicHint: { color: COLORS.hint, fontSize: 11 }, editAction: { minHeight: 38, minWidth: 38, alignItems: 'center', justifyContent: 'center' },
  duplicateRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }, duplicateText: { color: COLORS.error, fontSize: 11, fontWeight: '600' }, viewDuplicate: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 8, backgroundColor: Colors.primarySubtle }, viewDuplicateText: { color: COLORS.accent, fontSize: 11, fontWeight: '700' },
      checkingRow: { minHeight: 27, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 3 },
  rightsNotice: { color: COLORS.hint, fontSize: 11, lineHeight: 15, marginTop: 11 },
  submit: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 11, backgroundColor: COLORS.accent, marginTop: 10 },
  submitText: { color: COLORS.white, fontSize: 14, fontWeight: '800' }, disabled: { opacity: 0.55 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0,0.66)' },
  sheet: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 11, paddingBottom: 28, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  handle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: COLORS.muted, marginBottom: 12 },
  sheetHeader: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sheetTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  saveAcademic: { minHeight: 46, justifyContent: 'center', alignItems: 'center', marginTop: 17, borderRadius: 11, backgroundColor: COLORS.accent },
  semesterScrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0, 0, 0,0.66)' }, semesterPanel: { width: '100%', maxWidth: 330, padding: 16, borderRadius: 16, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }, semesterTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginBottom: 12 }, semesterOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, semesterOption: { width: 58, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, backgroundColor: COLORS.background }, clearSemester: { color: COLORS.accent, fontSize: 12, fontWeight: '700', marginTop: 14, textAlign: 'center' },
});
