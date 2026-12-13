import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { uuid } from 'expo';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing } from '../../constants/theme';
import { Avatar } from '../ui/Avatar';
import { Header } from '../navigation/Header';
import { VisibilitySelector } from '../ui/VisibilitySelector';
import { useAuth } from '../../context/AuthContext';
import { v2ConnectRepository, CONNECT_STAGES, CONNECT_TYPES, type ConnectAvailability, type ConnectAvailabilityInput, type ConnectRecruitment, type ConnectRecruitmentInput, type ConnectInvitation } from '../../services/v2/connect/v2ConnectRepository';
import type { CollaborationRequest } from '../../services/v2/collaboration/v2CollaborationRepository';

const ROLE_OPTIONS = ['Developer', 'AI/ML Engineer', 'UI/UX Designer', 'Hardware Engineer', 'Researcher', 'Business / Growth'] as const;
type Tab = 'availability' | 'roles';
const emptyAvailability = (): ConnectAvailabilityInput => ({ skills: [], domains: [], collaborationTypes: [], introduction: '', available: true, visibility: 'public' });
const emptyRole = (): ConnectRecruitmentInput => ({ title: '', tagline: '', teamType: 'Hackathon', eventName: '', domain: '', stage: 'Concept', roles: [], skills: [], positions: 1, description: '', visibility: 'public' });
const tokens = (value: string) => [...new Set(value.split(',').map((token) => token.trim()).filter(Boolean))];
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : 'The request failed. Please try again.';
const heading = (label: string) => <Text style={styles.fieldLabel}>{label}</Text>;
const CONNECT_LOAD_TIMEOUT_MS = 15_000;

function withTimeout<T>(task: string, operation: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    operation,
    new Promise<T>((_, reject) => {
      timeout = setTimeout(() => reject(new Error(`${task} timed out. Please retry.`)), CONNECT_LOAD_TIMEOUT_MS);
    }),
  ]).finally(() => { if (timeout) clearTimeout(timeout); });
}

export function V2TeammatesExperience({ onServices }: { onServices: () => void }) {
  const { session } = useAuth();
  const accountId = session?.user.id || '';
  const [tab, setTab] = useState<Tab>('availability');
  const [availability, setAvailability] = useState<ConnectAvailability[]>([]);
  const [roles, setRoles] = useState<ConnectRecruitment[]>([]);
  const [invitations, setInvitations] = useState<ConnectInvitation[]>([]);
  const [inviteBusy, setInviteBusy] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<'' | Tab>('');
  const [availabilityDraft, setAvailabilityDraft] = useState<ConnectAvailabilityInput>(emptyAvailability);
  const [roleDraft, setRoleDraft] = useState<ConnectRecruitmentInput>(emptyRole);
  const [skillsText, setSkillsText] = useState('');
  const [domainsText, setDomainsText] = useState('');
  const [roleSkillsText, setRoleSkillsText] = useState('');
  const [positionsText, setPositionsText] = useState('1');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const roleRequestKey = useRef(uuid.v4());
  const [applyRole, setApplyRole] = useState<ConnectRecruitment | null>(null);
  const [applyMessage, setApplyMessage] = useState('');
  const [selectedApplyRole, setSelectedApplyRole] = useState('');
  const [applyError, setApplyError] = useState('');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applicationStatuses, setApplicationStatuses] = useState<Record<string, string>>({});
  const [manageRole, setManageRole] = useState<ConnectRecruitment | null>(null);
  const [applications, setApplications] = useState<CollaborationRequest[]>([]);
  const [manageError, setManageError] = useState('');
  const [manageBusy, setManageBusy] = useState('');
  const revision = useRef(0);

  const load = useCallback(async (refresh = false) => {
    const request = ++revision.current;
    if (refresh) setRefreshing(true); else setLoading(true);
    setLoadError('');
    const results = await Promise.allSettled([
      withTimeout('Availability', v2ConnectRepository.availability()),
      withTimeout('Open roles', v2ConnectRepository.roles()),
      withTimeout('Invitations', v2ConnectRepository.invitations()),
    ]);
    if (request !== revision.current) return;
    const failures: string[] = [];
    if (results[0].status === 'fulfilled') setAvailability(results[0].value);
    else failures.push(`Availability: ${errorText(results[0].reason)}`);
    if (results[1].status === 'fulfilled') {
      setRoles(results[1].value);
      const statusResults = await Promise.allSettled(results[1].value.filter((role) => role.authorId !== accountId).map(async (role) => [role.id, (await withTimeout('Application status', v2ConnectRepository.applicationStatus(role.id)))?.status || ''] as const));
      if (request === revision.current) setApplicationStatuses(Object.fromEntries(statusResults.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])));
    } else failures.push(`Open roles: ${errorText(results[1].reason)}`);
    if (results[2].status === 'fulfilled') setInvitations(results[2].value);
    else failures.push(`Invitations: ${errorText(results[2].reason)}`);
    if (request === revision.current) { setLoadError(failures.join('\n')); setLoading(false); setRefreshing(false); }
  }, [accountId]);

  useEffect(() => {
    let active = true;
    if (!accountId) {
      setAvailability([]); setRoles([]); setInvitations([]); setApplicationStatuses({});
      setLoadError('Sign in to use Connect.'); setLoading(false); setRefreshing(false);
    } else {
      setAvailability([]); setRoles([]); setInvitations([]); setApplicationStatuses({});
      void Promise.resolve().then(() => { if (active) void load(); });
    }
    return () => { active = false; revision.current++; };
  }, [accountId, load]);

  const ownAvailability = availability.find((row) => row.userId === accountId);
  const openForm = () => {
    setFormError('');
    if (tab === 'availability') {
      const draft = ownAvailability ? { skills: ownAvailability.skills, domains: ownAvailability.domains,
        collaborationTypes: ownAvailability.collaborationTypes, introduction: ownAvailability.introduction,
        available: ownAvailability.available, visibility: ownAvailability.visibility } : emptyAvailability();
      setAvailabilityDraft(draft); setSkillsText(draft.skills.join(', ')); setDomainsText(draft.domains.join(', '));
    } else {
      setRoleDraft(emptyRole()); setRoleSkillsText(''); setPositionsText('1'); roleRequestKey.current = uuid.v4();
    }
    setForm(tab);
  };
  const submit = async () => {
    if (submitLock.current || !form) return;
    submitLock.current = true; setSubmitting(true); setFormError('');
    try {
      if (form === 'availability') {
        const saved = await v2ConnectRepository.saveAvailability({ ...availabilityDraft, skills: tokens(skillsText), domains: tokens(domainsText) });
        setAvailability((rows) => [saved, ...rows.filter((row) => row.userId !== saved.userId)]);
        await load(true);
        setTab('availability');
      } else {
        const saved = await v2ConnectRepository.publish({ ...roleDraft, skills: tokens(roleSkillsText), positions: Number(positionsText) }, roleRequestKey.current);
        setRoles((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
        await load(true);
        setTab('roles');
        roleRequestKey.current = uuid.v4();
      }
      setForm('');
    } catch (cause) { setFormError(errorText(cause)); }
    finally { submitLock.current = false; setSubmitting(false); }
  };

  const sendApplication = async () => {
    if (!applyRole || applyBusy) return;
    setApplyBusy(true); setApplyError('');
    try {
      if (!selectedApplyRole) throw new Error('Select a role.');
      if (applyMessage.trim().length < 10) throw new Error('Introduce yourself in at least 10 characters.');
      await v2ConnectRepository.apply(applyRole.id, selectedApplyRole, applyMessage.trim());
      const status = await v2ConnectRepository.applicationStatus(applyRole.id);
      if (!status || status.status !== 'pending') throw new Error('The application could not be confirmed.');
      setApplicationStatuses((current) => ({ ...current, [applyRole.id]: status.status }));
      setApplyRole(null);
    } catch (cause) { setApplyError(errorText(cause)); }
    finally { setApplyBusy(false); }
  };

  const openApplications = async (role: ConnectRecruitment) => {
    setManageRole(role); setManageError(''); setApplications([]);
    try { setApplications((await v2ConnectRepository.incoming(role.id)).rows); }
    catch (cause) { setManageError(errorText(cause)); }
  };
  const invite = async (recipientId: string) => {
    if (inviteBusy) return;
    setInviteBusy(recipientId); setInviteError('');
    try {
      await v2ConnectRepository.invite(recipientId);
      setInvitations(await v2ConnectRepository.invitations());
    } catch (cause) { setInviteError(errorText(cause)); }
    finally { setInviteBusy(''); }
  };
  const reviewInvitation = async (id: string, accept: boolean) => {
    if (inviteBusy) return;
    setInviteBusy(id); setInviteError('');
    try {
      await v2ConnectRepository.reviewInvitation(id, accept);
      setInvitations(await v2ConnectRepository.invitations());
    } catch (cause) { setInviteError(errorText(cause)); }
    finally { setInviteBusy(''); }
  };
  const review = async (requestId: string, accept: boolean) => {
    if (manageBusy || !manageRole) return;
    setManageBusy(requestId); setManageError('');
    try {
      await v2ConnectRepository.review(requestId, accept);
      setApplications((await v2ConnectRepository.incoming(manageRole.id)).rows);
      await load(true);
    } catch (cause) { setManageError(errorText(cause)); }
    finally { setManageBusy(''); }
  };

  const visibleAvailability = availability.filter((row) => row.userId === accountId || row.available);
  const incomingInvitations = invitations.filter((invite) => invite.recipient_id === accountId && invite.status === 'pending');
  const term = search.trim().toLowerCase();
  const filteredAvailability = visibleAvailability.filter((row) => !term || [row.name,row.college,row.branch,row.introduction,...row.skills,...row.domains,...row.collaborationTypes].join(' ').toLowerCase().includes(term));
  const filteredRoles = roles.filter((row) => !term || [row.title,row.authorName,row.description,row.domain,row.teamType || '',...row.roles,...row.skills].join(' ').toLowerCase().includes(term));

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Header hideGreeting showSearch={false} />
    <View style={styles.container}>
      <View style={styles.mainTabs}>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: false }} onPress={onServices} style={styles.mainTab}><Ionicons name="construct-outline" size={16} color={Colors.textMuted}/><Text style={styles.mainText}>Services</Text></Pressable>
        <View style={[styles.mainTab, styles.mainTabSelected]}><Ionicons name="people-outline" size={16} color={Colors.primary}/><Text style={[styles.mainText, styles.mainTextSelected]}>Teammates</Text></View>
      </View>
      <View style={styles.toolbar}><TextInput accessibilityLabel="Search teammates" value={search} onChangeText={setSearch} placeholder={tab === 'availability' ? 'Search students and skills' : 'Search roles and projects'} placeholderTextColor={Colors.textMuted} style={styles.search}/><Pressable accessibilityRole="button" accessibilityLabel={tab === 'availability' ? 'Edit your availability' : 'Post an open role'} onPress={openForm} style={styles.add}><Ionicons name="add" size={22} color={Colors.textOnPrimary}/></Pressable></View>
      <View style={styles.tabs}>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === 'availability' }} onPress={() => setTab('availability')} style={[styles.tab,tab === 'availability' && styles.tabSelected]}><Text style={[styles.tabText,tab === 'availability' && styles.tabTextSelected]}>Open to Teams</Text></Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === 'roles' }} onPress={() => setTab('roles')} style={[styles.tab,tab === 'roles' && styles.tabSelected]}><Text style={[styles.tabText,tab === 'roles' && styles.tabTextSelected]}>Open Roles</Text></Pressable>
      </View>
      {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
      {inviteError ? <Text accessibilityRole="alert" style={styles.error}>{inviteError}</Text> : null}
      {loading ? <ActivityIndicator color={Colors.primary} style={{ marginTop: 30 }}/> : tab === 'availability' ?
        <FlatList data={filteredAvailability} keyExtractor={(row) => row.userId} refreshing={refreshing} onRefresh={() => void load(true)} contentContainerStyle={styles.list} ListHeaderComponent={incomingInvitations.length ? <View style={styles.invitationHeader}><Text style={styles.fieldLabel}>Invitations</Text>{incomingInvitations.map((invite) => <View key={invite.id} style={styles.application}><Text style={styles.meta}>A student invited you to connect.</Text><View style={styles.actions}><Pressable accessibilityRole="button" disabled={Boolean(inviteBusy)} onPress={() => void reviewInvitation(invite.id,false)} style={styles.secondaryAction}><Text style={styles.actionText}>Decline</Text></Pressable><Pressable accessibilityRole="button" disabled={Boolean(inviteBusy)} onPress={() => void reviewInvitation(invite.id,true)} style={styles.primaryAction}><Text style={styles.primaryText}>Accept</Text></Pressable></View></View>)}</View> : null} ListEmptyComponent={<Text style={styles.empty}>No available students match this search.</Text>} renderItem={({ item }) => <View style={styles.card}>
          <View style={styles.identity}><Avatar uri={item.avatar} name={item.name} size={48}/><View style={styles.identityCopy}><Text style={styles.title}>{item.name}</Text><Text style={styles.muted}>{[item.college,item.branch].filter(Boolean).join(' · ')}</Text></View></View>
          <Text style={styles.badge}>{item.userId === accountId && !item.available ? 'Availability paused' : item.visibility === 'private' ? 'Private availability' : 'Open to Teams'}</Text>
          {item.introduction ? <Text style={styles.body} numberOfLines={3}>{item.introduction}</Text> : null}
          {item.skills.length ? <Text style={styles.meta}>Skills: {item.skills.join(', ')}</Text> : null}
          {item.domains.length ? <Text style={styles.meta}>Domains: {item.domains.join(', ')}</Text> : null}
          {item.collaborationTypes.length ? <Text style={styles.meta}>Interested in: {item.collaborationTypes.join(', ')}</Text> : null}
          <View style={styles.actions}><Pressable accessibilityRole="button" onPress={() => router.push(`/student/real/${item.userId}` as never)} style={styles.secondaryAction}><Text style={styles.actionText}>View Profile</Text></Pressable>{item.userId === accountId ? <Pressable accessibilityRole="button" onPress={openForm} style={styles.primaryAction}><Text style={styles.primaryText}>Edit</Text></Pressable> : <Pressable accessibilityRole="button" disabled={Boolean(inviteBusy) || invitations.some((invite) => invite.sender_id === accountId && invite.recipient_id === item.userId && invite.status === 'pending')} onPress={() => void invite(item.userId)} style={styles.primaryAction}><Text style={styles.primaryText}>{invitations.some((invite) => invite.sender_id === accountId && invite.recipient_id === item.userId && invite.status === 'pending') ? 'Invite sent' : 'Invite / Connect'}</Text></Pressable>}</View>
        </View>} /> :
        <FlatList data={filteredRoles} keyExtractor={(row) => row.id} refreshing={refreshing} onRefresh={() => void load(true)} contentContainerStyle={styles.list} ListEmptyComponent={<Text style={styles.empty}>No open roles match this search.</Text>} renderItem={({ item }) => <View style={styles.card}>
          <Text style={styles.badge}>{item.teamType || 'Recruitment'}{item.stage ? ` · ${item.stage}` : ''}{item.visibility === 'private' ? ' · Private' : ''}</Text>
          <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
          {item.tagline ? <Text style={styles.muted} numberOfLines={2}>{item.tagline}</Text> : null}
          <Text style={styles.muted}>By {item.authorName}{item.authorCollege ? ` · ${item.authorCollege}` : ''}</Text>
          <Text style={styles.body} numberOfLines={3}>{item.description}</Text>
          {item.roles.length ? <Text style={styles.meta}>Roles: {item.roles.join(', ')}</Text> : null}
          {item.skills.length ? <Text style={styles.meta}>Skills: {item.skills.join(', ')}</Text> : null}
          <Text style={styles.meta}>{item.positions} {item.positions === 1 ? 'position' : 'positions'} · {item.domain || 'Domain not specified'}</Text>
          <View style={styles.actions}><Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/v2-content/[id]', params: { id: item.id } } as never)} style={styles.secondaryAction}><Text style={styles.actionText}>View Details</Text></Pressable>{item.authorId === accountId ? <Pressable accessibilityRole="button" onPress={() => void openApplications(item)} style={styles.primaryAction}><Text style={styles.primaryText}>Applications</Text></Pressable> : <Pressable accessibilityRole="button" disabled={Boolean(applicationStatuses[item.id])} onPress={() => { setApplyRole(item); setSelectedApplyRole(item.roles[0] || ''); setApplyMessage(''); setApplyError(''); }} style={[styles.primaryAction, Boolean(applicationStatuses[item.id]) && styles.disabled]}><Text style={styles.primaryText}>{applicationStatuses[item.id] ? `Applied · ${applicationStatuses[item.id]}` : 'Apply'}</Text></Pressable>}</View>
        </View>} />}
    </View>

    <Modal visible={Boolean(form)} transparent animationType="slide" onRequestClose={() => { if (!submitting) setForm(''); }}><View style={styles.scrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheet}>
      <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{form === 'availability' ? ownAvailability ? 'Edit availability' : 'Open to Teams' : 'Post an open role'}</Text><Pressable accessibilityRole="button" disabled={submitting} onPress={() => setForm('')}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.fields}>
        {form === 'availability' ? <>
          {heading('Skills')}<TextInput value={skillsText} onChangeText={setSkillsText} placeholder="React, UI design, research" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Interested domains')}<TextInput value={domainsText} onChangeText={setDomainsText} placeholder="HealthTech, Robotics" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Collaboration interests')}<View style={styles.choices}>{CONNECT_TYPES.map((type) => <Pressable key={type} accessibilityRole="checkbox" accessibilityState={{ checked: availabilityDraft.collaborationTypes.includes(type) }} onPress={() => setAvailabilityDraft((draft) => ({ ...draft, collaborationTypes: draft.collaborationTypes.includes(type) ? draft.collaborationTypes.filter((value) => value !== type) : [...draft.collaborationTypes,type] }))} style={[styles.choice,availabilityDraft.collaborationTypes.includes(type) && styles.choiceSelected]}><Text style={styles.choiceText}>{type}</Text></Pressable>)}</View>
          {heading('Short introduction')}<TextInput value={availabilityDraft.introduction} onChangeText={(value) => setAvailabilityDraft((draft) => ({ ...draft, introduction: value }))} multiline maxLength={1000} placeholder="Tell teams what you want to work on" placeholderTextColor={Colors.textMuted} style={[styles.input,styles.textarea]}/>
          <View style={styles.switchRow}><Text style={styles.fieldLabel}>Available now</Text><Switch value={availabilityDraft.available} onValueChange={(value) => setAvailabilityDraft((draft) => ({ ...draft, available: value }))} trackColor={{ true: Colors.primary }}/></View>
          <VisibilitySelector compactSegmented value={availabilityDraft.visibility} onChange={(value) => setAvailabilityDraft((draft) => ({ ...draft, visibility: value === 'private' ? 'private' : 'public' }))}/>
        </> : <>
          {heading('Team / Project Name')}<TextInput value={roleDraft.title} onChangeText={(value) => setRoleDraft((draft) => ({ ...draft, title: value }))} maxLength={120} placeholder="e.g. Campus navigation app" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Short Tagline')}<TextInput value={roleDraft.tagline} onChangeText={(value) => setRoleDraft((draft) => ({ ...draft, tagline: value }))} maxLength={160} placeholder="What are you building?" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Team Type')}<View style={styles.choices}>{CONNECT_TYPES.map((type) => <Pressable key={type} accessibilityRole="radio" accessibilityState={{ checked: roleDraft.teamType === type }} onPress={() => setRoleDraft((draft) => ({ ...draft, teamType: type }))} style={[styles.choice,roleDraft.teamType === type && styles.choiceSelected]}><Text style={styles.choiceText}>{type}</Text></Pressable>)}</View>
          {heading('Target Hackathon / Event (optional)')}<TextInput value={roleDraft.eventName} onChangeText={(value) => setRoleDraft((draft) => ({ ...draft, eventName: value }))} maxLength={120} placeholder="e.g. TreeHacks" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Project Domain')}<TextInput value={roleDraft.domain} onChangeText={(value) => setRoleDraft((draft) => ({ ...draft, domain: value }))} maxLength={120} placeholder="e.g. HealthTech" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Project Stage')}<View style={styles.choices}>{CONNECT_STAGES.map((stage) => <Pressable key={stage} accessibilityRole="radio" accessibilityState={{ checked: roleDraft.stage === stage }} onPress={() => setRoleDraft((draft) => ({ ...draft, stage }))} style={[styles.choice,roleDraft.stage === stage && styles.choiceSelected]}><Text style={styles.choiceText}>{stage}</Text></Pressable>)}</View>
          {heading('Roles Required')}<View style={styles.choices}>{ROLE_OPTIONS.map((role) => <Pressable key={role} accessibilityRole="checkbox" accessibilityState={{ checked: roleDraft.roles.includes(role) }} onPress={() => setRoleDraft((draft) => ({ ...draft, roles: draft.roles.includes(role) ? draft.roles.filter((value) => value !== role) : [...draft.roles,role] }))} style={[styles.choice,roleDraft.roles.includes(role) && styles.choiceSelected]}><Text style={styles.choiceText}>{role}</Text></Pressable>)}</View>
          {heading('Required Skills')}<TextInput value={roleSkillsText} onChangeText={setRoleSkillsText} placeholder="React, Figma, Python" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Number of Open Positions')}<TextInput value={positionsText} onChangeText={setPositionsText} keyboardType="number-pad" placeholder="1" placeholderTextColor={Colors.textMuted} style={styles.input}/>
          {heading('Team Mission / Description')}<TextInput value={roleDraft.description} onChangeText={(value) => setRoleDraft((draft) => ({ ...draft, description: value }))} multiline maxLength={2000} placeholder="Describe the mission and what teammates will do" placeholderTextColor={Colors.textMuted} style={[styles.input,styles.textarea]}/>
          <VisibilitySelector compactSegmented value={roleDraft.visibility} onChange={(value) => setRoleDraft((draft) => ({ ...draft, visibility: value === 'private' ? 'private' : 'public' }))}/>
        </>}
      </ScrollView>
      {formError ? <Text accessibilityRole="alert" style={styles.error}>{formError}</Text> : null}
      <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void submit()} style={[styles.publish,submitting && styles.disabled]}>{submitting ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>{form === 'availability' ? 'Save availability' : 'Publish role'}</Text>}</Pressable>
    </KeyboardAvoidingView></View></Modal>

    <Modal visible={Boolean(applyRole)} transparent animationType="slide" onRequestClose={() => { if (!applyBusy) setApplyRole(null); }}><View style={styles.scrim}><View style={styles.sheet}><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Apply to {applyRole?.title}</Text><Pressable onPress={() => setApplyRole(null)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View><ScrollView contentContainerStyle={styles.fields}>{heading('Choose a role')}<View style={styles.choices}>{applyRole?.roles.map((role) => <Pressable key={role} onPress={() => setSelectedApplyRole(role)} style={[styles.choice,selectedApplyRole === role && styles.choiceSelected]}><Text style={styles.choiceText}>{role}</Text></Pressable>)}</View>{heading('Introduction')}<TextInput value={applyMessage} onChangeText={setApplyMessage} multiline maxLength={2000} placeholder="Tell the founder about your skills" placeholderTextColor={Colors.textMuted} style={[styles.input,styles.textarea]}/></ScrollView>{applyError ? <Text accessibilityRole="alert" style={styles.error}>{applyError}</Text> : null}<Pressable accessibilityRole="button" disabled={applyBusy} onPress={() => void sendApplication()} style={[styles.publish,applyBusy && styles.disabled]}>{applyBusy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>Submit application</Text>}</Pressable></View></View></Modal>

    <Modal visible={Boolean(manageRole)} transparent animationType="slide" onRequestClose={() => setManageRole(null)}><View style={styles.scrim}><View style={styles.sheet}><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Applications</Text><Pressable onPress={() => setManageRole(null)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View><ScrollView contentContainerStyle={styles.fields}>{applications.length ? applications.map((request) => <View key={request.id} style={styles.application}><Text style={styles.body}>{request.requested_role || 'Teammate'} · {request.status}</Text>{request.message ? <Text style={styles.meta}>{request.message}</Text> : null}{request.status === 'pending' ? <View style={styles.actions}><Pressable disabled={Boolean(manageBusy)} onPress={() => void review(request.id,false)} style={styles.secondaryAction}><Text style={styles.actionText}>Reject</Text></Pressable><Pressable disabled={Boolean(manageBusy)} onPress={() => void review(request.id,true)} style={styles.primaryAction}><Text style={styles.primaryText}>Accept</Text></Pressable></View> : null}</View>) : <Text style={styles.empty}>No applications yet.</Text>}</ScrollView>{manageError ? <Text accessibilityRole="alert" style={styles.error}>{manageError}</Text> : null}</View></View></Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.screenPadding },
  mainTabs: { flexDirection: 'row', gap: 6 }, mainTab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderBottomWidth: 2, borderBottomColor: 'transparent' }, mainTabSelected: { borderBottomColor: Colors.primary }, mainText: { color: Colors.textMuted, fontSize: 13 }, mainTextSelected: { color: Colors.textPrimary },
  toolbar: { flexDirection: 'row', gap: 8, paddingVertical: 8 }, search: { flex: 1, minHeight: 44, color: Colors.textPrimary, backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: Colors.border }, add: { width: 44, height: 44, borderRadius: 12, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 8 }, tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border }, tabSelected: { backgroundColor: Colors.primarySubtle, borderColor: Colors.primaryBorder }, tabText: { color: Colors.textMuted, fontSize: 13, fontWeight: Typography.medium }, tabTextSelected: { color: Colors.primary },
  list: { paddingBottom: 28, gap: 12, flexGrow: 1 }, card: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 16, padding: 14, gap: 9 }, identity: { flexDirection: 'row', alignItems: 'center', gap: 10 }, identityCopy: { flex: 1 }, title: { color: Colors.textPrimary, fontSize: 18, fontWeight: Typography.semiBold }, muted: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, body: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 }, meta: { color: Colors.textSecondary, fontSize: 12, lineHeight: 18 }, badge: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, empty: { color: Colors.textMuted, textAlign: 'center', padding: 30 }, error: { color: Colors.error, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 }, secondaryAction: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.surfaceElevated, paddingHorizontal: 8 }, primaryAction: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.primary, paddingHorizontal: 8 }, actionText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, primaryText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, disabled: { opacity: 0.5 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.7)' }, sheet: { maxHeight: '90%', minHeight: 220, backgroundColor: Colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 24 }, sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12 }, sheetTitle: { color: Colors.textPrimary, fontSize: 18, fontWeight: Typography.bold, flex: 1 }, fields: { paddingBottom: 22, gap: 8 }, fieldLabel: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold, marginTop: 8 }, input: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated, color: Colors.textPrimary, paddingHorizontal: 12, paddingVertical: 8 }, textarea: { minHeight: 100, textAlignVertical: 'top' }, choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, choice: { minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, justifyContent: 'center' }, choiceSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySubtle }, choiceText: { color: Colors.textPrimary, fontSize: 12 }, switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, publish: { minHeight: 50, backgroundColor: Colors.primary, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, application: { borderBottomWidth: 1, borderBottomColor: Colors.border, paddingVertical: 12, gap: 7 },
});
