import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { BorderRadius, Colors, TextStyles, Typography } from '@/constants/theme';
import { SectionCardSkeleton } from '@/components/ui/Skeleton';
import { normalizeProfileUrl } from '@/data/profileOptions';
import { ProfileStatsTab } from '@/features/profile/components/stats/ProfileStatsTab';
import { createOwnerPortfolioProject, deleteOwnerPortfolioProject, readOwnerPortfolio, retryPortfolioRead, updateOwnerPortfolioDetails, updateOwnerPortfolioProject } from '@/features/profile/services/portfolioApi';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { requireSupabase } from '@/services/shared/supabase';
import type { UserProfile } from '@/types';
import { appAlert } from '@/utils/appAlert';

type Details = { background: string | null; strengths: string[]; career_goals: string | null; career_interests: string[]; preferred_roles: string[]; cgpa: number | null; cgpa_scale: number; cgpa_public: boolean; education_notes: string | null };
type Project = { id: string; source_type?: string; title: string; summary: string | null; role_title: string | null; technologies: string[] | null; project_url: string | null; demo_url: string | null; visibility: string; position: number };
type FormKind = 'background' | 'project' | 'interests' | 'leadership';
const empty: Details = { background: null, strengths: [], career_goals: null, career_interests: [], preferred_roles: [], cgpa: null, cgpa_scale: 10, cgpa_public: false, education_notes: null };
function parseCareerGoals(value: string | null) {
  if (!value) return { shortTerm: '', longTerm: '' };
  if (value.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(value) as { shortTerm?: unknown; longTerm?: unknown };
      return { shortTerm: typeof parsed.shortTerm === 'string' ? parsed.shortTerm : '', longTerm: typeof parsed.longTerm === 'string' ? parsed.longTerm : '' };
    } catch {}
  }
  return { shortTerm: value, longTerm: '' };
}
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
  { kind: 'background', label: 'Goals', icon: 'person-outline' },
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
  const [publicPortfolioAvailable, setPublicPortfolioAvailable] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true); const [loadError, setLoadError] = useState(''); const [picker, setPicker] = useState(false); const [form, setForm] = useState<FormKind | null>(null); const [githubOpen, setGithubOpen] = useState(mode === 'public');
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const load = useCallback(async () => {
    if (!isOwner && mode === 'public' && profileUserId) {
      setLoading(true); setLoadError('');
      try {
        const data = await retryPortfolioRead('public portfolio', async () => {
          const result = await v2ReadRepository.schema().rpc('read_public_portfolio', { p_user_id: profileUserId });
          if (result.error) throw result.error;
          return result.data;
        });
        const portfolio = data && typeof data === 'object' ? data as { details?: Partial<Details>; projects?: Project[] } : null;
        setPublicPortfolioAvailable(Boolean(portfolio));
        if (!portfolio) { setDetails(empty); setProjects([]); }
        else {
          setDetails({ ...empty, ...(portfolio.details || {}), cgpa: null, cgpa_scale: 10, cgpa_public: false, education_notes: null });
          setProjects(Array.isArray(portfolio.projects) ? portfolio.projects : []);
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
      const { data: resumeRows, error: resumeError } = await requireSupabase().storage.from('studos-media').list(`${ownerId}/profile-private`, { search: 'resume.pdf', limit: 1 });
      if (resumeError) logPortfolioError(resumeError);
      setResumeAvailable((resumeRows || []).some(file => file.name === 'resume.pdf'));
    } catch (error) { logPortfolioError(error); setLoadError('Couldn’t load your portfolio. Please try again.'); }
    finally { setLoading(false); }
  }, [isOwner, mode, ownerId, profileUserId]);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  const hasBackground = Boolean(details.background || details.career_goals || details.strengths?.length);
  const careerGoals = parseCareerGoals(details.career_goals);
  const roles = details.preferred_roles || [];
  const interests = Array.from(new Set([...(details.career_interests || []), ...((user.interests || []).map((interest) => interest.trim()).filter(Boolean))]));
  const resumePath = `${ownerId}/profile-private/resume.pdf`;
  const pickResume = async () => {
    try {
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
      appAlert('Resume saved', 'Your resume is stored privately and is only available to you.');
    } catch (cause) { appAlert('Resume not uploaded', portfolioActionError(cause)); }
    finally { setResumeBusy(false); }
  };
  const downloadResume = async () => {
    setResumeBusy(true);
    try {
      const { data, error } = await requireSupabase().storage.from('studos-media').createSignedUrl(resumePath, 120);
      if (error || !data?.signedUrl) throw error || new Error('A private download link could not be created.');
      await Linking.openURL(data.signedUrl);
    } catch (cause) { appAlert('Resume unavailable', portfolioActionError(cause)); }
    finally { setResumeBusy(false); }
  };
  const removeResume = () => appAlert('Remove resume?', 'This permanently removes your private resume file.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void (async () => {
      setResumeBusy(true);
      try { const { error } = await requireSupabase().storage.from('studos-media').remove([resumePath]); if (error) throw error; setResumeAvailable(false); }
      catch (cause) { appAlert('Resume not removed', portfolioActionError(cause)); }
      finally { setResumeBusy(false); }
    })(); } },
  ]);
  const deleteProject = (project: Project) => appAlert('Remove project?', `Remove “${project.title}” from your portfolio?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void (async () => {
      try {
        await deleteOwnerPortfolioProject(ownerId!, project.id);
        void load();
      } catch (cause) { logPortfolioError(cause); appAlert('Project not removed', 'Couldn’t update your portfolio. Please try again.'); }
    })(); } },
  ]);

  if (!loading && !loadError && mode === 'public' && publicPortfolioAvailable === false) return <View style={styles.root}><Text style={styles.muted}>This student has not shared a public portfolio.</Text></View>;

  return <View style={styles.root}>
    <View style={styles.pageHead}><View style={styles.pageCopy}><Text style={styles.pageTitle}>Portfolio</Text><Text style={styles.subtitle}>{isOwner ? 'Your background, work and career journey' : `${user.name}'s background, work and career journey`}</Text></View>{isOwner ? <Pressable accessibilityRole="button" onPress={() => setPicker(true)} style={styles.addButton}><Ionicons name="add" size={18} color={Colors.textOnPrimary}/><Text style={styles.addText}>Add</Text></Pressable> : null}</View>
    {loading ? <SectionCardSkeleton count={3} /> : null}
    {loadError ? <View accessibilityRole="alert" style={styles.loadError}><Text style={styles.notice}>{loadError}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={styles.actionText}>Retry</Text></Pressable></View> : null}

    {!loading && !loadError && isOwner ? <View style={styles.resumeRow}>
      <Ionicons name="document-text-outline" size={17} color={Colors.primary}/><Text style={styles.resumeRowLabel}>{resumeAvailable ? 'Private resume' : 'Add private resume (PDF)'}</Text>
      {resumeAvailable ? <><Pressable accessibilityRole="button" disabled={resumeBusy} onPress={() => void pickResume()}><Text style={styles.actionText}>{resumeBusy ? 'Saving…' : 'Replace'}</Text></Pressable><Pressable accessibilityRole="button" disabled={resumeBusy} onPress={() => void downloadResume()}><Text style={styles.actionText}>Download</Text></Pressable><Pressable accessibilityRole="button" disabled={resumeBusy} onPress={removeResume}><Text style={styles.muted}>Remove</Text></Pressable></> : <Pressable accessibilityRole="button" disabled={resumeBusy} onPress={() => void pickResume()}><Text style={styles.actionText}>{resumeBusy ? 'Saving…' : 'Upload'}</Text></Pressable>}
    </View> : null}

    {!loading && !loadError && (isOwner || hasBackground) ? <Section title="Goals">
      {hasBackground ? <>
        {details.background ? <Text style={styles.body}>{details.background}</Text> : null}
        {details.strengths?.length ? <Chips values={details.strengths}/> : null}
        <View style={styles.goal}>
          <Text style={styles.goalTitle}>Short-Term Goals</Text>
          <Text style={styles.goalDescription}>Immediate, actionable goals you plan to pursue in the near future, such as building skills or completing projects.</Text>
          <Text style={styles.body}>{careerGoals.shortTerm || (isOwner ? 'Add your short-term goals.' : 'No short-term goals have been shared yet.')}</Text>
        </View>
        <View style={styles.goal}>
          <Text style={styles.goalTitle}>Long-Term Goals</Text>
          <Text style={styles.goalDescription}>Broader aspirations that guide your long-term direction, such as career milestones or the impact you want to make.</Text>
          <Text style={styles.body}>{careerGoals.longTerm || (isOwner ? 'Add your long-term goals.' : 'No long-term goals have been shared yet.')}</Text>
        </View>
      </> : <Empty owner={isOwner} onAdd={() => setForm('background')} text="Add short-term and long-term goals."/>}
    </Section> : null}

    {!loading && !loadError && (isOwner || projects.length > 0) ? <Section title="Featured Projects">
      {projects.length ? projects.map(project => <View key={project.id} style={styles.project}><View style={styles.projectHead}><Text style={styles.projectTitle}>{project.title}</Text>{isOwner && project.source_type === 'manual' ? <View style={styles.recordActions}><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${project.title}`} onPress={() => deleteProject(project)}><Ionicons name="trash-outline" size={17} color={Colors.textMuted}/></Pressable></View> : null}</View>{project.summary ? <Text style={styles.body}>{project.summary}</Text> : null}{project.role_title ? <Text style={styles.muted}>Contribution · {project.role_title}</Text> : null}{project.technologies?.length ? <Chips values={project.technologies}/>: null}<View style={styles.links}>{project.project_url ? <Pressable accessibilityRole="link" accessibilityLabel={`Open GitHub repository for ${project.title}`} onPress={() => void Linking.openURL(project.project_url!)}><Text style={styles.link}>GitHub repository · {project.project_url}</Text></Pressable> : null}{project.demo_url ? <Pressable accessibilityRole="link" accessibilityLabel={`Open live demo for ${project.title}`} onPress={() => void Linking.openURL(project.demo_url!)}><Text style={styles.link}>Live demo · {project.demo_url}</Text></Pressable> : null}</View></View>) : <Empty owner={isOwner} onAdd={() => setForm('project')} text="Feature up to three projects you have worked on."/>}
    </Section> : null}

    {!loading && !loadError && (isOwner || roles.length > 0 || interests.length > 0) ? <Section title="Career Interests">
      {roles.length || interests.length ? <><Chips values={roles}/><Chips values={interests}/></> : <Empty owner={isOwner} onAdd={() => setForm('interests')} text="Choose your preferred roles and areas of interest."/>}
    </Section> : null}

    {!loading && !loadError && (isOwner || user.skills.length > 0) ? <Section title="Technical Skills">
      {user.skills.length ? <Chips values={user.skills}/> : <Empty owner={isOwner} onAdd={onEditProfile || (() => undefined)} text="Add technical skills in Edit Profile."/>}
    </Section> : null}
    {!loading && !loadError && (isOwner || user.githubUrl || user.linkedinUrl || user.portfolioUrl) ? <Section title="Professional Links">
      {([['GitHub', user.githubUrl], ['LinkedIn', user.linkedinUrl], ['Portfolio', user.portfolioUrl]] as const).filter(([, url]) => Boolean(url)).map(([label, url]) => <Pressable key={label} accessibilityRole="link" onPress={() => void Linking.openURL(url!)} style={styles.professionalLink}><Text style={styles.link}>{label}</Text><Text numberOfLines={1} style={[styles.muted, styles.professionalLinkUrl]}>{url}</Text><Ionicons name="open-outline" size={15} color={Colors.textMuted}/></Pressable>)}
      {isOwner && !user.githubUrl && !user.linkedinUrl && !user.portfolioUrl ? <Empty owner onAdd={onEditProfile || (() => undefined)} text="Add professional links in Edit Profile."/> : null}
    </Section> : null}

    {!loading && !loadError && (mode === 'owner' || Boolean(user.githubUrl)) ? <Section title="GitHub Portfolio" headerAction={<Pressable accessibilityRole={normalizeProfileUrl('github', user.githubUrl || '') ? 'link' : 'button'} accessibilityLabel="Open GitHub" onPress={() => { const url = normalizeProfileUrl('github', user.githubUrl || ''); if (url) void Linking.openURL(url); else onEditGithub?.(); }} style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderRadius: 9, backgroundColor: Colors.primarySubtle }}><Ionicons name="logo-github" size={15} color={Colors.primary}/><Text style={{ color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }}>{normalizeProfileUrl('github', user.githubUrl || '') ? 'Open GitHub' : 'Add GitHub'}</Text></Pressable>}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: githubOpen }} onPress={() => setGithubOpen(value => !value)} style={styles.disclosure}><Text style={styles.muted}>Optional · linked GitHub profile analytics</Text><Ionicons name={githubOpen ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted}/></Pressable>
      {user.githubUrl && normalizeProfileUrl('github', user.githubUrl) ? <Pressable accessibilityRole="link" accessibilityLabel="Open GitHub profile" onPress={() => void Linking.openURL(normalizeProfileUrl('github', user.githubUrl!)!)} style={styles.githubLinkCard}><Ionicons name="logo-github" size={17} color={Colors.primary}/><Text numberOfLines={2} style={[styles.link, styles.githubLinkText]}>GitHub profile · {normalizeProfileUrl('github', user.githubUrl)}</Text><Ionicons name="open-outline" size={15} color={Colors.textMuted}/></Pressable> : null}
      {githubOpen ? <ProfileStatsTab mode={mode} profileUserId={profileUserId || ownerId} githubUrl={user.githubUrl} onEditGithub={onEditGithub}/> : null}
    </Section> : null}

    <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}>
      <View style={styles.scrim}><View style={styles.sheet}><View style={styles.sheetHead}><Text style={styles.sheetTitle}>Add to your portfolio</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setPicker(false)} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
        {options.map(item => <Pressable key={item.kind} accessibilityRole="button" onPress={() => { setPicker(false); setForm(item.kind); }} style={styles.option}><Ionicons name={item.icon} size={19} color={Colors.primary}/><Text style={styles.optionText}>{item.label}</Text><Ionicons name="chevron-forward" size={17} color={Colors.textMuted}/></Pressable>)}
      </View></View>
    </Modal>
    <PortfolioForm key={`${form}:${JSON.stringify(details)}`} kind={form} details={details} githubUrl={user.githubUrl || ''} ownerId={ownerId} onClose={() => setForm(null)} onSaved={() => { setForm(null); void load(); }}/>
  </View>;
}

function PortfolioForm({ kind, details, githubUrl, project, ownerId, onClose, onSaved }: { kind: FormKind | null; details: Details; githubUrl: string; project?: Project; ownerId?: string; onClose: () => void; onSaved: () => void }) {
  const title = options.find(item => item.kind === kind)?.label || '';
  const initialCareerGoals = parseCareerGoals(details.career_goals);
  const [shortTermGoals, setShortTermGoals] = useState(initialCareerGoals.shortTerm); const [longTermGoals, setLongTermGoals] = useState(initialCareerGoals.longTerm); const [roles, setRoles] = useState(details.preferred_roles?.join(', ') || ''); const [career, setCareer] = useState(details.career_interests?.join(', ') || ''); const [projectTitle, setProjectTitle] = useState(project?.title || '');
  const [saving, setSaving] = useState(false); const [saveError, setSaveError] = useState(''); const [projectSummary, setProjectSummary] = useState(project?.summary || ''); const [projectRole, setProjectRole] = useState(project?.role_title || ''); const [projectTech, setProjectTech] = useState(project?.technologies?.join(', ') || ''); const [githubProjectUrl, setGithubProjectUrl] = useState(project?.project_url || ''); const [demoUrl, setDemoUrl] = useState(project?.demo_url || '');
  const values = kind === 'background' ? [['Short-Term Goals', shortTermGoals, setShortTermGoals], ['Long-Term Goals', longTermGoals, setLongTermGoals]] as const : kind === 'interests' ? [['Preferred roles · comma separated', roles, setRoles], ['Career interests · comma separated', career, setCareer]] as const : kind === 'project' ? [['Project title', projectTitle, setProjectTitle]] as const : [];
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
        onSaved();
        return;
      }
      const payload: Partial<Details> = kind === 'background'
        ? { career_goals: JSON.stringify({ shortTerm: shortTermGoals.trim(), longTerm: longTermGoals.trim() }) }
        : { preferred_roles: split(roles), career_interests: split(career) };
      if (!ownerId) throw new Error('Your profile could not be verified.');
      await updateOwnerPortfolioDetails(ownerId, payload); onSaved();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const validationMessages = ['Enter a project title.', 'Enter a valid GitHub repository URL, such as https://github.com/owner/repository.', 'Enter a valid demo URL, such as https://example.com.', 'Enter a valid CGPA within its scale.'];
      if (validationMessages.includes(message)) setSaveError(message);
      else { logPortfolioError(error); setSaveError('Couldn’t save your portfolio. Please try again.'); }
    }
    finally { setSaving(false); }
  };
  return <Modal visible={Boolean(kind)} transparent animationType="slide" onRequestClose={onClose}><View style={styles.scrim}><View style={[styles.sheet, styles.formSheet]}><ScrollView keyboardShouldPersistTaps="handled"><View style={styles.sheetHead}><Text style={styles.sheetTitle}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
    {kind === 'project' ? <Text style={styles.muted}>{project ? 'Update your manually entered project.' : 'Project details are saved to your Supabase portfolio.'}</Text> : null}
    {values.map(([label, value, setter]) => <View key={label} style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={setter} multiline={label !== 'Project title'} keyboardType="default" placeholder="Enter your information" placeholderTextColor={Colors.textSubtle} style={styles.input}/></View>)}
    {kind === 'project' ? <>{[['Summary', projectSummary, setProjectSummary], ['Your role', projectRole, setProjectRole], ['Technologies · comma separated', projectTech, setProjectTech], ['GitHub repository URL · optional', githubProjectUrl, setGithubProjectUrl], ['Demo URL · optional', demoUrl, setDemoUrl]].map(([label, value, setter]) => <React.Fragment key={label as string}><View style={styles.field}><Text style={styles.label}>{label as string}</Text><TextInput accessibilityLabel={label as string} value={value as string} onChangeText={setter as (text: string) => void} multiline={label === 'Summary'} autoCapitalize="none" keyboardType={label as string === 'GitHub repository URL · optional' || label as string === 'Demo URL · optional' ? 'url' : 'default'} placeholder={label as string === 'GitHub repository URL · optional' ? 'https://github.com/owner/repository' : 'Enter your information'} placeholderTextColor={Colors.textSubtle} style={styles.input}/></View>{label === 'GitHub repository URL · optional' ? <Pressable accessibilityRole="link" accessibilityLabel="Open my GitHub profile" onPress={() => void openGithubProfile()} style={styles.inlineAction}><Ionicons name="logo-github" size={17} color={Colors.primary}/><Text style={styles.actionText}>Open my GitHub profile</Text><Ionicons name="open-outline" size={15} color={Colors.primary}/></Pressable> : null}</React.Fragment>)}</> : null}
    {kind === 'leadership' ? <Pressable accessibilityRole="button" onPress={() => { onClose(); router.push('/profile/add-work' as never); }} style={styles.inlineAction}><Text style={styles.actionText}>Open Experience form</Text></Pressable> : null}
    {saveError ? <Text accessibilityRole="alert" style={styles.notice}>{saveError}</Text> : null}
    {kind !== 'leadership' ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: saving }} disabled={saving} onPress={() => void save()} style={[styles.saveButton, saving && styles.disabled]}><Text style={styles.saveText}>{saving ? 'Saving…' : kind === 'project' ? project ? 'Update project' : 'Save project' : 'Save details'}</Text></Pressable> : null}
  </ScrollView></View></View></Modal>;
}

function Section({ title, children, headerAction }: { title: string; children: React.ReactNode; headerAction?: React.ReactNode }) { return <View style={styles.section}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>{title}</Text>{headerAction ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{headerAction}</View> : null}</View>{children}</View>; }
function Empty({ owner, onAdd, text }: { owner: boolean; onAdd: () => void; text: string }) { return <View style={styles.empty}><Text style={styles.muted}>{owner ? text : 'No details have been shared here yet.'}</Text>{owner ? <Pressable accessibilityRole="button" onPress={onAdd} style={styles.inlineAction}><Ionicons name="add-circle-outline" size={17} color={Colors.primary}/><Text style={styles.actionText}>Add details</Text></Pressable> : null}</View>; }
function Chips({ values }: { values: string[] }) { return <View style={styles.chips}>{values.map(value => <View key={value} style={styles.chip}><Text style={styles.chipText}>{value}</Text></View>)}</View>; }

const styles = StyleSheet.create({
  resumeActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }, resumeButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 }, resumeRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingHorizontal: 10, borderRadius: 10, backgroundColor: Colors.surface }, resumeRowLabel: { flex: 1, minWidth: 110, color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.semiBold }, loadError: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }, retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }, professionalLink: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }, professionalLinkUrl: { flex: 1, minWidth: 0 }, githubLinkCard: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: Colors.surfaceSubtle, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' }, githubLinkText: { flex: 1, minWidth: 0 },
  root: { width: '100%', maxWidth: 940, alignSelf: 'center', gap: 12, paddingTop: 12, paddingBottom: 28 }, pageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 3 }, pageCopy: { gap: 3 }, pageTitle: { ...TextStyles.title2, color: Colors.textPrimary }, subtitle: { color: Colors.textMuted, fontSize: 12 }, addButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, addText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, section: { gap: 10, paddingHorizontal: 0, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.divider, backgroundColor: Colors.background }, sectionHead: { minHeight: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, sectionTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold }, edit: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, body: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20 }, muted: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, degree: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, cgpa: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold, marginTop: 3 }, label: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.semiBold, letterSpacing: .6 }, goal: { gap: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border }, goalTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, goalDescription: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, chip: { paddingHorizontal: 9, paddingVertical: 6, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, backgroundColor: Colors.surfaceElevated }, chipText: { color: Colors.textSecondary, fontSize: 11 }, empty: { gap: 8 }, educationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.border }, educationCopy: { flex: 1, gap: 3 }, recordActions: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 5 }, project: { gap: 7, paddingVertical: 11, borderTopWidth: 1, borderTopColor: Colors.border }, projectHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, projectTitle: { flex: 1, color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold }, links: { gap: 4 }, link: { color: Colors.primary, fontSize: 11 }, inlineAction: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingHorizontal: 2 }, actionText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, disclosure: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, notice: { color: Colors.warning, fontSize: 12, lineHeight: 18, padding: 12, borderRadius: 10, backgroundColor: Colors.warningSubtle }, scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, sheet: { width: '100%', maxWidth: 680, maxHeight: '86%', alignSelf: 'center', padding: 18, paddingBottom: 30, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surfaceElevated }, formSheet: { maxHeight: '92%' }, sheetHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }, sheetTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 7, borderTopWidth: 1, borderTopColor: Colors.border }, optionText: { flex: 1, color: Colors.textPrimary, fontSize: 13 }, field: { gap: 6, marginTop: 13 }, input: { minHeight: 46, maxHeight: 140, padding: 12, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface, textAlignVertical: 'top' }, checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 }, blocker: { color: Colors.warning, fontSize: 11, lineHeight: 16, marginTop: 15 }, saveButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', marginTop: 10, borderRadius: 11, backgroundColor: Colors.primary }, saveText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, disabled: { opacity: .5 },
});
