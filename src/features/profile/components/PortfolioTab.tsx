import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { BorderRadius, Colors, TextStyles, Typography } from '@/constants/theme';
import { SectionCardSkeleton } from '@/components/ui/Skeleton';
import { normalizeProfileUrl } from '@/data/profileOptions';
import { ProfileStatsTab } from '@/features/profile/components/stats/ProfileStatsTab';
import { ProfileTaxonomyPicker } from '@/features/profile/components/ProfileTaxonomyPicker';
import { GrabCadPortfolioSection } from '@/features/profile/components/GrabCadPortfolioSection';
import { githubPortfolioRepository } from '@/features/profile/services/githubPortfolioRepository';
import { grabcadPortfolioRepository } from '@/features/profile/services/grabcadPortfolioRepository';
import { createOwnerPortfolioProject, deleteOwnerPortfolioProject, readOwnerPortfolio, retryPortfolioRead, saveOwnerPortfolioBackgroundGoals, updateOwnerPortfolioDetails, updateOwnerPortfolioProject } from '@/features/profile/services/portfolioApi';
import { v2ProfileManagementRepository } from '@/services/v2/profile/v2ProfileManagementRepository';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { requireSupabase } from '@/services/shared/supabase';
import type { UserProfile } from '@/types';
import { appAlert } from '@/utils/appAlert';
import { formatAcademicInfo } from '../../../utils/academicDisplay';
import type { GitHubRepository } from '@/features/profile/services/githubPortfolioRepository';

type Details = { background: string | null; strengths: string[]; career_goals: string | null; career_interests: string[]; preferred_roles: string[]; cgpa: number | null; cgpa_scale: number; cgpa_public: boolean; education_notes: string | null };
type Project = { id: string; source_type?: string; github_repository_id?: number | null; github_repository_full_name?: string | null; title: string; summary: string | null; role_title: string | null; technologies: string[] | null; project_url: string | null; demo_url: string | null; visibility: string; position: number };
type EducationRecord = { id: string; institution_name: string; qualification: string; field_of_study: string; start_date: string | null; end_date: string | null; description: string; visibility: string };
type FormKind = 'background' | 'education' | 'project' | 'interests' | 'leadership';
type PortfolioSourceSelection = 'github' | 'grabcad' | 'both';
const empty: Details = { background: null, strengths: [], career_goals: null, career_interests: [], preferred_roles: [], cgpa: null, cgpa_scale: 10, cgpa_public: false, education_notes: null };
function normalizeGithubRepositoryUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const parts = url.pathname.split('/').filter(Boolean);
    return url.protocol === 'https:' && url.hostname.toLowerCase().replace(/^www\./, '') === 'github.com' && parts.length >= 2 && !url.username && !url.password && !url.search && !url.hash ? url.toString().replace(/\/$/, '') : null;
  } catch { return null; }
}
function normalizeProjectDemoUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return ['https:', 'http:'].includes(url.protocol) && url.hostname.includes('.') && !url.username && !url.password ? url.toString() : null;
  } catch { return null; }
}
const options: { kind: FormKind; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { kind: 'background', label: 'Background & Goals', icon: 'person-outline' }, { kind: 'education', label: 'Education & CGPA', icon: 'school-outline' },
  { kind: 'project', label: 'Featured Project', icon: 'code-slash-outline' }, { kind: 'interests', label: 'Career Interests', icon: 'compass-outline' },
];
function logPortfolioError(cause: unknown) {
  const error = cause as { code?: string; details?: string; hint?: string; status?: number; message?: string } | null;
  if (__DEV__) console.warn('[Profile portfolio] request failed', { message: error?.message || 'Unknown error', code: error?.code, status: error?.status, details: error?.details, hint: error?.hint });
}
function portfolioActionError(cause: unknown) {
  logPortfolioError(cause);
  const message = cause instanceof Error ? cause.message : '';
  return /^(Choose a PDF file\.|Resume must be 10 MB or smaller\.)$/.test(message) ? message : 'Please try again.';
}

export function PortfolioTab({ user, ownerId, profileUserId, mode = 'owner', onEditGithub, onEditProfile }: { user: UserProfile; ownerId?: string; profileUserId?: string; mode?: 'owner' | 'public'; onEditGithub?: () => void; onEditProfile?: () => void }) {
  const isOwner = mode === 'owner' && Boolean(ownerId);
  const [details, setDetails] = useState<Details>(empty); const [projects, setProjects] = useState<Project[]>([]);
  const [education, setEducation] = useState<EducationRecord[]>([]);
  const [publicPortfolioAvailable, setPublicPortfolioAvailable] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true); const [loadError, setLoadError] = useState(''); const [picker, setPicker] = useState(false); const [form, setForm] = useState<FormKind | null>(null); const [githubOpen, setGithubOpen] = useState(mode === 'public');
  const [educationEditor, setEducationEditor] = useState<EducationRecord | null | undefined>(undefined);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [portfolioSources, setPortfolioSources] = useState<PortfolioSourceSelection>('both');
  const [portfolioSourcesLoaded, setPortfolioSourcesLoaded] = useState(false);
  const [sourcesBusy, setSourcesBusy] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const resumeOwnerId = profileUserId || ownerId;
  const resumePath = resumeOwnerId ? `${resumeOwnerId}/profile-private/resume.pdf` : '';
  const load = useCallback(async () => {
    if (!isOwner && mode === 'public' && profileUserId) {
      setLoading(true); setLoadError(''); setResumeAvailable(false);
      try {
        try {
          const { data: resumeUrl, error: resumeError } = await requireSupabase().storage.from('studos-media').createSignedUrl(`${profileUserId}/profile-private/resume.pdf`, 120);
          if (resumeError) {
            logPortfolioError(resumeError);
            setResumeAvailable(false);
          } else {
            setResumeAvailable(Boolean(resumeUrl?.signedUrl));
          }
        } catch (resumeError) {
          logPortfolioError(resumeError);
          setResumeAvailable(false);
        }
        const data = await retryPortfolioRead('public portfolio', async () => {
          const result = await v2ReadRepository.schema().rpc('read_public_portfolio', { p_user_id: profileUserId });
          if (result.error) throw result.error;
          return result.data;
        });
        const portfolio = data && typeof data === 'object' ? data as { details?: Partial<Details>; projects?: Project[]; education?: EducationRecord[] } : null;
        setPublicPortfolioAvailable(Boolean(portfolio));
        if (!portfolio) { setDetails(empty); setProjects([]); setEducation([]); }
        else {
          setDetails({ ...empty, ...(portfolio.details || {}), cgpa: null, cgpa_scale: 10, cgpa_public: false, education_notes: null });
          setProjects(Array.isArray(portfolio.projects) ? portfolio.projects : []);
          setEducation(Array.isArray(portfolio.education) ? portfolio.education : []);
        }
      } catch (error) { logPortfolioError(error); setLoadError('Couldn’t load your portfolio. Please try again.'); }
      finally { setLoading(false); }
      return;
    }
    if (!isOwner) { setLoading(false); return; }
    setLoading(true); setLoadError('');
    try {
      const portfolio = await readOwnerPortfolio(ownerId!);
      setDetails({ ...empty, ...(portfolio.details || {}) }); setProjects(portfolio.projects);
      const educationRows = await retryPortfolioRead('education history', async () => {
        const result = await v2ReadRepository.schema().from('profile_education_history').select('*').eq('user_id', ownerId!).order('start_date', { ascending: false, nullsFirst: false });
        if (result.error) throw result.error;
        return result.data || [];
      });
      setEducation(educationRows);
      const { data: resumeRows, error: resumeError } = await requireSupabase().storage.from('studos-media').list(`${ownerId}/profile-private`, { search: 'resume.pdf', limit: 1 });
      if (resumeError) logPortfolioError(resumeError);
      setResumeAvailable((resumeRows || []).some(file => file.name === 'resume.pdf'));
    } catch (error) { logPortfolioError(error); setLoadError('Couldn’t load your portfolio. Please try again.'); }
    finally { setLoading(false); }
  }, [isOwner, mode, ownerId, profileUserId]);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  useEffect(() => {
    let active = true;
    if (!isOwner) return () => { active = false; };
    void v2ProfileManagementRepository.readPreferences().then((preferences) => {
      const selected = preferences.portfolio_sources;
      if (active && (selected === 'github' || selected === 'grabcad' || selected === 'both')) setPortfolioSources(selected);
      if (active) setPortfolioSourcesLoaded(true);
    }).catch(() => { if (active) { setSourceError('Portfolio display preferences could not be loaded.'); setPortfolioSourcesLoaded(true); } });
    return () => { active = false; };
  }, [isOwner, ownerId]);
  const choosePortfolioSources = async (selected: PortfolioSourceSelection) => {
    if (!isOwner || sourcesBusy || selected === portfolioSources) return;
    setSourcesBusy(true); setSourceError('');
    try {
      if (selected !== 'both') {
        if (selected !== 'github') await githubPortfolioRepository.publish(false);
        if (selected !== 'grabcad') await grabcadPortfolioRepository.publish(false);
      }
      const preferences = await v2ProfileManagementRepository.readPreferences();
      await v2ProfileManagementRepository.updatePreferences({ ...preferences, portfolio_sources: selected });
      setPortfolioSources(selected);
    } catch {
      setSourceError('Portfolio sources could not be updated. Please try again.');
    } finally { setSourcesBusy(false); }
  };
  const showGithub = !isOwner || portfolioSourcesLoaded && (portfolioSources === 'github' || portfolioSources === 'both');
  const showGrabCad = !isOwner || portfolioSourcesLoaded && (portfolioSources === 'grabcad' || portfolioSources === 'both');
  const hasBackground = Boolean(details.background || details.career_goals || details.strengths?.length);
  const roles = details.preferred_roles || [];
  const careerInterests = details.career_interests || [];
  const pickResume = async () => {
    try {
      if (!isOwner || !resumePath) throw new Error('Only the profile owner can upload a resume.');
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset || (!asset.name.toLowerCase().endsWith('.pdf') && asset.mimeType !== 'application/pdf')) throw new Error('Choose a PDF file.');
      if (asset.size && asset.size > 10 * 1024 * 1024) throw new Error('Resume must be 10 MB or smaller.');
      setResumeBusy(true);
      const file = await fetch(asset.uri).then(response => { if (!response.ok) throw new Error('The selected file could not be read.'); return response.blob(); });
      if (file.size > 10 * 1024 * 1024) throw new Error('Resume must be 10 MB or smaller.');
      const { error } = await requireSupabase().storage.from('studos-media').upload(resumePath, file, { contentType: 'application/pdf', upsert: true });
      if (error) throw error;
      setResumeAvailable(true);
      appAlert('Resume saved', 'Your resume is now available from your public profile.');
    } catch (cause) { appAlert('Resume not uploaded', portfolioActionError(cause)); }
    finally { setResumeBusy(false); }
  };
  const downloadResume = async () => {
    setResumeBusy(true);
    try {
      if (!resumePath) throw new Error('The resume owner could not be identified.');
      const { data, error } = await requireSupabase().storage.from('studos-media').createSignedUrl(resumePath, 120);
      if (error || !data?.signedUrl) throw error || new Error('A private download link could not be created.');
      await Linking.openURL(data.signedUrl);
    } catch (cause) { appAlert('Resume unavailable', portfolioActionError(cause)); }
    finally { setResumeBusy(false); }
  };
  const removeResume = () => appAlert('Remove resume?', 'This removes the resume from your public profile.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void (async () => {
      setResumeBusy(true);
      try { const { error } = await requireSupabase().storage.from('studos-media').remove([resumePath]); if (error) throw error; setResumeAvailable(false); }
      catch (cause) { appAlert('Resume not removed', portfolioActionError(cause)); }
      finally { setResumeBusy(false); }
    })(); } },
  ]);
  const saveEducation = async (record: Omit<EducationRecord, 'id' | 'visibility'>, id?: string) => {
    if (!ownerId) throw new Error('Your profile could not be verified.');
    const db = v2ReadRepository.schema();
    const values = { institution_name: record.institution_name.trim(), qualification: record.qualification.trim(), field_of_study: record.field_of_study.trim(), start_date: record.start_date || null, end_date: record.end_date || null, description: record.description.trim() };
    const result = id
      ? await db.from('profile_education_history').update(values).eq('id', id).eq('user_id', ownerId)
      : await db.from('profile_education_history').insert({ ...values, user_id: ownerId });
    if (result.error) throw result.error;
    setEducationEditor(undefined); void load();
  };
  const deleteEducation = async (id: string) => {
    try {
      const { error } = await v2ReadRepository.schema().from('profile_education_history').delete().eq('id', id).eq('user_id', ownerId!);
      if (error) throw error;
      await load();
    } catch (cause) {
      logPortfolioError(cause);
      appAlert('Could not remove education', 'Please try again.');
    }
  };
  const deleteProject = (project: Project) => appAlert('Remove project?', `Remove “${project.title}” from your portfolio?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void (async () => {
      try {
        await deleteOwnerPortfolioProject(ownerId!, project.id);
        void load();
      } catch (cause) { logPortfolioError(cause); appAlert('Project not removed', 'Couldn’t update your portfolio. Please try again.'); }
    })(); } },
  ]);

  if (!loading && !loadError && mode === 'public' && publicPortfolioAvailable === false && !resumeAvailable) return <View style={styles.root}><Text style={styles.muted}>This student has not shared a public portfolio.</Text></View>;

  return <View style={styles.root}>
    <View style={styles.pageHead}><View style={styles.pageCopy}><Text style={styles.pageTitle}>Portfolio</Text><Text style={styles.subtitle}>{isOwner ? 'Your background, work and career journey' : `${user.name}'s background, work and career journey`}</Text></View>{isOwner ? <Pressable accessibilityRole="button" onPress={() => setPicker(true)} style={styles.addButton}><Ionicons name="add" size={18} color={Colors.textOnPrimary}/><Text style={styles.addText}>Add</Text></Pressable> : null}</View>
    {isOwner ? <View style={styles.sourceSelector}><View style={styles.sourceSelectorHead}><Text style={styles.sourceSelectorTitle}>Portfolio sources</Text><Text style={styles.sourceSelectorHint}>Choose what appears here. Excluded sources are hidden publicly.</Text></View><View style={styles.sourceOptions}>{([['github', 'GitHub'], ['grabcad', 'GrabCAD'], ['both', 'Both']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: portfolioSources === value, disabled: sourcesBusy }} disabled={sourcesBusy} onPress={() => void choosePortfolioSources(value)} style={[styles.sourceOption, portfolioSources === value && styles.sourceOptionSelected]}><Text style={[styles.sourceOptionText, portfolioSources === value && styles.sourceOptionTextSelected]}>{label}</Text></Pressable>)}</View>{sourceError ? <Text accessibilityRole="alert" style={styles.sourceError}>{sourceError}</Text> : null}</View> : null}
    {loading ? <SectionCardSkeleton count={3} /> : null}
    {loadError ? <View accessibilityRole="alert" style={styles.loadError}><Text style={styles.notice}>{loadError}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={styles.actionText}>Retry</Text></Pressable></View> : null}

    {!loading && !loadError && isOwner ? <View style={styles.resumeRow}>
      <Ionicons name="document-text-outline" size={17} color={Colors.primary}/><Text style={styles.resumeRowLabel}>{resumeAvailable ? 'Public resume' : 'Add resume (PDF)'}</Text>
      {resumeAvailable ? <><Pressable accessibilityRole="button" disabled={resumeBusy} onPress={() => void pickResume()}><Text style={styles.actionText}>{resumeBusy ? 'Saving…' : 'Replace'}</Text></Pressable><Pressable accessibilityRole="button" disabled={resumeBusy} onPress={() => void downloadResume()}><Text style={styles.actionText}>Download</Text></Pressable><Pressable accessibilityRole="button" disabled={resumeBusy} onPress={removeResume}><Text style={styles.muted}>Remove</Text></Pressable></> : <Pressable accessibilityRole="button" disabled={resumeBusy} onPress={() => void pickResume()}><Text style={styles.actionText}>{resumeBusy ? 'Saving…' : 'Upload'}</Text></Pressable>}
    </View> : null}
    {!loading && mode === 'public' && resumeAvailable ? <View style={styles.resumeRow}>
      <Ionicons name="document-text-outline" size={17} color={Colors.primary}/><Text style={styles.resumeRowLabel}>Resume</Text>
      <Pressable accessibilityRole="button" disabled={resumeBusy} onPress={() => void downloadResume()}><Text style={styles.actionText}>{resumeBusy ? 'Opening...' : 'View resume'}</Text></Pressable>
    </View> : null}

    {!loading && !loadError && (isOwner || hasBackground) ? <Section title="Background & Goals" onEdit={isOwner && hasBackground ? () => setForm('background') : undefined}>
      {hasBackground ? <><Text style={styles.body}>{details.background}</Text>{details.strengths?.length ? <Chips values={details.strengths}/>: null}{details.career_goals ? <View style={styles.goal}><Text style={styles.label}>CAREER GOAL</Text><Text style={styles.body}>{details.career_goals}</Text></View> : null}</> : <Empty owner={isOwner} onAdd={() => setForm('background')} text="Add a short background, strengths and career goals."/>}
    </Section> : null}

    {!loading && !loadError && (isOwner || Boolean(user.degree || user.college || details.cgpa != null || details.education_notes || education.length)) ? <Section title="Education" onEdit={isOwner ? () => setForm('education') : undefined}>
      <Text style={styles.degree}>{formatAcademicInfo({ degree: user.degree, branch: user.branch }, { includeCollege: false, includeYear: false, includeGradYear: false }) || 'Degree not added'}</Text>
      <Text style={styles.muted}>{formatAcademicInfo({ college: user.college, studyYear: user.studyYear, gradYear: user.gradYear }, { includeDegree: false, includeBranch: false }) || 'College details not added'}</Text>
      {details.cgpa != null && (mode === 'owner' || details.cgpa_public) ? <Text style={styles.cgpa}>CGPA <Text style={styles.body}>{details.cgpa} / {details.cgpa_scale || 10}</Text></Text> : null}
      {details.education_notes ? <Text style={styles.body}>{details.education_notes}</Text> : null}
      {!user.degree && !user.college && details.cgpa == null ? <Empty owner={isOwner} onAdd={() => setForm('education')} text="Add optional CGPA and education notes."/> : null}
      {education.map(item => <View key={item.id} style={styles.educationRow}><View style={styles.educationCopy}><Text style={styles.degree}>{item.qualification}</Text><Text style={styles.muted}>{[item.institution_name, item.field_of_study, item.start_date, item.end_date].filter(Boolean).join(' · ')}</Text>{item.description ? <Text style={styles.body}>{item.description}</Text> : null}</View>{isOwner ? <View style={styles.recordActions}><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.qualification}`} onPress={() => setEducationEditor(item)}><Ionicons name="create-outline" size={18} color={Colors.textMuted}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.qualification}`} onPress={() => appAlert('Remove education?', 'This education record will be removed from your profile.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => void deleteEducation(item.id) }])}><Ionicons name="trash-outline" size={17} color={Colors.textMuted}/></Pressable></View> : null}</View>)}
      {isOwner ? <Pressable accessibilityRole="button" onPress={() => setEducationEditor(null)} style={styles.inlineAction}><Ionicons name="add-circle-outline" size={17} color={Colors.primary}/><Text style={styles.actionText}>Add education history</Text></Pressable> : null}
    </Section> : null}

    {!loading && !loadError && (isOwner || projects.length > 0) ? <Section title="Featured Projects" onEdit={isOwner ? () => setForm('project') : undefined}>
      {projects.length ? projects.map(project => <View key={project.id} style={styles.project}><View style={styles.projectHead}><Text style={styles.projectTitle}>{project.title}</Text>{isOwner && project.source_type === 'manual' ? <View style={styles.recordActions}><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${project.title}`} onPress={() => { setEditingProject(project); setForm('project'); }}><Ionicons name="create-outline" size={18} color={Colors.textMuted}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${project.title}`} onPress={() => deleteProject(project)}><Ionicons name="trash-outline" size={17} color={Colors.textMuted}/></Pressable></View> : null}</View>{project.summary ? <Text style={styles.body}>{project.summary}</Text> : null}{project.role_title ? <Text style={styles.muted}>Contribution · {project.role_title}</Text> : null}{project.technologies?.length ? <Chips values={project.technologies}/>: null}<View style={styles.links}>{project.project_url ? <Pressable accessibilityRole="link" accessibilityLabel={`Open GitHub repository for ${project.title}`} onPress={() => void Linking.openURL(project.project_url!)}><Text style={styles.link}>GitHub repository · {project.project_url}</Text></Pressable> : null}{project.demo_url ? <Pressable accessibilityRole="link" accessibilityLabel={`Open live demo for ${project.title}`} onPress={() => void Linking.openURL(project.demo_url!)}><Text style={styles.link}>Live demo · {project.demo_url}</Text></Pressable> : null}</View></View>) : <Empty owner={isOwner} onAdd={() => setForm('project')} text="Feature up to three projects you have worked on."/>}
    </Section> : null}

    {!loading && !loadError && (isOwner || roles.length > 0 || careerInterests.length > 0) ? <Section title="Career Interests" onEdit={isOwner ? () => setForm('interests') : undefined}>
      {roles.length || careerInterests.length ? <><Chips values={roles}/><Chips values={careerInterests}/></> : <Empty owner={isOwner} onAdd={() => setForm('interests')} text="Choose your preferred roles and areas of interest."/>}
    </Section> : null}

    {!loading && !loadError && (isOwner || user.interests.length > 0) ? <Section title="Interests">
      {user.interests.length ? <Chips values={user.interests}/> : <Empty owner={isOwner} onAdd={onEditProfile || (() => undefined)} text="Add interests in Edit Profile."/>}
    </Section> : null}

    {!loading && !loadError && (isOwner || user.skills.length > 0) ? <Section title="Technical Skills" onEdit={isOwner ? onEditProfile : undefined}>
      {user.skills.length ? <Chips values={user.skills}/> : <Empty owner={isOwner} onAdd={onEditProfile || (() => undefined)} text="Add technical skills in Edit Profile."/>}
    </Section> : null}
    {!loading && !loadError && (Boolean(user.linkedinUrl || user.portfolioUrl) || (isOwner && !user.githubUrl)) ? <Section title="Professional Links" onEdit={isOwner ? onEditProfile : undefined}>
      {([['LinkedIn', user.linkedinUrl], ['Portfolio', user.portfolioUrl]] as const).filter(([, url]) => Boolean(url)).map(([label, url]) => <Pressable key={label} accessibilityRole="link" onPress={() => void Linking.openURL(url!)} style={styles.professionalLink}><Text style={styles.link}>{label}</Text><Text numberOfLines={1} style={[styles.muted, styles.professionalLinkUrl]}>{url}</Text><Ionicons name="open-outline" size={15} color={Colors.textMuted}/></Pressable>)}
      {isOwner && !user.linkedinUrl && !user.portfolioUrl ? <Empty owner onAdd={onEditProfile || (() => undefined)} text="Add professional links in Edit Profile."/> : null}
    </Section> : null}

    {!loading && !loadError && showGithub && (mode === 'owner' || Boolean(user.githubUrl)) ? <Section title="GitHub Portfolio" headerAction={<Pressable accessibilityRole={normalizeProfileUrl('github', user.githubUrl || '') ? 'link' : 'button'} accessibilityLabel="Open GitHub" onPress={() => { const url = normalizeProfileUrl('github', user.githubUrl || ''); if (url) void Linking.openURL(url); else onEditGithub?.(); }} style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderRadius: 9, backgroundColor: Colors.primarySubtle }}><Ionicons name="logo-github" size={15} color={Colors.primary}/><Text style={{ color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }}>{normalizeProfileUrl('github', user.githubUrl || '') ? 'Open GitHub' : 'Add GitHub'}</Text></Pressable>}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: githubOpen }} onPress={() => setGithubOpen(value => !value)} style={styles.disclosure}><Text style={styles.muted}>Optional · linked GitHub profile analytics</Text><Ionicons name={githubOpen ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted}/></Pressable>
      {githubOpen ? <ProfileStatsTab key={`${mode}:${profileUserId || ownerId || ''}`} mode={mode} profileUserId={profileUserId || ownerId} githubUrl={user.githubUrl} onEditGithub={onEditGithub} projectCount={projects.length} importedRepositoryIds={projects.map((project) => project.github_repository_id).filter((id): id is number => typeof id === 'number')} publicProjects={projects.filter((project) => project.source_type === 'github').map((project): GitHubRepository => ({ id: project.github_repository_id ?? null, name: project.title, full_name: project.github_repository_full_name || project.title, description: project.summary, html_url: project.project_url || '', language: project.technologies?.[0] || null, stars: 0, forks: 0, updated_at: null, fork: false }))} onProjectsImported={() => void load()}/> : null}
    </Section> : null}

    {!loading && !loadError && showGrabCad ? <Section title="GrabCAD Portfolio"><GrabCadPortfolioSection key={`grabcad:${mode}:${profileUserId || ownerId || ''}`} profileUserId={profileUserId || ownerId || ''} owner={isOwner}/></Section> : null}

    <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}>
      <View style={styles.scrim}><View style={styles.sheet}><View style={styles.sheetHead}><Text style={styles.sheetTitle}>Add to your portfolio</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setPicker(false)} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
        {options.map(item => <Pressable key={item.kind} accessibilityRole="button" onPress={() => { setPicker(false); setForm(item.kind); }} style={styles.option}><Ionicons name={item.icon} size={19} color={Colors.primary}/><Text style={styles.optionText}>{item.label}</Text><Ionicons name="chevron-forward" size={17} color={Colors.textMuted}/></Pressable>)}
      </View></View>
    </Modal>
    <PortfolioForm key={`${form}:${editingProject?.id || 'new'}:${JSON.stringify(details)}`} kind={form} details={details} githubUrl={user.githubUrl || ''} branch={user.branch || ''} project={editingProject || undefined} ownerId={ownerId} onClose={() => { setForm(null); setEditingProject(null); }} onSaved={async () => { await load(); setForm(null); setEditingProject(null); }}/>
    <EducationEditor key={educationEditor === undefined ? 'closed' : educationEditor?.id || 'new'} visible={educationEditor !== undefined} initial={educationEditor || undefined} onClose={() => setEducationEditor(undefined)} onSave={saveEducation}/>
  </View>;
}

function PortfolioForm({ kind, details, githubUrl, branch, project, ownerId, onClose, onSaved }: { kind: FormKind | null; details: Details; githubUrl: string; branch: string; project?: Project; ownerId?: string; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const title = options.find(item => item.kind === kind)?.label || '';
  const [background, setBackground] = useState(details.background || ''); const [strengths, setStrengths] = useState(details.strengths?.join(', ') || ''); const [goals, setGoals] = useState(details.career_goals || ''); const [cgpa, setCgpa] = useState(details.cgpa == null ? '' : String(details.cgpa)); const [scale, setScale] = useState(details.cgpa_scale == null ? '10' : String(details.cgpa_scale)); const [publicCgpa, setPublicCgpa] = useState(details.cgpa_public); const [notes, setNotes] = useState(details.education_notes || ''); const [roles, setRoles] = useState(details.preferred_roles?.join(', ') || ''); const [career, setCareer] = useState<string[]>(details.career_interests || []); const [projectTitle, setProjectTitle] = useState(project?.title || '');
  const [saving, setSaving] = useState(false); const [saveError, setSaveError] = useState(''); const [projectSummary, setProjectSummary] = useState(project?.summary || ''); const [projectRole, setProjectRole] = useState(project?.role_title || ''); const [projectTech, setProjectTech] = useState(project?.technologies?.join(', ') || ''); const [githubProjectUrl, setGithubProjectUrl] = useState(project?.project_url || ''); const [demoUrl, setDemoUrl] = useState(project?.demo_url || '');
  const values = kind === 'background' ? [['Background', background, setBackground], ['Strengths · comma separated', strengths, setStrengths], ['Career goals', goals, setGoals]] as const : kind === 'education' ? [['CGPA · optional', cgpa, setCgpa], ['CGPA scale', scale, setScale], ['Education notes', notes, setNotes]] as const : kind === 'interests' ? [['Preferred roles · comma separated', roles, setRoles]] as const : kind === 'project' ? [['Project title', projectTitle, setProjectTitle]] as const : [];
  const openGithubProfile = async () => {
    const url = normalizeProfileUrl('github', githubUrl);
    if (!url) {
      setSaveError('Add a valid GitHub profile URL in Edit Profile before opening it.');
      return;
    }
    setSaveError('');
    try { await Linking.openURL(url); }
    catch { setSaveError('Could not open your GitHub profile. Check the linked URL and try again.'); }
  };
  const save = async () => {
    if (!kind || kind === 'leadership') return;
    setSaving(true); setSaveError('');
    try {
      const split = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean);
      if (kind === 'project') {
        if (!projectTitle.trim()) throw new Error('Enter a project title.');
        const githubUrl = normalizeGithubRepositoryUrl(githubProjectUrl);
        if (githubProjectUrl.trim() && !githubUrl) throw new Error('Enter a valid GitHub repository URL, such as https://github.com/owner/repository.');
        const normalizedDemoUrl = normalizeProjectDemoUrl(demoUrl);
        if (demoUrl.trim() && !normalizedDemoUrl) throw new Error('Enter a valid demo URL, such as https://example.com.');
        if (project) {
          if (!ownerId) throw new Error('Your profile could not be verified.');
          await updateOwnerPortfolioProject(ownerId, project.id, { title: projectTitle.trim(), summary: projectSummary.trim() || undefined, role_title: projectRole.trim() || undefined, technologies: split(projectTech), project_url: githubUrl || undefined, demo_url: normalizedDemoUrl || undefined });
        } else {
          if (!ownerId) throw new Error('Your profile could not be verified.');
          await createOwnerPortfolioProject(ownerId, { title: projectTitle.trim(), summary: projectSummary.trim() || undefined, role_title: projectRole.trim() || undefined, technologies: split(projectTech), project_url: githubUrl || undefined, demo_url: normalizedDemoUrl || undefined });
        }
        await onSaved();
        return;
      }
      const payload: Partial<Details> = kind === 'background'
        ? { background: background.trim() || null, strengths: split(strengths), career_goals: goals.trim() || null }
        : kind === 'education'
          ? { cgpa: cgpa.trim() ? Number(cgpa) : null, cgpa_scale: scale.trim() ? Number(scale) : 10, cgpa_public: publicCgpa, education_notes: notes.trim() || null }
          : { preferred_roles: split(roles), career_interests: career };
      if (payload.cgpa != null && (!Number.isFinite(payload.cgpa) || (payload.cgpa_scale != null && payload.cgpa > payload.cgpa_scale))) throw new Error('Enter a valid CGPA within its scale.');
      if (!ownerId) throw new Error('Your profile could not be verified.');
      if (kind === 'background') {
        await saveOwnerPortfolioBackgroundGoals({ background, strengths: split(strengths), careerGoals: goals });
      } else {
        await updateOwnerPortfolioDetails(ownerId, payload);
      }
      await onSaved();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const validationMessages = ['Enter a project title.', 'Enter a valid GitHub repository URL, such as https://github.com/owner/repository.', 'Enter a valid demo URL, such as https://example.com.', 'Enter a valid CGPA within its scale.'];
      if (validationMessages.includes(message)) setSaveError(message);
      else { logPortfolioError(error); setSaveError(error instanceof Error && error.message.trim() ? error.message : 'Could not save your portfolio details. Please try again.'); }
    }
    finally { setSaving(false); }
  };
  return <Modal visible={Boolean(kind)} transparent animationType="slide" onRequestClose={onClose}><View style={styles.scrim}><View style={[styles.sheet, styles.formSheet]}><ScrollView keyboardShouldPersistTaps="handled"><View style={styles.sheetHead}><Text style={styles.sheetTitle}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
    {kind === 'project' ? <Text style={styles.muted}>{project ? 'Update your manually entered project.' : 'Project details are saved to your Supabase portfolio.'}</Text> : null}
    {values.map(([label, value, setter]) => <View key={label} style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={setter} multiline={label !== 'CGPA · optional' && label !== 'CGPA scale'} keyboardType={label.startsWith('CGPA') ? 'decimal-pad' : 'default'} placeholder="Enter your information" placeholderTextColor={Colors.textSubtle} style={styles.input}/></View>)}
    {kind === 'interests' ? <ProfileTaxonomyPicker label="Career interests" kind="career_interest" values={career} branch={branch} onChange={setCareer}/> : null}
    {kind === 'project' ? <>{[['Summary', projectSummary, setProjectSummary], ['Your role', projectRole, setProjectRole], ['Technologies · comma separated', projectTech, setProjectTech], ['GitHub repository URL · optional', githubProjectUrl, setGithubProjectUrl], ['Demo URL · optional', demoUrl, setDemoUrl]].map(([label, value, setter]) => <React.Fragment key={label as string}><View style={styles.field}><Text style={styles.label}>{label as string}</Text><TextInput accessibilityLabel={label as string} value={value as string} onChangeText={setter as (text: string) => void} multiline={label === 'Summary'} autoCapitalize="none" keyboardType={label as string === 'GitHub repository URL · optional' || label as string === 'Demo URL · optional' ? 'url' : 'default'} placeholder={label as string === 'GitHub repository URL · optional' ? 'https://github.com/owner/repository' : 'Enter your information'} placeholderTextColor={Colors.textSubtle} style={styles.input}/></View>{label === 'GitHub repository URL · optional' ? <Pressable accessibilityRole="link" accessibilityLabel="Open my GitHub profile" onPress={() => void openGithubProfile()} style={styles.inlineAction}><Ionicons name="logo-github" size={17} color={Colors.primary}/><Text style={styles.actionText}>Open my GitHub profile</Text><Ionicons name="open-outline" size={15} color={Colors.primary}/></Pressable> : null}</React.Fragment>)}</> : null}
    {kind === 'education' ? <><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: publicCgpa }} onPress={() => setPublicCgpa(value => !value)} style={styles.checkRow}><Ionicons name={publicCgpa ? 'checkbox' : 'square-outline'} size={20} color={Colors.primary}/><Text style={styles.body}>Make my CGPA visible on my public profile</Text></Pressable></> : null}
    {kind === 'leadership' ? <Pressable accessibilityRole="button" onPress={() => { onClose(); router.push('/profile/add-work' as never); }} style={styles.inlineAction}><Text style={styles.actionText}>Open Experience form</Text></Pressable> : null}
    {saveError ? <Text accessibilityRole="alert" style={styles.notice}>{saveError}</Text> : null}
    {kind !== 'leadership' ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: saving }} disabled={saving} onPress={() => void save()} style={[styles.saveButton, saving && styles.disabled]}><Text style={styles.saveText}>{saving ? 'Saving…' : kind === 'project' ? project ? 'Update project' : 'Save project' : 'Save details'}</Text></Pressable> : null}
  </ScrollView></View></View></Modal>;
}

function EducationEditor({ visible, initial, onClose, onSave }: { visible: boolean; initial?: EducationRecord; onClose: () => void; onSave: (record: Omit<EducationRecord, 'id' | 'visibility'>, id?: string) => Promise<void> }) {
  const [institution, setInstitution] = useState(initial?.institution_name || '');
  const [qualification, setQualification] = useState(initial?.qualification || '');
  const [field, setField] = useState(initial?.field_of_study || '');
  const [startDate, setStartDate] = useState(initial?.start_date || '');
  const [endDate, setEndDate] = useState(initial?.end_date || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState('');
  const submit = async () => {
    if (!institution.trim() || !qualification.trim()) { setErrorText('Institution and qualification are required.'); return; }
    const validDate = (value: string) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
    if (!validDate(startDate) || !validDate(endDate)) { setErrorText('Use YYYY-MM-DD for dates.'); return; }
    if (startDate && endDate && startDate > endDate) { setErrorText('End date must be on or after the start date.'); return; }
    setSaving(true); setErrorText('');
    try { await onSave({ institution_name: institution, qualification, field_of_study: field, start_date: startDate || null, end_date: endDate || null, description }, initial?.id); }
    catch (cause) {
      if (__DEV__) console.warn('[Profile portfolio] education save failed', { message: cause instanceof Error ? cause.message : 'Unknown error', code: (cause as { code?: string } | null)?.code });
      setErrorText('Couldn’t save education. Please try again.');
    }
    finally { setSaving(false); }
  };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.scrim}><View style={[styles.sheet, styles.formSheet]}><ScrollView keyboardShouldPersistTaps="handled"><View style={styles.sheetHead}><Text style={styles.sheetTitle}>{initial ? 'Edit education' : 'Add education'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
    {([['Institution', institution, setInstitution], ['Qualification', qualification, setQualification], ['Field of study', field, setField], ['Start date · YYYY-MM-DD', startDate, setStartDate], ['End date · YYYY-MM-DD', endDate, setEndDate], ['Description', description, setDescription]] as const).map(([label, value, setter]) => <View key={label} style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={setter} placeholder="Optional" placeholderTextColor={Colors.textSubtle} style={styles.input}/></View>)}
    {errorText ? <Text accessibilityRole="alert" style={styles.notice}>{errorText}</Text> : null}<Pressable accessibilityRole="button" disabled={saving} onPress={() => void submit()} style={[styles.saveButton, saving && styles.disabled]}><Text style={styles.saveText}>{saving ? 'Saving…' : 'Save education'}</Text></Pressable>
  </ScrollView></View></View></Modal>;
}

function Section({ title, children, onEdit, headerAction }: { title: string; children: React.ReactNode; onEdit?: () => void; headerAction?: React.ReactNode }) { return <View style={styles.section}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>{title}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{headerAction}{onEdit ? <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${title}`} onPress={onEdit} style={styles.edit}><Ionicons name="create-outline" size={17} color={Colors.textMuted}/></Pressable> : null}</View></View>{children}</View>; }
function Empty({ owner, onAdd, text }: { owner: boolean; onAdd: () => void; text: string }) { return <View style={styles.empty}><Text style={styles.muted}>{owner ? text : 'No details have been shared here yet.'}</Text>{owner ? <Pressable accessibilityRole="button" onPress={onAdd} style={styles.inlineAction}><Ionicons name="add-circle-outline" size={17} color={Colors.primary}/><Text style={styles.actionText}>Add details</Text></Pressable> : null}</View>; }
function Chips({ values }: { values: string[] }) { return <View style={styles.chips}>{values.map(value => <View key={value} style={styles.chip}><Text style={styles.chipText}>{value}</Text></View>)}</View>; }

const styles = StyleSheet.create({
  resumeActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }, resumeButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 }, resumeRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingHorizontal: 10, borderRadius: 10, backgroundColor: Colors.surface }, resumeRowLabel: { flex: 1, minWidth: 110, color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.semiBold }, loadError: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }, retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }, professionalLink: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }, professionalLinkUrl: { flex: 1, minWidth: 0 }, githubLinkCard: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: Colors.surfaceSubtle, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' }, githubLinkText: { flex: 1, minWidth: 0 },
  root: { width: '100%', maxWidth: 940, alignSelf: 'center', gap: 12, paddingTop: 12, paddingBottom: 28 }, pageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 3 }, pageCopy: { gap: 3 }, pageTitle: { ...TextStyles.title2, color: Colors.textPrimary }, subtitle: { color: Colors.textMuted, fontSize: 12 }, addButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, addText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, sourceSelector: { gap: 7, padding: 10, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface }, sourceSelectorHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 7 }, sourceSelectorTitle: { color: Colors.textPrimary, fontSize: 11, fontWeight: Typography.semiBold }, sourceSelectorHint: { color: Colors.textMuted, fontSize: 9 }, sourceOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, sourceOption: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated }, sourceOptionSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySubtle }, sourceOptionText: { color: Colors.textMuted, fontSize: 10, fontWeight: Typography.medium }, sourceOptionTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold }, sourceError: { color: Colors.warning, fontSize: 10 }, section: { gap: 10, paddingHorizontal: 0, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.divider, backgroundColor: Colors.background }, sectionHead: { minHeight: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, sectionTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold }, edit: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, body: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20 }, muted: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, degree: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, cgpa: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold, marginTop: 3 }, label: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.semiBold, letterSpacing: .6 }, goal: { gap: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, chip: { paddingHorizontal: 9, paddingVertical: 6, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, backgroundColor: Colors.surfaceElevated }, chipText: { color: Colors.textSecondary, fontSize: 11 }, empty: { gap: 8 }, educationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.border }, educationCopy: { flex: 1, gap: 3 }, recordActions: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 5 }, project: { gap: 7, paddingVertical: 11, borderTopWidth: 1, borderTopColor: Colors.border }, projectHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, projectTitle: { flex: 1, color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold }, links: { gap: 4 }, link: { color: Colors.primary, fontSize: 11 }, inlineAction: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingHorizontal: 2 }, actionText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, disclosure: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, notice: { color: Colors.warning, fontSize: 12, lineHeight: 18, padding: 12, borderRadius: 10, backgroundColor: Colors.warningSubtle }, scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, sheet: { width: '100%', maxWidth: 680, maxHeight: '86%', alignSelf: 'center', padding: 18, paddingBottom: 30, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surfaceElevated }, formSheet: { maxHeight: '92%' }, sheetHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }, sheetTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 7, borderTopWidth: 1, borderTopColor: Colors.border }, optionText: { flex: 1, color: Colors.textPrimary, fontSize: 13 }, field: { gap: 6, marginTop: 13 }, input: { minHeight: 46, maxHeight: 140, padding: 12, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface, textAlignVertical: 'top' }, checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 }, blocker: { color: Colors.warning, fontSize: 11, lineHeight: 16, marginTop: 15 }, saveButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', marginTop: 10, borderRadius: 11, backgroundColor: Colors.primary }, saveText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, disabled: { opacity: .5 },
});
