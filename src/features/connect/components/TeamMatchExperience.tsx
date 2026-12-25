import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Colors, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { v2SwipeRepository } from '@/services/v2/discovery/v2SwipeRepository';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { v2CollaborationRepository, type CollaborationRequest, type PublicApplicantProfile } from '@/services/v2/collaboration/v2CollaborationRepository';
import type { StudentTeamOpening } from '@/services/studentCommunityService';
import { Avatar } from '@/components/ui/Avatar';
import { ListRowSkeleton, SwipeDeckSkeleton } from '@/components/ui/Skeleton';
import { SwipeCardDeck, DeckProgressBar, connectDeckStyles } from '@/components/discovery/SwipeCardDeck';
import { appAlert } from '@/utils/appAlert';
import { rankByProfile } from '@/features/connect/utils/profileRelevance';
import { v2FeedRepository } from '@/services/v2/content/v2FeedRepository';

type Member = { id: string; name: string; role: string; avatar: string | null; college: string | null; degree: string | null; branch: string | null };
type DetailTab = 'Project' | 'People' | 'Commitment';
const DEFAULT_MESSAGE = 'I am interested in joining your team.';
const text = (value?: string | null) => value?.trim() || '';
const dateRange = (start?: string | null, end?: string | null) => [start, end].filter(Boolean).map((value) => new Date(value!).toLocaleDateString()).join(' – ');

export function TeamMatchExperience({ searchTerm = '' }: { searchTerm?: string }) {
  const { session } = useAuth();
  const { user } = useApp();
  const { width } = useWindowDimensions();
  const recommendationProfile = useMemo(() => ({
    skills: user.skills,
    interests: user.interests,
    shortBio: user.shortBio,
    goals: user.goals,
  }), [user.skills, user.interests, user.shortBio, user.goals]);
  const userId = session?.user.id || '';
  const [openings, setOpenings] = useState<StudentTeamOpening[]>([]);
  const [recommendedIds, setRecommendedIds] = useState<string[]>([]);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [passed, setPassed] = useState<string[]>([]);
  const [detail, setDetail] = useState<StudentTeamOpening | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('Project');
  const [members, setMembers] = useState<Member[]>([]);
  const [membersBusy, setMembersBusy] = useState(false);
  const [application, setApplication] = useState<StudentTeamOpening | null>(null);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [evidence, setEvidence] = useState('');
  const [availabilityConfirmed, setAvailabilityConfirmed] = useState(false);
  const [termsAcknowledged, setTermsAcknowledged] = useState(false);
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applicantProfile, setApplicantProfile] = useState<PublicApplicantProfile | null>(null);
  const [existingStatus, setExistingStatus] = useState<Record<string, string>>({});
  const [applications, setApplications] = useState<CollaborationRequest[]>([]);
  const [applicantProfiles, setApplicantProfiles] = useState<Record<string, PublicApplicantProfile>>({});
  const [management, setManagement] = useState<StudentTeamOpening | null>(null);
  const [managementError, setManagementError] = useState('');
  const [reviewBusy, setReviewBusy] = useState('');
  const loadRequest = useRef(0);
  const loadingMoreRef = useRef(false);

  const load = useCallback(async (offset = 0, append = false) => {
    const request = ++loadRequest.current;
    if (append) { loadingMoreRef.current = true; setLoadingMore(true); }
    else { loadingMoreRef.current = false; setLoading(true); setError(''); }
    try {
      if (!append && !searchTerm.trim()) {
        try { setRecommendedIds((await v2FeedRepository.recommended({ surface: 'connect', kind: 'team_opening', limit: 20, refresh: true })).items.map((item) => item.content.id)); }
        catch { setRecommendedIds([]); }
      }
      const page = await v2SwipeRepository.teamOpenings({ offset, limit: 20 });
      if (request !== loadRequest.current) return;
      const rows = page.items.filter((row) => row.contentKind === 'team_opening' && row.teamId);
      setOpenings((current) => append ? [...current, ...rows] : rows);
      setNextOffset(page.nextOffset);
      setHasMore(page.hasMore);
      const statusRows = await Promise.allSettled(rows.filter((row) => row.authorId !== userId).map(async (row) => [row.id.replace(/^v2:/, ''), (await v2CollaborationRepository.status({ source: 'v2', id: row.id.replace(/^v2:/, ''), contentType: 'team_opening' }))?.status || ''] as const));
      if (request !== loadRequest.current) return;
      const statuses = Object.fromEntries(statusRows.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []));
      setExistingStatus((current) => append ? { ...current, ...statuses } : statuses);
    } catch (cause) { if (request === loadRequest.current) setError(cause instanceof Error ? cause.message : 'Team openings could not be loaded.'); }
    finally {
      if (request === loadRequest.current) {
        setLoading(false);
        setLoadingMore(false);
        loadingMoreRef.current = false;
      }
    }
  }, [searchTerm, userId]);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  const matching = useMemo(() => {
    const ranked = rankByProfile(openings.filter((row) => {
    const term = searchTerm.trim().toLowerCase();
    return !term || [row.teamTitle, row.contentTitle, row.projectSummary, row.description, row.roleTitle, row.eventName, row.author.name, ...row.skillsNeeded].join(' ').toLowerCase().includes(term);
  }), recommendationProfile, (row) => ({
    skills: row.skillsNeeded,
    tags: [...(row.tags || []), row.category || ''],
    roles: row.rolesNeeded || [row.roleTitle],
    text: [row.teamTitle || '', row.contentTitle || '', row.projectSummary || '', row.description, row.roleTitle, row.eventName, row.responsibilities || ''],
    }));
    if (!recommendedIds.length || searchTerm.trim()) return ranked;
    const order = new Map(recommendedIds.map((id, index) => [id, index]));
    return [...ranked].sort((a, b) => (order.get(a.id.replace(/^v2:/, '')) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id.replace(/^v2:/, '')) ?? Number.MAX_SAFE_INTEGER));
  }, [openings, recommendationProfile, recommendedIds, searchTerm]);
  const visible = useMemo(() => matching.filter((row) => !passed.includes(row.id)), [matching, passed]);
  const passedInMatching = Math.max(0, matching.length - visible.length);
  const current = visible[0];
  const loadMore = useCallback(() => {
    if (!hasMore || loading || loadingMore || loadingMoreRef.current) return;
    void load(nextOffset, true);
  }, [hasMore, load, loading, loadingMore, nextOffset]);
  useEffect(() => {
    if (loading || loadingMore || !hasMore || error || visible.length > 3) return;
    const timer = setTimeout(loadMore, 0);
    return () => clearTimeout(timer);
  }, [error, hasMore, loadMore, loading, loadingMore, visible.length]);
  const pass = (row: StudentTeamOpening) => setPassed((ids) => ids.includes(row.id) ? ids : [...ids, row.id]);
  const openDetail = async (row: StudentTeamOpening) => {
    setDetail(row); setDetailTab('Project'); setMembers([]); setMembersBusy(true);
    try {
      const v2 = v2ReadRepository.schema() as any;
      const { data: membership, error: memberError } = await v2.from('team_members').select('user_id,role').eq('team_id', row.teamId);
      if (memberError) throw memberError;
      const { data: team, error: teamError } = await v2.from('teams').select('owner_id').eq('id', row.teamId).maybeSingle();
      if (teamError) throw teamError;
      const ids = [...new Set([...(membership || []).map((item: any) => item.user_id), team?.owner_id].filter(Boolean))];
      const { data: profiles, error: profileError } = ids.length ? await v2.from('profiles').select('auth_user_id,username,first_name,middle_name,last_name,avatar_url,college,degree,branch').in('auth_user_id', ids) : { data: [], error: null };
      if (profileError) throw profileError;
      const byId = new Map((profiles || []).map((profile: any) => [profile.auth_user_id, profile]));
      const all = ids.map((id) => {
        const profile: any = byId.get(id);
        const member = (membership || []).find((item: any) => item.user_id === id);
        return profile ? { id, name: [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ') || 'Student', role: id === team?.owner_id ? 'Team leader' : member?.role || 'Member', avatar: profile.avatar_url, college: profile.college, degree: profile.degree, branch: profile.branch } : null;
      }).filter((item): item is Member => Boolean(item));
      setMembers(all);
    } catch (cause) { setManagementError(cause instanceof Error ? cause.message : 'Team member details could not be loaded.'); }
    finally { setMembersBusy(false); }
  };
  const openApply = async (row: StudentTeamOpening) => {
    if (row.authorId === userId) { appAlert('Your team opening', 'Use the team recruitment dashboard to review applicants.'); return; }
    if (existingStatus[row.id.replace(/^v2:/, '')]) { appAlert('Already applied', `Your application is ${existingStatus[row.id.replace(/^v2:/, '')]}.`); return; }
    try {
      const status = await v2CollaborationRepository.status({ source: 'v2', id: row.id.replace(/^v2:/, ''), contentType: 'team_opening' });
      if (status) { setExistingStatus((value) => ({ ...value, [row.id.replace(/^v2:/, '')]: status.status })); appAlert('Already applied', `Your application is ${status.status}.`); return; }
      const v2 = v2ReadRepository.schema() as any;
      const membership = await v2.from('team_members').select('team_id').eq('team_id', row.teamId).eq('user_id', userId).maybeSingle();
      if (membership.error) throw membership.error;
      if (membership.data) { appAlert('Already on this team', 'You are already a member of this team.'); return; }
      const profile = (await v2CollaborationRepository.applicantProfiles([userId]))[0] || null;
      setApplicantProfile(profile); setMessage(DEFAULT_MESSAGE); setEvidence(''); setAvailabilityConfirmed(false); setTermsAcknowledged(false); setApplyError(''); setApplication(row);
    } catch (cause) { appAlert('Could not start application', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const submitApplication = async () => {
    if (!application || applyBusy) return;
    if (!availabilityConfirmed || !termsAcknowledged) { setApplyError('Confirm your availability and acknowledge the team terms before submitting.'); return; }
    if (message.trim().length < 10) { setApplyError('Write an introduction of at least 10 characters.'); return; }
    if (evidence.trim() && !/^https?:\/\//i.test(evidence.trim())) { setApplyError('Use a valid http or https portfolio link.'); return; }
    setApplyBusy(true); setApplyError('');
    try {
      const id = application.id.replace(/^v2:/, '');
      await v2CollaborationRepository.submitTeamApplication({ source: 'v2', id, contentType: 'team_opening' }, application.roleTitle, message.trim(), { availabilityConfirmed, termsAcknowledged, evidenceUrl: evidence.trim() || null });
      const saved = await v2CollaborationRepository.status({ source: 'v2', id, contentType: 'team_opening' });
      if (!saved || saved.status !== 'pending') throw new Error('The application was sent but could not be confirmed from the server. Refresh to check its status.');
      setExistingStatus((value) => ({ ...value, [id]: saved.status })); setPassed((ids) => ids.includes(application.id) ? ids : [...ids, application.id]); setApplication(null);
      appAlert('Application sent', 'Your application is pending team review. You have not joined the team.');
      void load();
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : '';
      setApplyError(reason || 'Application could not be submitted. Please retry.');
    }
    finally { setApplyBusy(false); }
  };
  const openManagement = async (row: StudentTeamOpening) => {
    setManagement(row); setApplications([]); setManagementError('');
    try {
      const rows = (await v2CollaborationRepository.incoming(row.id.replace(/^v2:/, ''))).rows;
      setApplications(rows);
      const profiles = await v2CollaborationRepository.applicantProfiles(rows.map((request) => request.applicant_id));
      setApplicantProfiles(Object.fromEntries(profiles.map((profile) => [profile.authUserId, profile])));
    }
    catch (cause) { setManagementError(cause instanceof Error ? cause.message : 'Applicants could not be loaded.'); }
  };
  const review = async (requestId: string, accept: boolean) => {
    setReviewBusy(requestId); setManagementError('');
    try { await v2CollaborationRepository.review(requestId, accept); if (management) setApplications((await v2CollaborationRepository.incoming(management.id.replace(/^v2:/, ''))).rows); await load(); }
    catch (cause) { setManagementError(cause instanceof Error ? cause.message : 'Decision could not be saved. Refresh to check current seats.'); }
    finally { setReviewBusy(''); }
  };
  const dismissDetails = useCallback(() => setDetail(null), []);
  const dragDown = Gesture.Pan().activeOffsetY(14).failOffsetX([-18, 18]).onEnd((event) => { if (event.translationY > 70) runOnJS(dismissDetails)(); });

  const info = (label: string, value?: string | null) => text(value) ? <View key={label} style={styles.info}><Text style={styles.label}>{label}</Text><Text style={styles.value}>{text(value)}</Text></View> : null;
  const toggle = (checked: boolean, set: (value: boolean) => void, label: string) => <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => set(!checked)} style={styles.checkRow}><Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? Colors.primary : Colors.textMuted}/><Text style={styles.value}>{label}</Text></Pressable>;

  return <View style={connectDeckStyles.root}>
    {loading ? <View style={connectDeckStyles.deck}><SwipeDeckSkeleton variant="team" /></View> : error ? <View style={styles.center}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.button}><Text style={styles.buttonText}>Retry</Text></Pressable></View> : !current ? <View style={styles.center}><Ionicons name="people-outline" size={34} color={Colors.textMuted}/><Text style={styles.headingSmall}>{hasMore ? 'Finding more open roles' : searchTerm.trim() ? 'No teams match your search' : openings.length ? 'You’re all caught up' : 'No teams available'}</Text><Text style={styles.muted}>{hasMore ? 'Loading the next set of roles for you to explore.' : searchTerm.trim() ? 'Try another team, project, event, or skill.' : openings.length ? 'Refresh to check for new team openings.' : 'Teams with active openings will appear here when they are recruiting.'}</Text>{loadingMore ? <ActivityIndicator color={Colors.primary}/> : <Pressable accessibilityRole="button" onPress={() => hasMore ? loadMore() : void load()} style={styles.button}><Text style={styles.buttonText}>{hasMore ? 'Load more roles' : 'Refresh teams'}</Text></Pressable>}</View> : <>
      <DeckProgressBar
        completed={passedInMatching}
        total={matching.length}
        text={`${Math.min(passedInMatching + 1, matching.length)} of ${matching.length} roles`}
      />
      <View style={connectDeckStyles.deck}>
        <SwipeCardDeck itemKey={current.id} disabled={applyBusy || Boolean(application)} canSwipeRight={current.authorId !== userId} onPass={() => pass(current)} onInterested={() => void openApply(current)} interestedLabel="Apply" onView={() => void openDetail(current)} viewLabel="Details" viewIcon="people-outline" rightIcon="paper-plane-outline" equalActions ownerActions={current.authorId === userId ? [
          { label: 'Edit', onPress: () => router.push(`/team-opening/${current.id.replace(/^v2:/, '')}` as never) },
          { label: 'Requests', onPress: () => void openManagement(current) },
          { label: 'Manage', primary: true, onPress: () => router.push('/teams/mine' as never) },
        ] : undefined} style={connectDeckStyles.frame}>
          <View style={styles.cardLayout}><ScrollView style={connectDeckStyles.cardScroll} contentContainerStyle={[styles.cardContent, { paddingHorizontal: width < 360 ? 18 : 22 }]} showsVerticalScrollIndicator={false}>
          <View style={styles.statusLine}><Text style={styles.status}>{current.authorId === userId ? 'Your Team' : 'RECRUITING'}</Text><Text style={styles.statusMeta}>{current.openings == null ? '' : `${current.openings} ${current.openings === 1 ? 'seat' : 'seats'} for this role`}</Text></View>
          <Text style={styles.event}>{current.eventName || 'Event not specified'}{current.eventOrganizer ? ` · ${current.eventOrganizer}` : ''}</Text>
          <Text style={styles.team}>{current.teamTitle || 'Team details unavailable'}</Text>
          <Text style={styles.memberCount}>{current.teamSize == null ? '' : `${current.teamSize} ${current.teamSize === 1 ? 'member' : 'members'}`}{current.teamTargetSize ? `${current.teamSize == null ? '' : ' · '}target ${current.teamTargetSize}` : ''}</Text>
          <Text style={styles.project}>{current.teamProjectTitle || current.contentTitle || current.roleTitle}</Text>
          <Text style={styles.body}>{current.projectSummary || current.description || 'No project summary has been provided.'}</Text>
          <View style={styles.roleBox}><Text style={styles.label}>OPEN ROLE</Text><Text style={styles.role}>{current.roleTitle || 'Role not specified'}</Text>{current.responsibilities ? <Text style={styles.muted} numberOfLines={3}>{current.responsibilities}</Text> : null}</View>
          {(current.teamSize != null || current.hoursPerWeekMin != null || current.hoursPerWeekMax != null) ? <View style={styles.statRow}>{current.teamSize != null ? <Text style={styles.stat}>Team size · {current.teamSize}{current.teamTargetSize ? ` / ${current.teamTargetSize}` : ''}</Text> : null}{current.hoursPerWeekMin != null || current.hoursPerWeekMax != null ? <Text style={styles.stat}>Time · {current.hoursPerWeekMin != null && current.hoursPerWeekMax != null && current.hoursPerWeekMin === current.hoursPerWeekMax ? `${current.hoursPerWeekMin} hrs/week` : `${current.hoursPerWeekMin ?? current.hoursPerWeekMax}–${current.hoursPerWeekMax ?? current.hoursPerWeekMin} hrs/week`}</Text> : null}</View> : null}
          {current.skillsNeeded.length ? <><Text style={styles.label}>REQUIRED SKILLS</Text><View style={styles.chips}>{[...new Map(current.skillsNeeded.map((skill) => [skill.trim().toLocaleLowerCase(), skill.trim()])).values()].filter(Boolean).map((skill) => <Text key={skill.toLocaleLowerCase()} style={styles.chip}>{skill}</Text>)}</View></> : null}
          {dateRange(current.preparationStartsAt, current.preparationEndsAt) || current.meetingSchedule ? <Text style={styles.muted}>Preparation: {dateRange(current.preparationStartsAt, current.preparationEndsAt) || current.meetingSchedule}</Text> : null}
          <Text style={styles.muted}>Team leader: {current.author.name || 'Not provided'}</Text><Text style={styles.muted}>{formatAcademicInfo({ college: current.author.college, degree: current.author.degree, branch: current.author.branch })}</Text>
        </ScrollView></View>
        </SwipeCardDeck>
      </View>
    </>}

    <Modal visible={Boolean(detail)} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setDetail(null)}>
      <SafeAreaView style={styles.modal}>
        <View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.kicker}>{detail?.eventName || 'TEAM DETAILS'}</Text><Text style={styles.headingSmall} numberOfLines={1}>{detail?.teamTitle || detail?.contentTitle}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close team details" onPress={() => setDetail(null)} style={styles.close}><Ionicons name="close" size={24} color={Colors.textPrimary}/></Pressable></View>
        <View style={styles.tabRow}>{(['Project', 'People', 'Commitment'] as DetailTab[]).map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: detailTab === tab }} onPress={() => setDetailTab(tab)} style={[styles.tab, detailTab === tab && styles.tabActive]}><Text style={[styles.tabText, detailTab === tab && styles.tabTextActive]}>{tab}</Text></Pressable>)}</View>
        <GestureDetector gesture={dragDown}><View accessibilityLabel="Swipe down to close details" style={[styles.grabber, { height: 40 }]}><View style={styles.grabberBar}/></View></GestureDetector>
        <ScrollView key={detailTab} contentContainerStyle={styles.detailContent}>
          {detailTab === 'Project' && detail ? <>
            {info('Problem statement', detail.problemStatement)}{info('Project summary', detail.projectSummary || detail.description)}{info('Goals', detail.proposedSolution)}{info('Progress', detail.projectStage || detail.stage)}{info('Technologies', detail.skillsNeeded.join(', ') || null)}
            {info('Event organizer', detail.eventOrganizer)}{info('Event dates', dateRange(detail.eventStartsAt, detail.eventEndsAt))}{info('Format', detail.eventFormat)}{info('Location', detail.eventLocation)}{info('Eligibility', detail.eligibilityRequirements)}{info('Open role', detail.roleTitle)}{info('Responsibilities', detail.responsibilities)}
            {detail.eventUrl && /^https?:\/\//i.test(detail.eventUrl) ? <Pressable onPress={() => void Linking.openURL(detail.eventUrl!)} style={styles.link}><Text style={styles.linkText}>Official event website</Text><Ionicons name="open-outline" size={16} color={Colors.primary}/></Pressable> : <Text style={styles.muted}>Official event URL not provided.</Text>}
            {detail.links?.filter((url) => /^https?:\/\//i.test(url) && url !== detail.eventUrl).map((url) => <Pressable key={url} onPress={() => void Linking.openURL(url)} style={styles.link}><Text style={styles.linkText}>{url}</Text><Ionicons name="open-outline" size={16} color={Colors.primary}/></Pressable>)}
          </> : null}
          {detailTab === 'People' && detail ? <>
            {membersBusy ? <ListRowSkeleton count={3} avatarSize={42} lines={2} showTrailing={false} /> : members.length ? members.map((person) => <View key={person.id} style={styles.person}><Avatar uri={person.avatar || undefined} name={person.name} size={42}/><View style={{ flex: 1 }}><Text style={styles.value}>{person.name}</Text><Text style={styles.muted}>{person.role} · {formatAcademicInfo({ college: person.college, degree: person.degree, branch: person.branch }) || 'Public profile details not provided.'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`View ${person.name}'s public profile`} onPress={() => router.push(`/student/real/${person.id}` as never)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.surface }}><Ionicons name="open-outline" size={16} color={Colors.primary}/></Pressable></View>) : <Text style={styles.muted}>No public team member profiles are available.</Text>}
            {!members.some((person) => person.id === detail.authorId) ? info('Team leader', detail.author.name) : null}{info('Seats for this role', detail.openings == null ? null : String(detail.openings))}
          </> : null}
          {detailTab === 'Commitment' && detail ? <>
            {info('Preparation period', dateRange(detail.preparationStartsAt, detail.preparationEndsAt))}{info('Attendance requirements', detail.attendanceRequirements)}{info('Hours per week', detail.hoursPerWeekMin != null || detail.hoursPerWeekMax != null ? `${detail.hoursPerWeekMin ?? detail.hoursPerWeekMax}–${detail.hoursPerWeekMax ?? detail.hoursPerWeekMin}` : null)}{info('Meeting schedule', detail.meetingSchedule)}{info('Expectations', detail.teamExpectations)}{info('Contribution responsibilities', detail.responsibilities)}{info('Credit and ownership', detail.creditAndOwnershipTerms)}{info('Expenses and cost sharing', detail.expenseTerms)}{info('Application deadline', detail.applicationDeadline ? new Date(detail.applicationDeadline).toLocaleString() : null)}{info('Application instructions', detail.applicationInstructions)}
          </> : null}
        </ScrollView>
        {detail?.authorId === userId ? <Pressable accessibilityRole="button" onPress={() => { setDetail(null); void openManagement(detail); }} style={styles.bottomAction}><Text style={styles.buttonText}>Manage applicants</Text></Pressable> : <Pressable accessibilityRole="button" onPress={() => { const row = detail; setDetail(null); if (row) void openApply(row); }} style={styles.bottomAction}><Text style={styles.buttonText}>Apply for {detail?.roleTitle}</Text></Pressable>}
      </SafeAreaView>
    </Modal>

    <Modal visible={Boolean(application)} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!applyBusy) setApplication(null); }}>
      <SafeAreaView style={styles.modal}><View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.kicker}>APPLICATION</Text><Text style={styles.headingSmall}>{application?.teamTitle}</Text><Text style={styles.muted}>{application?.roleTitle}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close application" disabled={applyBusy} onPress={() => setApplication(null)} style={styles.close}><Ionicons name="close" size={24} color={Colors.textPrimary}/></Pressable></View>
        <ScrollView contentContainerStyle={styles.detailContent} keyboardShouldPersistTaps="handled"><Text style={styles.label}>YOUR PUBLIC PROFILE</Text><Text style={styles.value}>{applicantProfile?.displayName || 'Student'} · {formatAcademicInfo({ college: applicantProfile?.college, degree: applicantProfile?.degree, branch: applicantProfile?.branch }) || 'Public academic profile details not provided.'}</Text>{applicantProfile?.publicProfileSkills.length ? <Text style={styles.muted}>Skills: {applicantProfile.publicProfileSkills.join(', ')}</Text> : <Text style={styles.muted}>No public skills are listed yet.</Text>}<Text style={styles.muted}>Your public profile is available to the team leader with this application.</Text><Text style={styles.label}>PORTFOLIO OR PROJECT EVIDENCE (OPTIONAL)</Text><TextInput accessibilityLabel="Portfolio evidence URL" value={evidence} onChangeText={setEvidence} autoCapitalize="none" keyboardType="url" placeholder="https://…" placeholderTextColor={Colors.textMuted} style={styles.input}/><Text style={styles.label}>INTRODUCTION</Text><TextInput accessibilityLabel="Application introduction" value={message} onChangeText={setMessage} multiline maxLength={2000} style={[styles.input, styles.message]}/>{toggle(availabilityConfirmed, setAvailabilityConfirmed, 'I confirm I can meet the stated time and attendance requirements.')}{toggle(termsAcknowledged, setTermsAcknowledged, 'I have read and acknowledge the team expectations, credit, and expense terms.')}{application?.applicationInstructions ? info('Application instructions', application.applicationInstructions) : null}</ScrollView>
        {applyError ? <Text accessibilityRole="alert" style={styles.error}>{applyError}</Text> : null}<Pressable accessibilityRole="button" disabled={applyBusy} onPress={() => void submitApplication()} style={[styles.bottomAction, applyBusy && { opacity: 0.6 }]}>{applyBusy ? <ActivityIndicator color="#FFFFFF"/> : <Text style={styles.buttonText}>Send application</Text>}</Pressable>
      </SafeAreaView>
    </Modal>

    <Modal visible={Boolean(management)} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setManagement(null)}>
      <SafeAreaView style={styles.modal}><View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.kicker}>TEAM DASHBOARD</Text><Text style={styles.headingSmall}>{management?.teamTitle}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close applicant dashboard" onPress={() => setManagement(null)} style={styles.close}><Ionicons name="close" size={24} color={Colors.textPrimary}/></Pressable></View>
        <ScrollView contentContainerStyle={styles.detailContent}>{info('Opening', management?.roleTitle)}{info('Seats', management?.openings == null ? null : String(management.openings))}{managementError ? <Text accessibilityRole="alert" style={styles.error}>{managementError}</Text> : null}{applications.length ? applications.map((request) => { const profile = applicantProfiles[request.applicant_id]; return <View key={request.id} style={styles.applicant}><Text style={styles.value}>{profile?.displayName || 'Applicant'} · {request.requested_role || 'Role'} · {request.status}</Text><Text style={styles.muted}>{formatAcademicInfo({ college: profile?.college, degree: profile?.degree, branch: profile?.branch }) || 'Public profile details not provided.'}</Text><Text style={styles.muted}>Skills: {profile?.publicProfileSkills.join(', ') || 'No public skills listed.'}</Text><Text style={styles.muted}>Availability confirmed: {request.availability_confirmed ? 'Yes' : 'No'} · Terms acknowledged: {request.terms_acknowledged ? 'Yes' : 'No'}</Text>{request.applicant_evidence_url ? <Pressable onPress={() => void Linking.openURL(request.applicant_evidence_url!)} style={styles.link}><Text style={styles.linkText}>Applicant work evidence</Text><Ionicons name="open-outline" size={16} color={Colors.primary}/></Pressable> : <Text style={styles.muted}>No work evidence attached.</Text>}<Text style={styles.muted}>{request.message || 'No introduction provided.'}</Text>{request.status === 'pending' ? <View style={styles.actions}><Pressable disabled={Boolean(reviewBusy)} onPress={() => void review(request.id, false)} style={styles.secondary}><Text style={styles.secondaryText}>Decline</Text></Pressable><Pressable disabled={Boolean(reviewBusy)} onPress={() => void review(request.id, true)} style={styles.apply}>{reviewBusy === request.id ? <ActivityIndicator color="#FFFFFF"/> : <Text style={styles.buttonText}>Accept</Text>}</Pressable></View> : null}</View>; }) : <Text style={styles.muted}>No applicants yet.</Text>}</ScrollView>
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  topline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 }, kicker: { color: Colors.primary, fontSize: 11, fontWeight: Typography.bold, letterSpacing: 1.4 }, heading: { color: Colors.textPrimary, fontSize: 20, fontWeight: Typography.bold, marginTop: 3 }, headingSmall: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold, marginTop: 4 }, refresh: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 22 }, muted: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, error: { color: Colors.error, padding: 10, textAlign: 'center' }, cardLayout: { flex: 1, minHeight: 0 }, cardContent: { flexGrow: 1, paddingTop: 18, paddingBottom: 16, gap: 11 }, statusLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, status: { color: Colors.accentGreen, fontSize: 11, fontWeight: Typography.bold, letterSpacing: 1.1 }, statusMeta: { color: Colors.textSecondary, fontSize: 12 }, event: { color: Colors.textMuted, fontSize: 12 }, team: { color: Colors.textPrimary, fontSize: 23, lineHeight: 29, fontWeight: Typography.bold }, memberCount: { color: Colors.textMuted, fontSize: 12 }, project: { color: Colors.textSecondary, fontSize: 15, fontWeight: Typography.semiBold }, body: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19 }, roleBox: { padding: 12, borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, gap: 5 }, label: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.bold, letterSpacing: .8, marginTop: 5 }, role: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold }, statRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, stat: { flex: 1, color: Colors.textSecondary, fontSize: 11 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, chip: { color: Colors.textPrimary, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6, overflow: 'hidden', fontSize: 11 }, actions: { flexDirection: 'row', gap: 8, marginTop: 5 }, secondary: { minHeight: 46, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 10 }, pass: { minHeight: 46, flex: .8, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 8 }, apply: { minHeight: 46, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.primary, paddingHorizontal: 10 }, secondaryText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, button: { backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12 }, buttonText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.bold }, hint: { color: Colors.textMuted, textAlign: 'center', paddingTop: 9, fontSize: 11 }, modal: { flex: 1, backgroundColor: Colors.background }, modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderColor: Colors.border }, close: { width: 44, height: 44, borderRadius: 14, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, tabRow: { flexDirection: 'row', paddingHorizontal: 12, gap: 5, borderBottomWidth: 1, borderColor: Colors.border }, tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' }, tabActive: { borderBottomColor: Colors.primary }, tabText: { color: Colors.textMuted, fontSize: 12 }, tabTextActive: { color: Colors.textPrimary, fontWeight: Typography.bold }, grabber: { height: 38, alignItems: 'center', justifyContent: 'center' }, grabberBar: { width: 38, height: 4, borderRadius: 3, backgroundColor: Colors.borderLight }, detailContent: { padding: 18, paddingBottom: 30, gap: 9 }, info: { gap: 4, paddingVertical: 6 }, value: { color: Colors.textPrimary, fontSize: 13, lineHeight: 19 }, link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, borderRadius: 10, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, gap: 6 }, linkText: { color: Colors.textPrimary, fontSize: 12, flex: 1 }, person: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderColor: Colors.border }, profileButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.surface }, bottomAction: { minHeight: 52, marginHorizontal: 18, marginBottom: 10, borderRadius: 13, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' }, input: { minHeight: 46, color: Colors.textPrimary, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 12, marginTop: 5 }, message: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }, checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }, applicant: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card, gap: 8, marginTop: 8 } });
