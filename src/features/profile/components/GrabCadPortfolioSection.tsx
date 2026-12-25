import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import { appAlert } from '@/utils/appAlert';
import { grabcadPortfolioRepository, type GrabCadProject, type GrabCadSnapshot } from '@/features/profile/services/grabcadPortfolioRepository';
import { normalizeGrabCadPreviewUrl, normalizeGrabCadProfileUrl, normalizeGrabCadProjectUrl, parseStudentMetric } from '@/features/profile/utils/grabcadPortfolioValidation';

type Props = { profileUserId: string; owner: boolean };
type EditorMode = 'profile' | 'project' | null;
type ProjectDraft = { title: string; description: string; cadSoftware: string; category: string; previewUrl: string; projectUrl: string; likes: string; downloads: string };
const emptyProject: ProjectDraft = { title: '', description: '', cadSoftware: '', category: '', previewUrl: '', projectUrl: '', likes: '', downloads: '' };

function relativeTime(value: string | null) {
  if (!value) return 'Not updated yet';
  const age = Math.max(0, Date.now() - Date.parse(value));
  if (!Number.isFinite(age)) return 'Not updated yet';
  if (age < 60_000) return 'just now';
  if (age < 3_600_000) return `${Math.floor(age / 60_000)}m ago`;
  if (age < 86_400_000) return `${Math.floor(age / 3_600_000)}h ago`;
  return `${Math.floor(age / 86_400_000)}d ago`;
}

function count(value: number | null) { return value == null ? null : new Intl.NumberFormat().format(value); }

export function GrabCadPortfolioSection({ profileUserId, owner }: Props) {
  const [snapshot, setSnapshot] = useState<GrabCadSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<EditorMode>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [profileUrl, setProfileUrl] = useState('');
  const [project, setProject] = useState<ProjectDraft>(emptyProject);

  const load = useCallback(async () => {
    if (!profileUserId) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const next = await grabcadPortfolioRepository.snapshot(profileUserId);
      setSnapshot(next);
      setUsername(next?.username || '');
      setProfileUrl(next?.profile_url || '');
    } catch {
      setError(owner ? 'GrabCAD portfolio is unavailable right now. Try again.' : '');
    } finally { setLoading(false); }
  }, [owner, profileUserId]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { if (active) void load(); }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [load]);

  const saveProfile = async () => {
    const cleanUsername = username.trim();
    const cleanUrl = normalizeGrabCadProfileUrl(profileUrl);
    if (!cleanUsername || cleanUsername.length > 100) { setError('Enter a GrabCAD username up to 100 characters.'); return; }
    if (!cleanUrl) { setError('Enter a valid GrabCAD profile link, such as https://grabcad.com/username.'); return; }
    setBusy(true); setError('');
    try {
      await grabcadPortfolioRepository.save(profileUserId, { username: cleanUsername, profile_url: cleanUrl, projects: snapshot?.projects || [] }, snapshot?.published || false);
      await load(); setEditor(null);
    } catch { setError('GrabCAD profile details could not be saved. Please try again.'); }
    finally { setBusy(false); }
  };

  const openProjectEditor = (existing?: GrabCadProject) => {
    setEditingId(existing?.id || null);
    setProject(existing ? {
      title: existing.title,
      description: existing.description,
      cadSoftware: existing.cad_software,
      category: existing.category,
      previewUrl: existing.preview_image_url || '',
      projectUrl: existing.project_url,
      likes: existing.likes == null ? '' : String(existing.likes),
      downloads: existing.downloads == null ? '' : String(existing.downloads),
    } : emptyProject);
    setError(''); setEditor('project');
  };

  const saveProject = async () => {
    if (!snapshot) { setError('Save your GrabCAD profile first, then add projects.'); return; }
    if (!project.title.trim()) { setError('Add a project title.'); return; }
    const projectUrl = normalizeGrabCadProjectUrl(project.projectUrl);
    const previewUrl = normalizeGrabCadPreviewUrl(project.previewUrl);
    if (!projectUrl) { setError('Enter a valid HTTPS GrabCAD project link.'); return; }
    if (!previewUrl) { setError('Preview images must use a valid HTTPS link.'); return; }
    const likesResult = parseStudentMetric(project.likes); const downloadsResult = parseStudentMetric(project.downloads);
    if (!likesResult.valid || !downloadsResult.valid) { setError('Likes and downloads must be whole numbers of zero or more.'); return; }
    const nextProject: GrabCadProject = {
      id: editingId || `grabcad-${Date.now()}`,
      title: project.title.trim(), description: project.description.trim(), cad_software: project.cadSoftware.trim(), category: project.category.trim(),
      preview_image_url: previewUrl || null, project_url: projectUrl, likes: likesResult.value, downloads: downloadsResult.value,
      position: editingId ? snapshot.projects.findIndex((item) => item.id === editingId) : snapshot.projects.length,
    };
    const projects = editingId ? snapshot.projects.map((item) => item.id === editingId ? nextProject : item) : [...snapshot.projects, nextProject];
    setBusy(true); setError('');
    try {
      await grabcadPortfolioRepository.save(profileUserId, { username: snapshot.username, profile_url: snapshot.profile_url, projects }, snapshot.published);
      await load(); setEditor(null); setEditingId(null);
    } catch { setError('Project details could not be saved. Please try again.'); }
    finally { setBusy(false); }
  };

  const removeProject = (item: GrabCadProject) => appAlert('Remove GrabCAD project?', `Remove “${item.title}” from your portfolio?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void (async () => {
      if (!snapshot || busy) return;
      setBusy(true); setError('');
      try { await grabcadPortfolioRepository.save(profileUserId, { username: snapshot.username, profile_url: snapshot.profile_url, projects: snapshot.projects.filter((row) => row.id !== item.id) }, snapshot.published); await load(); }
      catch { setError('Project could not be removed. Please try again.'); }
      finally { setBusy(false); }
    })(); } },
  ]);

  const moveProject = async (item: GrabCadProject, direction: -1 | 1) => {
    if (!snapshot || busy) return;
    const from = snapshot.projects.findIndex((row) => row.id === item.id); const to = from + direction;
    if (from < 0 || to < 0 || to >= snapshot.projects.length) return;
    const projects = [...snapshot.projects]; [projects[from], projects[to]] = [projects[to], projects[from]];
    setBusy(true); setError('');
    try { await grabcadPortfolioRepository.save(profileUserId, { username: snapshot.username, profile_url: snapshot.profile_url, projects }, snapshot.published); await load(); }
    catch { setError('Project order could not be saved. Please try again.'); }
    finally { setBusy(false); }
  };

  const togglePublished = async () => {
    if (!owner || busy || !snapshot) return;
    setBusy(true); setError('');
    try { await grabcadPortfolioRepository.publish(!snapshot.published); await load(); }
    catch { setError('GrabCAD visibility could not be updated. Please try again.'); }
    finally { setBusy(false); }
  };

  const summaryMetrics = useMemo(() => {
    const analytics = snapshot?.analytics || {};
    const likes = typeof analytics.total_likes === 'number' ? analytics.total_likes : null;
    const downloads = typeof analytics.total_downloads === 'number' ? analytics.total_downloads : null;
    return { likes, downloads };
  }, [snapshot?.analytics]);

  if (loading) return <View style={styles.loading}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading GrabCAD portfolio…</Text></View>;
  if (!owner && !snapshot?.published) return null;

  return <View style={styles.root}>
    {!snapshot && owner ? <View style={styles.empty}><Text style={styles.title}>Add your GrabCAD portfolio</Text><Text style={styles.muted}>Add your profile and projects manually. GrabCAD details and metrics are student-provided.</Text><Pressable accessibilityRole="button" onPress={() => setEditor('profile')} style={styles.button}><Ionicons name="add" size={16} color={Colors.textOnPrimary}/><Text style={styles.buttonText}>Add GrabCAD profile</Text></Pressable></View> : null}
    {snapshot ? <>
      <View style={styles.profileRow}><View style={styles.icon}><Ionicons name="cube-outline" size={20} color={Colors.primary}/></View><View style={styles.profileCopy}><Text style={styles.username}>{snapshot.username}</Text><Text style={styles.muted}>Updated {relativeTime(snapshot.fetched_at)}</Text></View><Pressable accessibilityRole="link" accessibilityLabel="Open GrabCAD profile" onPress={() => { const url = normalizeGrabCadProfileUrl(snapshot.profile_url); if (url) void Linking.openURL(url); }} style={styles.openButton}><Ionicons name="open-outline" size={16} color={Colors.primary}/></Pressable></View>
      <View style={styles.stats}><View style={styles.stat}><Ionicons name="albums-outline" size={15} color={Colors.primary}/><Text style={styles.statValue}>{snapshot.projects.length}</Text><Text style={styles.statLabel}>Projects</Text></View>{summaryMetrics.likes != null ? <View style={styles.stat}><Ionicons name="heart-outline" size={15} color={Colors.primary}/><Text style={styles.statValue}>{count(summaryMetrics.likes)}</Text><Text style={styles.statLabel}>Likes</Text></View> : null}{summaryMetrics.downloads != null ? <View style={styles.stat}><Ionicons name="download-outline" size={15} color={Colors.primary}/><Text style={styles.statValue}>{count(summaryMetrics.downloads)}</Text><Text style={styles.statLabel}>Downloads</Text></View> : null}</View>
      {(summaryMetrics.likes != null || summaryMetrics.downloads != null) ? <Text style={styles.studentMetrics}>Likes and downloads are student-provided</Text> : null}
      <View style={styles.projectsHead}><Text style={styles.sectionTitle}>GrabCAD Projects <Text style={styles.muted}>({snapshot.projects.length})</Text></Text>{owner ? <Pressable accessibilityRole="button" disabled={busy || !snapshot.username} onPress={() => openProjectEditor()} style={styles.action}><Ionicons name="add-circle-outline" size={16} color={Colors.primary}/><Text style={styles.actionText}>Add project</Text></Pressable> : null}</View>
      {snapshot.projects.length ? snapshot.projects.map((item, index) => <View key={item.id} style={styles.projectCard}>
        {item.preview_image_url && normalizeGrabCadPreviewUrl(item.preview_image_url) ? <Image source={{ uri: item.preview_image_url }} resizeMode="cover" style={styles.preview}/> : <View style={styles.previewFallback}><Ionicons name="cube-outline" size={24} color={Colors.textMuted}/></View>}
        <View style={styles.projectTop}><View style={styles.projectCopy}><Text style={styles.projectTitle}>{item.title}</Text><Pressable accessibilityRole="link" accessibilityLabel={`Open ${item.title} on GrabCAD`} onPress={() => { const url = normalizeGrabCadProjectUrl(item.project_url); if (url) void Linking.openURL(url); }}><Text numberOfLines={1} style={styles.projectLink}>Open on GrabCAD</Text></Pressable></View>
          {owner ? <View style={styles.projectActions}><Pressable accessibilityRole="button" accessibilityLabel={`Move ${item.title} up`} disabled={busy || index === 0} onPress={() => void moveProject(item, -1)}><Ionicons name="chevron-up" size={17} color={index === 0 ? Colors.textMuted : Colors.textSecondary}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Move ${item.title} down`} disabled={busy || index === snapshot.projects.length - 1} onPress={() => void moveProject(item, 1)}><Ionicons name="chevron-down" size={17} color={index === snapshot.projects.length - 1 ? Colors.textMuted : Colors.textSecondary}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.title}`} disabled={busy} onPress={() => openProjectEditor(item)}><Ionicons name="create-outline" size={17} color={Colors.textSecondary}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.title}`} disabled={busy} onPress={() => removeProject(item)}><Ionicons name="trash-outline" size={16} color={Colors.textSecondary}/></Pressable></View> : null}</View>
        {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
        <View style={styles.tags}>{item.cad_software ? <Text style={styles.tag}>{item.cad_software}</Text> : null}{item.category ? <Text style={styles.tag}>{item.category}</Text> : null}</View>
        {item.likes != null || item.downloads != null ? <Text style={styles.studentMetrics}>Student-provided{item.likes != null ? ` · ${count(item.likes)} likes` : ''}{item.downloads != null ? ` · ${count(item.downloads)} downloads` : ''}</Text> : null}
      </View>) : <Text style={styles.muted}>No GrabCAD projects added yet.</Text>}
      {owner ? <View style={styles.ownerControls}><Pressable accessibilityRole="switch" accessibilityState={{ checked: snapshot.published }} disabled={busy} onPress={() => void togglePublished()} style={styles.action}><Ionicons name={snapshot.published ? 'eye-outline' : 'eye-off-outline'} size={16} color={Colors.primary}/><Text style={styles.actionText}>{snapshot.published ? 'GrabCAD is public' : 'Show GrabCAD publicly'}</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => setEditor('profile')} style={styles.action}><Ionicons name="create-outline" size={16} color={Colors.primary}/><Text style={styles.actionText}>Edit profile</Text></Pressable></View> : null}
    </> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

    <Modal visible={editor !== null} transparent animationType="slide" onRequestClose={() => { if (!busy) setEditor(null); }}>
      <View style={styles.scrim}><View style={styles.modal}><View style={styles.modalHead}><Text style={styles.modalTitle}>{editor === 'project' ? editingId ? 'Edit GrabCAD project' : 'Add GrabCAD project' : 'GrabCAD profile'}</Text><Pressable accessibilityRole="button" disabled={busy} accessibilityLabel="Close editor" onPress={() => setEditor(null)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
          <Field label="GrabCAD username" value={username} onChange={setUsername} placeholder="Your GrabCAD username"/>
          <Field label="GrabCAD profile URL" value={profileUrl} onChange={setProfileUrl} placeholder="https://grabcad.com/username" keyboard="url"/>
          {editor === 'project' ? <>
            <Field label="Project title" value={project.title} onChange={(title) => setProject((current) => ({ ...current, title }))} placeholder="Project name"/>
            <Field label="Description" value={project.description} onChange={(description) => setProject((current) => ({ ...current, description }))} placeholder="What did you design?" multiline/>
            <Field label="CAD software" value={project.cadSoftware} onChange={(cadSoftware) => setProject((current) => ({ ...current, cadSoftware }))} placeholder="e.g. SolidWorks"/>
            <Field label="Category" value={project.category} onChange={(category) => setProject((current) => ({ ...current, category }))} placeholder="e.g. Robotics"/>
            <Field label="Preview image URL (optional)" value={project.previewUrl} onChange={(previewUrl) => setProject((current) => ({ ...current, previewUrl }))} placeholder="https://…" keyboard="url"/>
            <Field label="GrabCAD project URL" value={project.projectUrl} onChange={(projectUrl) => setProject((current) => ({ ...current, projectUrl }))} placeholder="https://grabcad.com/library/…" keyboard="url"/>
            <View style={styles.metricFields}><View style={styles.metricField}><Field label="Likes (optional)" value={project.likes} onChange={(likes) => setProject((current) => ({ ...current, likes }))} placeholder="0" keyboard="number-pad"/></View><View style={styles.metricField}><Field label="Downloads (optional)" value={project.downloads} onChange={(downloads) => setProject((current) => ({ ...current, downloads }))} placeholder="0" keyboard="number-pad"/></View></View>
            <Text style={styles.studentMetrics}>Likes and downloads are entered by you and are not verified by GrabCAD.</Text>
          </> : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void (editor === 'project' ? saveProject() : saveProfile())} style={[styles.saveButton, busy && styles.disabled]}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.saveButtonText}>{editor === 'project' ? 'Save project' : 'Save profile'}</Text>}</Pressable>
        </ScrollView>
      </View></View>
    </Modal>
  </View>;
}

function Field({ label, value, onChange, placeholder, keyboard, multiline }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; keyboard?: 'url' | 'number-pad'; multiline?: boolean }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={Colors.textMuted} autoCapitalize="none" autoCorrect={false} keyboardType={keyboard || 'default'} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.multiline]}/></View>;
}

const styles = StyleSheet.create({
  root: { gap: 10 }, loading: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  empty: { gap: 7, padding: 12, borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: BorderRadius.md, backgroundColor: Colors.surface },
  title: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold }, muted: { color: Colors.textMuted, fontSize: 10, lineHeight: 15 },
  button: { minHeight: 36, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderRadius: 9, backgroundColor: Colors.primary }, buttonText: { color: Colors.textOnPrimary, fontSize: 10, fontWeight: Typography.semiBold },
  profileRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9 }, icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.primarySubtle }, profileCopy: { flex: 1, minWidth: 0, gap: 2 }, username: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, openButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, stat: { minWidth: 88, flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 8, borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: 9, backgroundColor: Colors.surfaceElevated }, statValue: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.bold }, statLabel: { color: Colors.textMuted, fontSize: 9 }, studentMetrics: { color: Colors.textMuted, fontSize: 9, lineHeight: 13 },
  projectsHead: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 }, sectionTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, action: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 }, actionText: { color: Colors.primary, fontSize: 10, fontWeight: Typography.semiBold }, ownerControls: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  projectCard: { overflow: 'hidden', gap: 7, padding: 10, borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: 12, backgroundColor: Colors.surface }, preview: { width: '100%', height: 138, borderRadius: 8, backgroundColor: Colors.surfaceHighlight }, previewFallback: { height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: Colors.surfaceHighlight }, projectTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, projectCopy: { flex: 1, minWidth: 0, gap: 3 }, projectTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, projectLink: { color: Colors.primary, fontSize: 10 }, projectActions: { flexDirection: 'row', alignItems: 'center', gap: 8 }, description: { color: Colors.textSecondary, fontSize: 10, lineHeight: 15 }, tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 }, tag: { color: Colors.textSecondary, fontSize: 9, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, backgroundColor: Colors.surfaceHighlight },
  error: { color: Colors.warning, fontSize: 10, lineHeight: 15 }, scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, modal: { width: '100%', maxWidth: 680, maxHeight: '92%', alignSelf: 'center', padding: 16, paddingBottom: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: Colors.surfaceElevated }, modalHead: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, modalTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold }, form: { gap: 9, paddingBottom: 8 }, field: { gap: 4 }, fieldLabel: { color: Colors.textSecondary, fontSize: 10, fontWeight: Typography.medium }, input: { minHeight: 40, paddingHorizontal: 10, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 9, backgroundColor: Colors.surface }, multiline: { minHeight: 82, paddingTop: 9 }, metricFields: { flexDirection: 'row', gap: 8 }, metricField: { flex: 1, minWidth: 0 }, saveButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', marginTop: 3, borderRadius: 10, backgroundColor: Colors.primary }, saveButtonText: { color: Colors.textOnPrimary, fontSize: 11, fontWeight: Typography.semiBold }, disabled: { opacity: .55 },
});
