import React, { useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchField } from '@/components/ui/SearchField';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography } from '@/constants/theme';
import { Header } from '@/components/navigation/Header';
import { v2TeamRepository } from '@/services/v2/teams/v2TeamRepository';
import { studentCommunityService } from '@/services/v2/content/v2CommunityAdapter';
import { TeamMatchExperience } from '@/features/connect/components/TeamMatchExperience';
import { FindTalentExperience } from '@/features/connect/components/FindTalentExperience';
import { MyTeamsExperience } from '@/features/connect/components/MyTeamsExperience';
import type { V2OwnedTeam } from '@/services/v2/teams/v2TeamRepository';

type TeammateTab = 'discover' | 'talent' | 'teams';
const tabs: { id: TeammateTab; title: string }[] = [
  { id: 'discover', title: 'Discover' },
  { id: 'talent', title: 'Find Members' },
  { id: 'teams', title: 'My Teams' },
];
const initialTeamForm = () => ({
  name: '', projectTitle: '', description: '', category: '', event: '', teamSize: '5', roles: '', skills: '',
  roleSkills: {} as Record<string, string>, roleResponsibilities: {} as Record<string, string>,
  mode: 'Remote', preparation: '', preparationStartsAt: '', preparationEndsAt: '', hours: '', visibility: 'public' as 'public' | 'private',
});
const isValidIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

export function V2TeammatesExperience({ onServicesPress, autoOpenCreate = false }: { onServicesPress?: () => void; autoOpenCreate?: boolean }) {
  const [tab, setTab] = useState<TeammateTab>('discover');
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(autoOpenCreate);
  const [draft, setDraft] = useState(initialTeamForm);
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingTeam, setPendingTeam] = useState<V2OwnedTeam | null>(null);
  const [publishedRoles, setPublishedRoles] = useState<string[]>([]);
  const terms = useMemo(() => search.trim().toLowerCase(), [search]);
  const roleNames = useMemo(() => [...new Set(draft.roles.split(',').map((value) => value.trim()).filter(Boolean))], [draft.roles]);

  React.useEffect(() => {
    if (!autoOpenCreate) return;
    const timer = setTimeout(() => { setCreateOpen(true); setCreateError(''); }, 0);
    return () => clearTimeout(timer);
  }, [autoOpenCreate]);

  const createTeam = async () => {
    if (busy) return;
    setCreateError(''); setNotice('');
    if (draft.name.trim().length < 3) return setCreateError('Team name must be at least 3 characters.');
    if (draft.projectTitle.trim().length < 2) return setCreateError('Add a project title.');
    if (draft.description.trim().length < 10) return setCreateError('Describe the project in at least 10 characters.');
    const size = Number(draft.teamSize);
    const hours = draft.hours.trim() ? Number(draft.hours) : null;
    if (!Number.isInteger(size) || size < 2 || size > 100) return setCreateError('Team size must be a whole number between 2 and 100.');
    if (hours !== null && (!Number.isInteger(hours) || hours < 1 || hours > 100)) return setCreateError('Weekly commitment must be between 1 and 100 hours.');
    if (draft.preparationStartsAt && !isValidIsoDate(draft.preparationStartsAt)) return setCreateError('Enter a valid preparation start date (YYYY-MM-DD).');
    if (draft.preparationEndsAt && !isValidIsoDate(draft.preparationEndsAt)) return setCreateError('Enter a valid preparation end date (YYYY-MM-DD).');
    if (draft.preparationStartsAt && draft.preparationEndsAt && draft.preparationEndsAt < draft.preparationStartsAt) return setCreateError('Preparation end date must be on or after the start date.');
    const openingSkillsByRole = new Map<string, string[]>();
    for (const role of roleNames) {
      const roleSkills = [...new Set((draft.roleSkills[role] || '').split(',').map((value) => value.trim()).filter(Boolean))];
      if (roleSkills.length > 30 || roleSkills.some((skill) => skill.length > 80)) return setCreateError(`Use no more than 30 skills of 80 characters each for ${role}.`);
      openingSkillsByRole.set(role, roleSkills);
    }
    const skills = [...new Set(draft.skills.split(',').map((value) => value.trim()).filter(Boolean))];
    if (draft.event.trim().length > 120 || draft.projectTitle.trim().length > 120) return setCreateError('Event or project title must be 120 characters or fewer.');
    if (roleNames.some((role) => role.length < 2 || role.length > 120)) return setCreateError('Each recruitment role must be between 2 and 120 characters.');
    if (skills.length > 30 || skills.some((skill) => skill.length > 80)) return setCreateError('Add no more than 30 skills, with each skill at most 80 characters.');
    if (roleNames.length && draft.description.trim().length > 2000) return setCreateError('Project description must be 2,000 characters or fewer to publish recruitment roles.');
    setBusy(true);
    try {
      const team = pendingTeam ?? await v2TeamRepository.createTeam({
        title: draft.name.trim(), visibility: draft.visibility,
        payload: {
          project_title: draft.projectTitle.trim(), project_description: draft.description.trim(),
          project_category: draft.category.trim() || null, event_name: draft.event.trim() || null,
          team_size: size, recruitment_roles: roleNames, required_skills: skills,
          collaboration_mode: draft.mode, preparation_schedule: draft.preparation.trim() || null,
          preparation_starts_at: draft.preparationStartsAt || null,
          preparation_ends_at: draft.preparationEndsAt || null,
          hours_per_week: hours,
        },
      });
      for (const role of roleNames) {
        if (publishedRoles.includes(role)) continue;
        try {
          const opening = await studentCommunityService.createTeamOpening({
            teamId: team.id, eventName: draft.event.trim() || draft.projectTitle.trim(), roleTitle: role,
            description: draft.description.trim(), skillsNeeded: openingSkillsByRole.get(role) || [], openings: 1, visibility: draft.visibility,
            details: {
              ...(draft.preparationStartsAt ? { preparation_starts_at: draft.preparationStartsAt } : {}),
              ...(draft.preparationEndsAt ? { preparation_ends_at: draft.preparationEndsAt } : {}),
              ...(draft.roleResponsibilities[role]?.trim() ? { responsibilities: draft.roleResponsibilities[role].trim() } : {}),
            },
          });
          if (!opening.id) throw new Error('The published role could not be confirmed.');
          setPublishedRoles((current) => [...current, role]);
        } catch (cause) {
          if (!pendingTeam) setPendingTeam(team);
          if (__DEV__) console.error('[team-publish] Recruitment role publishing failed', cause);
          setCreateError('The team was created, but a recruitment role could not be published. Your form is saved here; retry after the database configuration is corrected.');
          return;
        }
      }
      setCreateOpen(false); setDraft(initialTeamForm()); setPendingTeam(null); setPublishedRoles([]);
      if (autoOpenCreate) router.replace('/teams/mine' as never);
      else { setTab('teams'); setNotice('Team and recruitment roles published.'); }
    } catch (cause) {
      if (__DEV__) console.error('[team-publish] Team creation failed', cause);
      setCreateError(teamPublishError(cause));
    } finally { setBusy(false); }
  };

  const closeCreate = () => {
    if (busy) return;
    if (autoOpenCreate) router.replace({ pathname: '/(tabs)/swipe', params: { section: 'roles' } } as never);
    else setCreateOpen(false);
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    {!autoOpenCreate ? <>
    <Header hideGreeting showSearch={false} onServicesPress={onServicesPress} />
    <View style={styles.page}>
      <View style={styles.toolbar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabStrip} contentContainerStyle={styles.tabStripContent} keyboardShouldPersistTaps="handled">
          {tabs.map((item) => <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: tab === item.id }} onPress={() => setTab(item.id)} style={[styles.tab, tab === item.id && styles.tabActive]}><Text numberOfLines={1} style={[styles.tabText, tab === item.id && styles.tabTextActive]}>{item.title}</Text></Pressable>)}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel={`Search ${tabs.find((item) => item.id === tab)?.title || 'teams'}`} hitSlop={4} onPress={() => setSearchOpen(true)} style={styles.toolbarAction}><Ionicons name="search" size={20} color={Colors.textSecondary}/></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Create team" hitSlop={4} onPress={() => { if (!pendingTeam) setDraft(initialTeamForm()); setCreateError(''); setCreateOpen(true); }} style={[styles.toolbarAction, styles.createAction]}><Ionicons name="add" size={23} color="#FFFFFF"/></Pressable>
      </View>
      {notice ? <Pressable accessibilityRole="button" onPress={() => setNotice('')} style={styles.notice}><Text style={styles.noticeText}>{notice}</Text><Ionicons name="close" size={16} color={Colors.textSecondary}/></Pressable> : null}
      <View style={styles.content}>
        {tab === 'discover' ? <TeamMatchExperience searchTerm={terms} /> : tab === 'talent' ? <FindTalentExperience searchTerm={terms} /> : <MyTeamsExperience searchTerm={terms} />}
      </View>
    </View>

    <Modal visible={searchOpen} transparent animationType="fade" onRequestClose={() => setSearchOpen(false)}>
      <View style={styles.scrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close search" style={StyleSheet.absoluteFill} onPress={() => setSearchOpen(false)}/>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.searchSheet}>
          <Text style={styles.sheetTitle}>Search {tabs.find((item) => item.id === tab)?.title}</Text>
          <SearchField autoFocus accessibilityLabel="Search the selected teammates section" value={search} onChangeText={setSearch} placeholder={tab === 'talent' ? 'Student, role, or skill' : tab === 'teams' ? 'Team, project, or role' : 'Team, event, or skill'}/>
          {tab === 'talent' ? <Pressable accessibilityRole="button" onPress={() => { setSearchOpen(false); router.push('/open-to-teams' as never); }} style={styles.profileLink}><Ionicons name="person-circle-outline" size={18} color={Colors.textMuted}/><Text style={styles.profileLinkText}>Manage my Open to Teams profile</Text></Pressable> : null}
          <Pressable accessibilityRole="button" onPress={() => setSearchOpen(false)} style={styles.doneButton}><Text style={styles.doneText}>Done</Text></Pressable>
        </KeyboardAvoidingView>
      </View>
    </Modal>
    </> : null}

    <Modal visible={createOpen} animationType="slide" presentationStyle={autoOpenCreate ? 'fullScreen' : 'pageSheet'} onRequestClose={closeCreate}>
      <SafeAreaView style={styles.createScreen}>
        <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>NEW V2 TEAM</Text><Text style={styles.sheetTitle}>Create Team</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close Create Team" disabled={busy} onPress={closeCreate} style={styles.closeButton}><Ionicons name="close" size={22} color={Colors.textPrimary}/></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
          <Text style={styles.fieldLabel}>TEAM NAME</Text><TextInput accessibilityLabel="Team name" maxLength={160} value={draft.name} onChangeText={(name) => setDraft((current) => ({ ...current, name }))} placeholder="e.g. Campus accessibility lab" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          <Text style={styles.fieldLabel}>PROJECT TITLE</Text><TextInput accessibilityLabel="Project title" value={draft.projectTitle} onChangeText={(projectTitle) => setDraft((current) => ({ ...current, projectTitle }))} placeholder="What are you building?" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          <Text style={styles.fieldLabel}>PROJECT DESCRIPTION</Text><TextInput accessibilityLabel="Project description" value={draft.description} onChangeText={(description) => setDraft((current) => ({ ...current, description }))} multiline maxLength={2000} placeholder="Problem, approach, and what teammates will work on" placeholderTextColor={Colors.textMuted} style={[styles.input, styles.multiline]}/>
          <Text style={styles.fieldLabel}>PROJECT CATEGORY</Text><TextInput accessibilityLabel="Project category" value={draft.category} onChangeText={(category) => setDraft((current) => ({ ...current, category }))} placeholder="e.g. Health, AI, climate" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          <Text style={styles.fieldLabel}>EVENT (OPTIONAL)</Text><TextInput accessibilityLabel="Optional event" value={draft.event} onChangeText={(event) => setDraft((current) => ({ ...current, event }))} placeholder="Hackathon or competition" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          <View style={styles.formRow}><View style={styles.formHalf}><Text style={styles.fieldLabel}>TEAM SIZE</Text><TextInput accessibilityLabel="Team size" value={draft.teamSize} onChangeText={(teamSize) => setDraft((current) => ({ ...current, teamSize }))} keyboardType="number-pad" style={styles.input}/></View><View style={styles.formHalf}><Text style={styles.fieldLabel}>COLLABORATION</Text><TextInput accessibilityLabel="Collaboration mode" value={draft.mode} onChangeText={(mode) => setDraft((current) => ({ ...current, mode }))} placeholder="Remote / hybrid / in person" placeholderTextColor={Colors.textMuted} style={styles.input}/></View></View>
          <Text style={styles.fieldLabel}>RECRUITMENT ROLES (COMMA SEPARATED)</Text><TextInput accessibilityLabel="Recruitment roles" value={draft.roles} onChangeText={(roles) => setDraft((current) => ({ ...current, roles }))} placeholder="Developer, designer, researcher" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          <Text style={styles.fieldLabel}>REQUIRED SKILLS (COMMA SEPARATED)</Text><TextInput accessibilityLabel="Required skills" value={draft.skills} onChangeText={(skills) => setDraft((current) => ({ ...current, skills }))} placeholder="React, Figma, Python" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {roleNames.length ? <View style={styles.roleDetails}><Text style={styles.fieldLabel}>OPTIONAL ROLE-SPECIFIC DETAILS</Text>{roleNames.map((role) => <View key={role} style={styles.roleDetail}><Text style={styles.roleDetailTitle}>{role}</Text><TextInput accessibilityLabel={`${role} required skills`} value={draft.roleSkills[role] || ''} onChangeText={(value) => setDraft((current) => ({ ...current, roleSkills: { ...current.roleSkills, [role]: value } }))} placeholder="Skills for this role, comma separated" placeholderTextColor={Colors.textMuted} style={styles.input}/><TextInput accessibilityLabel={`${role} responsibilities`} value={draft.roleResponsibilities[role] || ''} onChangeText={(value) => setDraft((current) => ({ ...current, roleResponsibilities: { ...current.roleResponsibilities, [role]: value } }))} maxLength={2000} multiline placeholder="Responsibilities (optional)" placeholderTextColor={Colors.textMuted} style={[styles.input, styles.multiline]}/></View>)}</View> : null}
          <Text style={styles.fieldLabel}>PREPARATION SCHEDULE</Text><TextInput accessibilityLabel="Preparation schedule" value={draft.preparation} onChangeText={(preparation) => setDraft((current) => ({ ...current, preparation }))} placeholder="e.g. Weekly sessions starting in March" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          <View style={styles.formRow}><View style={styles.formHalf}><Text style={styles.fieldLabel}>PREPARATION START (OPTIONAL)</Text><TextInput accessibilityLabel="Preparation start date" value={draft.preparationStartsAt} onChangeText={(preparationStartsAt) => setDraft((current) => ({ ...current, preparationStartsAt }))} placeholder="YYYY-MM-DD" placeholderTextColor={Colors.textMuted} style={styles.input}/></View><View style={styles.formHalf}><Text style={styles.fieldLabel}>PREPARATION END (OPTIONAL)</Text><TextInput accessibilityLabel="Preparation end date" value={draft.preparationEndsAt} onChangeText={(preparationEndsAt) => setDraft((current) => ({ ...current, preparationEndsAt }))} placeholder="YYYY-MM-DD" placeholderTextColor={Colors.textMuted} style={styles.input}/></View></View>
          <Text style={styles.fieldLabel}>HOURS PER WEEK</Text><TextInput accessibilityLabel="Weekly commitment hours" value={draft.hours} onChangeText={(hours) => setDraft((current) => ({ ...current, hours }))} keyboardType="number-pad" placeholder="Optional" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          <Text style={styles.fieldLabel}>VISIBILITY</Text><View style={styles.visibilityRow}>{(['public', 'private'] as const).map((visibility) => <Pressable key={visibility} accessibilityRole="radio" accessibilityState={{ checked: draft.visibility === visibility }} onPress={() => setDraft((current) => ({ ...current, visibility }))} style={[styles.visibilityOption, draft.visibility === visibility && styles.visibilitySelected]}><Text style={[styles.visibilityText, draft.visibility === visibility && styles.visibilityTextSelected]}>{visibility === 'public' ? 'Public' : 'Private'}</Text></Pressable>)}</View>
          <View style={styles.reviewCard}><Text style={styles.reviewTitle}>Review and publish</Text><Text style={styles.reviewText}>{draft.name.trim() || 'Team name'} · {draft.projectTitle.trim() || 'Project'} · {draft.roles.trim() ? `${draft.roles.split(',').filter((role) => role.trim()).length} recruitment role(s)` : 'No recruitment roles yet'}</Text><Text style={styles.reviewText}>Only the authenticated account creates and owns this team. V2 RLS and the team RPC enforce ownership.</Text></View>
          {createError ? <Text accessibilityRole="alert" style={styles.error}>{createError}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void createTeam()} style={[styles.publishButton, busy && styles.disabled]}>{busy ? <ActivityIndicator color="#FFFFFF"/> : <Text style={styles.publishText}>{pendingTeam ? 'Retry Publish' : 'Publish Team'}</Text>}</Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </SafeAreaView>;
}

function teamPublishError(cause: unknown): string {
  const error = cause as { code?: string; status?: number; message?: string; details?: string };
  const code = error?.code;
  const message = (error?.message || '').toLowerCase();
  if (code === '28000' || error?.status === 401 || /sign in|authentication required|not authenticated|session missing|jwt/.test(message)) {
    return 'Please sign in to create a team.';
  }
  if (code === '42501' || error?.status === 403 || /permission denied|not authorized/.test(message)) {
    return "You don't have permission to publish this team.";
  }
  if (code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST205') {
    return 'Team publishing is temporarily unavailable due to a database configuration issue.';
  }
  if (/network|fetch failed|failed to fetch|connection|timeout|offline/.test(message) || !message) {
    return 'Unable to connect. Please try again.';
  }
  return 'The team could not be published. Please review the details and try again.';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, page: { flex: 1, minHeight: 0, width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 12 },
  toolbar: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  tabStrip: { flex: 1, minWidth: 0 }, tabStripContent: { alignItems: 'center', gap: 4, paddingRight: 4 },
  tab: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'transparent', borderWidth: 1, borderColor: 'transparent' },
  tabActive: { backgroundColor: Colors.white, borderColor: Colors.white }, tabText: { color: Colors.textMuted, fontSize: 13, fontWeight: Typography.medium }, tabTextActive: { color: Colors.textOnWhite, fontWeight: '700' },
  toolbarAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: 'transparent' },
  createAction: { backgroundColor: Colors.primary }, content: { flex: 1, minHeight: 0 },
  notice: { minHeight: 40, marginBottom: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, noticeText: { color: Colors.textSecondary, flex: 1, fontSize: 12 },
  scrim: { flex: 1, alignItems: 'stretch', justifyContent: 'center', padding: 20, backgroundColor: Colors.overlay }, searchSheet: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, padding: 18, gap: 14 },
  sheetTitle: { color: Colors.textPrimary, fontSize: 20, fontWeight: Typography.bold }, profileLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }, profileLinkText: { color: Colors.textSecondary, fontSize: 12 }, doneButton: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }, doneText: { color: Colors.primary, fontWeight: Typography.bold },
  createScreen: { flex: 1, backgroundColor: Colors.background }, modalHeader: { width: '100%', maxWidth: 760, alignSelf: 'center', minHeight: 68, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: Colors.border }, modalEyebrow: { color: Colors.primary, fontSize: 11, letterSpacing: 1.1, fontWeight: Typography.bold }, closeButton: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  form: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 18, gap: 8, paddingBottom: 36 }, fieldLabel: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.bold, letterSpacing: .8, marginTop: 8 }, input: { minHeight: 46, borderRadius: 11, paddingHorizontal: 12, color: Colors.textPrimary, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border }, multiline: { minHeight: 104, paddingTop: 12, textAlignVertical: 'top' }, formRow: { flexDirection: 'row', gap: 10 }, formHalf: { flex: 1, minWidth: 0 }, roleDetails: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border }, roleDetail: { gap: 7 }, roleDetailTitle: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold }, visibilityRow: { flexDirection: 'row', gap: 8 }, visibilityOption: { minHeight: 44, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border }, visibilitySelected: { backgroundColor: Colors.white, borderColor: Colors.white }, visibilityText: { color: Colors.textPrimary, fontSize: 13 }, visibilityTextSelected: { color: Colors.textOnWhite, fontWeight: '700' }, reviewCard: { marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, gap: 7 }, reviewTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.bold }, reviewText: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, error: { color: Colors.error, fontSize: 13 }, publishButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Colors.primary, marginTop: 8 }, publishText: { color: Colors.textOnPrimary, fontSize: 14, fontWeight: Typography.bold }, disabled: { opacity: .55 },
});
