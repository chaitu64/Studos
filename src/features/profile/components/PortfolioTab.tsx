import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import { ProfileStatsTab } from '@/features/profile/components/stats/ProfileStatsTab';
import { readOwnerPortfolio } from '@/features/profile/services/portfolioApi';
import type { UserProfile } from '@/types';

type Details = { background: string | null; strengths: string[] | null; career_goals: string | null; career_interests: string[] | null; preferred_roles: string[] | null; cgpa: number | null; cgpa_scale: number | null; cgpa_public: boolean; education_notes: string | null };
type Project = { id: string; title: string; summary: string | null; role_title: string | null; technologies: string[] | null; project_url: string | null; demo_url: string | null; visibility: string; position: number };
type FormKind = 'background' | 'education' | 'project' | 'interests' | 'leadership';
const empty: Details = { background: null, strengths: [], career_goals: null, career_interests: [], preferred_roles: [], cgpa: null, cgpa_scale: null, cgpa_public: false, education_notes: null };
const options: { kind: FormKind; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { kind: 'background', label: 'Background & Goals', icon: 'person-outline' }, { kind: 'education', label: 'Education & CGPA', icon: 'school-outline' },
  { kind: 'project', label: 'Featured Project', icon: 'code-slash-outline' }, { kind: 'interests', label: 'Career Interests', icon: 'compass-outline' },
];

export function PortfolioTab({ user, ownerId, profileUserId, mode = 'owner', onEditGithub }: { user: UserProfile; ownerId?: string; profileUserId?: string; mode?: 'owner' | 'public'; onEditGithub?: () => void }) {
  const isOwner = mode === 'owner' && Boolean(ownerId);
  const [details, setDetails] = useState<Details>(empty); const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true); const [loadError, setLoadError] = useState(''); const [picker, setPicker] = useState(false); const [form, setForm] = useState<FormKind | null>(null); const [githubOpen, setGithubOpen] = useState(mode === 'public');
  const load = useCallback(async () => {
    if (!isOwner) { setLoading(false); return; }
    setLoading(true); setLoadError('');
    try {
      const portfolio = await readOwnerPortfolio();
      setDetails({ ...empty, ...(portfolio.details || {}) }); setProjects(portfolio.projects);
    } catch (error) { setLoadError(error instanceof Error ? error.message : 'Portfolio details are unavailable.'); }
    finally { setLoading(false); }
  }, [isOwner]);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  const hasBackground = Boolean(details.background || details.career_goals || details.strengths?.length);
  const roles = details.preferred_roles || []; const interests = details.career_interests || [];

  return <View style={styles.root}>
    <View style={styles.pageHead}><View style={styles.pageCopy}><Text style={styles.pageTitle}>Portfolio</Text><Text style={styles.subtitle}>{isOwner ? 'Your background, work and career journey' : `${user.name}'s background, work and career journey`}</Text></View>{isOwner ? <Pressable accessibilityRole="button" onPress={() => setPicker(true)} style={styles.addButton}><Ionicons name="add" size={18} color={Colors.textOnPrimary}/><Text style={styles.addText}>Add</Text></Pressable> : null}</View>
    {loading ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }}/> : null}
    {loadError ? <Text accessibilityRole="alert" style={styles.notice}>Portfolio details could not be loaded. {loadError}</Text> : null}

    <Section title="Background & Goals" onEdit={isOwner && hasBackground ? () => setForm('background') : undefined}>
      {hasBackground ? <><Text style={styles.body}>{details.background}</Text>{details.strengths?.length ? <Chips values={details.strengths}/>: null}{details.career_goals ? <View style={styles.goal}><Text style={styles.label}>CAREER GOAL</Text><Text style={styles.body}>{details.career_goals}</Text></View> : null}</> : <Empty owner={isOwner} onAdd={() => setForm('background')} text="Add a short background, strengths and career goals."/>}
    </Section>

    <Section title="Education" onEdit={isOwner ? () => setForm('education') : undefined}>
      <Text style={styles.degree}>{[user.degree, user.branch].filter(Boolean).join(' · ') || 'Degree not added'}</Text>
      <Text style={styles.muted}>{[user.college, user.studyYear && `Year ${user.studyYear}`, user.gradYear && `Graduation ${user.gradYear}`].filter(Boolean).join(' · ') || 'College details not added'}</Text>
      {details.cgpa != null && (mode === 'owner' || details.cgpa_public) ? <Text style={styles.cgpa}>CGPA <Text style={styles.body}>{details.cgpa} / {details.cgpa_scale || 10}</Text></Text> : null}
      {details.education_notes ? <Text style={styles.body}>{details.education_notes}</Text> : null}
      {!user.degree && !user.college && details.cgpa == null ? <Empty owner={isOwner} onAdd={() => setForm('education')} text="Add optional CGPA and education notes."/> : null}
    </Section>

    <Section title="Featured Projects" onEdit={isOwner ? () => setForm('project') : undefined}>
      {projects.length ? projects.map(project => <View key={project.id} style={styles.project}><Text style={styles.projectTitle}>{project.title}</Text>{project.summary ? <Text style={styles.body}>{project.summary}</Text> : null}{project.role_title ? <Text style={styles.muted}>Contribution · {project.role_title}</Text> : null}{project.technologies?.length ? <Chips values={project.technologies}/>: null}<View style={styles.links}>{project.project_url ? <Text style={styles.link}>{project.project_url}</Text> : null}{project.demo_url ? <Text style={styles.link}>Live demo · {project.demo_url}</Text> : null}</View></View>) : <Empty owner={isOwner} onAdd={() => setForm('project')} text="Feature up to three projects you have worked on."/>}
    </Section>

    <Section title="Career Interests" onEdit={isOwner ? () => setForm('interests') : undefined}>
      {roles.length || interests.length ? <><Chips values={roles}/><Chips values={interests}/></> : <Empty owner={isOwner} onAdd={() => setForm('interests')} text="Choose your preferred roles and areas of interest."/>}
    </Section>

    {(mode === 'owner' || Boolean(user.githubUrl)) ? <Section title="GitHub Portfolio">
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: githubOpen }} onPress={() => setGithubOpen(value => !value)} style={styles.disclosure}><Text style={styles.muted}>Optional · linked GitHub profile analytics</Text><Ionicons name={githubOpen ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted}/></Pressable>
      {githubOpen ? <ProfileStatsTab mode={mode} profileUserId={profileUserId || ownerId} githubUrl={user.githubUrl} onEditGithub={onEditGithub}/> : null}
    </Section> : null}

    <Section title="Community Reviews & Ratings"><Text style={styles.muted}>Published review data is not available through the current profile authorization contract.</Text></Section>

    <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}>
      <View style={styles.scrim}><View style={styles.sheet}><View style={styles.sheetHead}><Text style={styles.sheetTitle}>Add to your portfolio</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setPicker(false)} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
        {options.map(item => <Pressable key={item.kind} accessibilityRole="button" onPress={() => { setPicker(false); setForm(item.kind); }} style={styles.option}><Ionicons name={item.icon} size={19} color={Colors.primary}/><Text style={styles.optionText}>{item.label}</Text><Ionicons name="chevron-forward" size={17} color={Colors.textMuted}/></Pressable>)}
      </View></View>
    </Modal>
    <PortfolioForm key={`${form}:${JSON.stringify(details)}`} kind={form} details={details} onClose={() => setForm(null)}/>
  </View>;
}

function PortfolioForm({ kind, details, onClose }: { kind: FormKind | null; details: Details; onClose: () => void }) {
  const title = options.find(item => item.kind === kind)?.label || '';
  const [background, setBackground] = useState(details.background || ''); const [strengths, setStrengths] = useState(details.strengths?.join(', ') || ''); const [goals, setGoals] = useState(details.career_goals || ''); const [cgpa, setCgpa] = useState(details.cgpa == null ? '' : String(details.cgpa)); const [scale, setScale] = useState(details.cgpa_scale == null ? '10' : String(details.cgpa_scale)); const [publicCgpa, setPublicCgpa] = useState(details.cgpa_public); const [notes, setNotes] = useState(details.education_notes || ''); const [roles, setRoles] = useState(details.preferred_roles?.join(', ') || ''); const [career, setCareer] = useState(details.career_interests?.join(', ') || ''); const [projectTitle, setProjectTitle] = useState('');
  const values = kind === 'background' ? [['Background', background, setBackground], ['Strengths · comma separated', strengths, setStrengths], ['Career goals', goals, setGoals]] as const : kind === 'education' ? [['CGPA · optional', cgpa, setCgpa], ['CGPA scale', scale, setScale], ['Education notes', notes, setNotes]] as const : kind === 'interests' ? [['Preferred roles · comma separated', roles, setRoles], ['Career interests · comma separated', career, setCareer]] as const : kind === 'project' ? [['Project title', projectTitle, setProjectTitle]] as const : [];
  return <Modal visible={Boolean(kind)} transparent animationType="slide" onRequestClose={onClose}><View style={styles.scrim}><View style={[styles.sheet, styles.formSheet]}><ScrollView keyboardShouldPersistTaps="handled"><View style={styles.sheetHead}><Text style={styles.sheetTitle}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
    {kind === 'project' ? <><Text style={styles.muted}>Project source selection and save will be available after authenticated project-write authorization is approved.</Text>{['Select from GitHub', 'Select from StudOS', 'Add manually'].map(label => <View key={label} style={styles.option}><Text style={styles.optionText}>{label}</Text></View>)}</> : null}
    {values.map(([label, value, setter]) => <View key={label} style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={setter} multiline={label !== 'CGPA · optional' && label !== 'CGPA scale'} keyboardType={label.startsWith('CGPA') ? 'decimal-pad' : 'default'} placeholder="Enter your information" placeholderTextColor={Colors.textSubtle} style={styles.input}/></View>)}
    {kind === 'education' ? <><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: publicCgpa }} onPress={() => setPublicCgpa(value => !value)} style={styles.checkRow}><Ionicons name={publicCgpa ? 'checkbox' : 'square-outline'} size={20} color={Colors.primary}/><Text style={styles.body}>Make my CGPA visible on my public profile</Text></Pressable></> : null}
    {kind === 'leadership' ? <Pressable accessibilityRole="button" onPress={() => { onClose(); router.push('/profile/add-work' as never); }} style={styles.inlineAction}><Text style={styles.actionText}>Open Experience form</Text></Pressable> : null}
    <Text style={styles.blocker}>Saving is currently disabled until authenticated portfolio writes and project limits are authorization-tested. No information has been saved.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} disabled style={[styles.saveButton, styles.disabled]}><Text style={styles.saveText}>Save unavailable</Text></Pressable>
  </ScrollView></View></View></Modal>;
}

function Section({ title, children, onEdit }: { title: string; children: React.ReactNode; onEdit?: () => void }) { return <View style={styles.section}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>{title}</Text>{onEdit ? <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${title}`} onPress={onEdit} style={styles.edit}><Ionicons name="create-outline" size={17} color={Colors.textMuted}/></Pressable> : null}</View>{children}</View>; }
function Empty({ owner, onAdd, text }: { owner: boolean; onAdd: () => void; text: string }) { return <View style={styles.empty}><Text style={styles.muted}>{owner ? text : 'No details have been shared here yet.'}</Text>{owner ? <Pressable accessibilityRole="button" onPress={onAdd} style={styles.inlineAction}><Ionicons name="add-circle-outline" size={17} color={Colors.primary}/><Text style={styles.actionText}>Add details</Text></Pressable> : null}</View>; }
function Chips({ values }: { values: string[] }) { return <View style={styles.chips}>{values.map(value => <View key={value} style={styles.chip}><Text style={styles.chipText}>{value}</Text></View>)}</View>; }

const styles = StyleSheet.create({
  root: { width: '100%', maxWidth: 940, alignSelf: 'center', gap: 12, paddingTop: 12, paddingBottom: 28 }, pageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 3 }, pageCopy: { gap: 3 }, pageTitle: { color: Colors.textPrimary, fontSize: 23, fontWeight: Typography.bold }, subtitle: { color: Colors.textMuted, fontSize: 12 }, addButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, addText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, section: { gap: 10, padding: 16, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.lg, backgroundColor: Colors.surface }, sectionHead: { minHeight: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, sectionTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold }, edit: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, body: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20 }, muted: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, degree: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, cgpa: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold, marginTop: 3 }, label: { color: Colors.textMuted, fontSize: 10, fontWeight: Typography.semiBold, letterSpacing: .6 }, goal: { gap: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, chip: { paddingHorizontal: 9, paddingVertical: 6, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, backgroundColor: Colors.surfaceElevated }, chipText: { color: Colors.textSecondary, fontSize: 11 }, empty: { gap: 8 }, project: { gap: 7, paddingVertical: 11, borderTopWidth: 1, borderTopColor: Colors.border }, projectTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold }, links: { gap: 4 }, link: { color: Colors.primary, fontSize: 11 }, inlineAction: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingHorizontal: 2 }, actionText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, disclosure: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, notice: { color: Colors.warning, fontSize: 12, lineHeight: 18, padding: 12, borderRadius: 10, backgroundColor: Colors.warningSubtle }, scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, sheet: { width: '100%', maxWidth: 680, maxHeight: '86%', alignSelf: 'center', padding: 18, paddingBottom: 30, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surfaceElevated }, formSheet: { maxHeight: '92%' }, sheetHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }, sheetTitle: { color: Colors.textPrimary, fontSize: 18, fontWeight: Typography.bold }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 7, borderTopWidth: 1, borderTopColor: Colors.border }, optionText: { flex: 1, color: Colors.textPrimary, fontSize: 13 }, field: { gap: 6, marginTop: 13 }, input: { minHeight: 46, maxHeight: 140, padding: 12, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface, textAlignVertical: 'top' }, checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 }, blocker: { color: Colors.warning, fontSize: 11, lineHeight: 16, marginTop: 15 }, saveButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', marginTop: 10, borderRadius: 11, backgroundColor: Colors.primary }, saveText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, disabled: { opacity: .5 },
});
