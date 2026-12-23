import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui/Avatar';
import { ProfilePageSkeleton } from '@/components/ui/Skeleton';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { ProfileBio } from '@/components/profile/ProfileBio';
import { studentDirectoryService, type StudentActivityItem } from '@/services/studentDirectoryService';
import { chatService, chatRequestsEnabled } from '@/services/shared/messaging/chatService';
import { useApp } from '@/context/AppContext';
import type { StudentIdentity } from '@/types/index';
import { resourceReaderRoute } from '@/navigation/resourceReader';
import { validProfileUrl } from '@/data/profileOptions';
import { HomeFeedItem, type HomeFeedEntry } from '@/features/home/components/HomeFeedItem';
import { ResourceCard } from '@/features/study/components/ResourceCard';
import { studentServicesService } from '@/services/studentServicesService';
import { postService } from '@/services/postService';
import { toggleIdeaSave, toggleIdeaSpark } from '@/services/ideasService';
import { saveResource } from '@/services/resourceApi';
import { subscribeStudyResourceChanges } from '@/services/shared/events/studyResourceEvents';
import { problemInteractionService } from '@/services/problemInteractionService';
import { studentCommunityService } from '@/services/studentCommunityService';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import type { V2ProfileContentType } from '@/services/v2/profile/v2ProfileRepository';
import { PortfolioTab } from '@/features/profile/components/PortfolioTab';
import { ExperienceTab } from '@/features/profile/components/ExperienceTab';
import { v2FollowService, type FollowState } from '@/services/v2/profile/v2FollowService';
import { v2ProfileManagementRepository } from '@/services/v2/profile/v2ProfileManagementRepository';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { appAlert } from '@/utils/appAlert';
import { formatBranchForDisplay } from '@/utils/academicDisplay';

const contributionFilters = ['All', 'Ideas', 'Stories', 'Achievements', 'Projects', 'Problems', 'Polls', 'Help Requests', 'Services', 'Team Openings', 'PDFs'];
const portfolioKey = (filter: string) => filter === 'PDFs' ? 'Resources' : filter === 'Stories' ? 'Posts' : filter === 'Projects' ? 'Builds' : filter === 'Help Requests' ? 'Help Needed' : filter === 'Team Openings' ? 'Teams' : filter;
const activityDate = (item: StudentActivityItem) => Date.parse(item.createdAt || '') || 0;
const profileSectionFor: Record<V2ProfileContentType, string> = { project: 'Builds', idea: 'Ideas', achievement: 'Achievements', resource: 'Resources' };

export default function StudentPortfolioScreen() {
  const { user } = useApp();
  const params = useLocalSearchParams<{ type: string; id: string }>();
  const type = Array.isArray(params.type) ? params.type[0] : params.type;
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [data, setData] = useState<Awaited<ReturnType<typeof studentDirectoryService.portfolio>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('All');
  const [section, setSection] = useState<'portfolio' | 'experience' | 'contributions'>('portfolio');
  const [error, setError] = useState('');
  const [messaging, setMessaging] = useState(false);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followState, setFollowState] = useState<FollowState | null>(null);
  const [privatePreview, setPrivatePreview] = useState<{ auth_user_id: string; first_name: string; middle_name: string | null; last_name: string; college: string | null; branch: string | null; degree: string | null; avatar_url: string | null } | null>(null);
  const [postCount, setPostCount] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [v2PageLoading, setV2PageLoading] = useState<string | null>(null);
  const pageRequests = useRef(new Set<string>());
  const loadRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadRequest.current;
    if (!id || (type !== 'real' && type !== 'demo')) { setError('This student profile link is invalid.'); setLoading(false); return; }
    setError('');
    try {
      if (type === 'real' && id !== user.id) {
        const { data: canViewProfile, error: visibilityError } = await v2ReadRepository.schema().rpc('can_view_profile', { p_user_id: id });
        if (visibilityError) throw visibilityError;
        if (canViewProfile !== true) {
          const { data: preview, error: previewError } = await v2ReadRepository.schema().rpc('read_profile_preview', { p_user_id: id });
          if (previewError) throw previewError;
          const row = preview?.[0];
          if (!row) throw new Error('This profile is private or unavailable.');
          setPrivatePreview(row);
          setData(null);
          const state = await v2FollowService.state(id);
          if (requestId === loadRequest.current) { setFollowState(state); setFollowing(state.isFollowing); }
          return;
        }
        setPrivatePreview(null);
      }
      const result = await studentDirectoryService.portfolio({ type, id } as StudentIdentity);
      if (requestId !== loadRequest.current) return;
      setData(result);
    } catch (cause) {
      if (requestId !== loadRequest.current) return;
      setError(cause instanceof Error ? cause.message : 'Could not load this profile.');
    } finally { if (requestId === loadRequest.current) { setLoading(false); setRefreshing(false); } }
  }, [id, type, user.id]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useEffect(() => subscribeStudyResourceChanges(() => { void load(); }), [load]);
  useEffect(() => {
    const targetUserId = data?.profile.authUserId || id;
    if (!targetUserId || type !== 'real') return;
    let active = true;
    void Promise.all([
      v2FollowService.state(targetUserId),
      v2ReadRepository.schema().from('contents').select('id', { count: 'exact', head: true }).eq('author_id', targetUserId).eq('status', 'published').is('deleted_at', null),
    ]).then(([state, posts]) => {
      if (posts.error) throw posts.error;
      if (active) { setFollowState(state); setFollowing(state.isFollowing); setPostCount(posts.count ?? 0); }
    }).catch(() => { if (active) { setFollowState(null); setPostCount(null); } });
    return () => { active = false; };
  }, [data?.profile.authUserId, id, type, user.id]);
  useEffect(() => {
    const targetUserId = data?.profile.authUserId;
    if (!targetUserId || type !== 'real' || targetUserId === user.id) return;
    let active = true;
    void (async () => {
      try { const { data: row } = await v2ReadRepository.schema().from('user_mutes').select('muted_id').eq('user_id', user.id).eq('muted_id', targetUserId).maybeSingle(); if (active) setMuted(Boolean(row)); }
      catch { if (active) setMuted(false); }
    })();
    return () => { active = false; };
  }, [data?.profile.authUserId, type, user.id]);
  useEffect(() => {
    const targetUserId = data?.profile.authUserId;
    if (!targetUserId || type !== 'real' || targetUserId === user.id) return;
    let active = true;
    void v2ProfileManagementRepository.isBlocked(targetUserId).then((value) => { if (active) setBlocked(value); }).catch(() => { if (active) setBlocked(false); });
    return () => { active = false; };
  }, [data?.profile.authUserId, type, user.id]);


  const messageStudent = async () => {
    if (!data || type !== 'real' || data.profile.id === user.id || messaging) return;
    setMessaging(true);
    try {
      const conversationId = await chatService.existingConversation(data.profile.id);
      if (conversationId) router.push({ pathname: '/chat/[id]', params: { id: conversationId } } as never);
      else if (chatRequestsEnabled) router.push({ pathname: '/messages', params: { recipient: data.profile.id } } as never);
      else appAlert('Messages unavailable', 'Starting new conversations is temporarily unavailable.');
    } catch (cause) { appAlert('Could not open chat', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setMessaging(false); }
  };

  const toggleFollow = async () => {
    const targetId = data?.profile.authUserId || privatePreview?.auth_user_id;
    if (!targetId || type !== 'real' || targetId === user.id || followBusy) return;
    setFollowBusy(true);
    try {
      const next = await v2FollowService.setFollowing(targetId, followState?.followStatus !== 'following' && followState?.followStatus !== 'requested');
      setFollowState(next); setFollowing(next.isFollowing);
    } catch (cause) { appAlert('Could not update follow', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setFollowBusy(false); }
  };

  const shareProfile = async () => {
    if (!data) return;
    const url = typeof window !== 'undefined' ? `${window.location.origin}/student/real/${data.profile.authUserId}` : `studos://student/real/${data.profile.authUserId}`;
    try { await Share.share({ message: `${data.profile.name} on STUDOS: ${url}`, url }); }
    catch (cause) { appAlert('Could not share profile', cause instanceof Error ? cause.message : 'Please try again.'); }
  };

  const reportStudent = () => {
    if (!data || type !== 'real' || data.profile.authUserId === user.id) return;
    appAlert('Report this student', 'Your report is sent privately to the StudOS moderation team.', [
      ...(['spam', 'harassment', 'impersonation', 'inappropriate', 'other'] as const).map(reason => ({ text: reason[0].toUpperCase() + reason.slice(1), onPress: () => {
        void (async () => {
          try { const { error } = await v2ReadRepository.schema().rpc('submit_report', { p_target_type: 'user', p_target_id: data.profile.authUserId, p_reason: reason }); if (error) throw error; appAlert('Report sent', 'Thank you for helping keep StudOS safe.'); }
          catch (cause) { appAlert('Report not sent', cause instanceof Error ? cause.message : 'Please try again.'); }
        })();
      } })),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const showStudentActions = () => {
    if (!data || type !== 'real' || data.profile.authUserId === user.id) return;
    appAlert(data.profile.name, 'Choose an action for this student.', [
      { text: muted ? 'Unmute' : 'Mute', onPress: () => { const next = !muted; setMuted(next); void v2ProfileManagementRepository.setMute(data.profile.authUserId, next).catch(cause => { setMuted(!next); appAlert('Mute setting not saved', cause instanceof Error ? cause.message : 'Please try again.'); }); } },
      { text: 'Report', onPress: reportStudent },
      { text: blocked ? 'Unblock' : 'Block', style: blocked ? 'default' : 'destructive', onPress: () => appAlert(`${blocked ? 'Unblock' : 'Block'} this student?`, blocked ? 'They will be able to interact with you again.' : 'They will be blocked from interacting with you where supported.', [
        { text: 'Cancel', style: 'cancel' },
        { text: blocked ? 'Unblock' : 'Block', style: blocked ? 'default' : 'destructive', onPress: () => { void (blocked ? v2ProfileManagementRepository.unblock(data.profile.authUserId) : chatService.blockUser(data.profile.authUserId)).then(() => { setBlocked(!blocked); appAlert(blocked ? 'Student unblocked' : 'Student blocked', blocked ? 'This student can interact with you again.' : 'This student has been blocked.'); if (!blocked) safeBack(); }).catch(cause => appAlert(`Could not ${blocked ? 'unblock' : 'block'} student`, cause instanceof Error ? cause.message : 'Please try again.')); } },
      ]) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const openLink = (kind: 'github' | 'linkedin' | 'portfolio', value?: string) => {
    if (!value || !validProfileUrl(kind, value)) return;
    void Linking.openURL(value);
  };

  const visibleItems = useMemo(() => {
    if (!data) return [];
    const all = [...new Map(Object.values(data.activity).flat().map((item) => [`${item.kind}:${item.id}`, item])).values()].sort((a, b) => activityDate(b) - activityDate(a));
    if (activeTab === 'All') return all;
    if (activeTab === 'Stories') return (data.activity.Posts || []).filter((item) => !['project', 'poll', 'question', 'event_collab'].includes((item.category || '').toLowerCase()));
    if (activeTab === 'Projects') return (data.activity.Builds || []).concat(all.filter((item) => item.kind === 'post' && (item.category || '').toLowerCase() === 'project'));
    if (activeTab === 'Problems') return [...(data.activity.Problems || []), ...(data.activity.Contributions || []).filter((item) => item.kind === 'problem_solution')].sort((a, b) => activityDate(b) - activityDate(a));
    if (activeTab === 'Polls') return data.activity.Polls || [];
    if (activeTab === 'Help Requests') return data.activity['Help Needed'] || [];
    if (activeTab === 'PDFs') return data.activity.Resources || [];
    if (activeTab === 'Collaborations') return [...(data.activity.Collaborations || [])].sort((a, b) => activityDate(b) - activityDate(a));
    if (activeTab === 'Team Openings') return data.activity.Teams || [];
    if (activeTab === 'Contributions') return [...(data.activity.Contributions || []), ...(data.activity.Collaborations || []), ...(data.activity.Teams || [])].sort((a, b) => activityDate(b) - activityDate(a));
    return [...(data.activity[portfolioKey(activeTab)] || [])].sort((a, b) => activityDate(b) - activityDate(a));
  }, [activeTab, data]);

  const loadMoreV2Content = useCallback(async (contentType: V2ProfileContentType) => {
    if (!data || !isV2Enabled('V2_PROFILE')) return;
    const state = data.v2Pages[contentType];
    if (!state?.hasMore || !state.cursor) return;
    const requestKey = `${type}:${id}:${contentType}`;
    if (pageRequests.current.has(requestKey)) return;
    const generation = loadRequest.current;
    pageRequests.current.add(requestKey); setV2PageLoading(contentType);
    try {
      const page = await studentDirectoryService.v2ProfileContentPage(id, contentType, state.cursor);
      if (generation !== loadRequest.current) return;
      setData((current) => {
        if (!current || current.profile.authUserId !== id) return current;
        const key = profileSectionFor[contentType]; const existing = current.activity[key] || []; const seen = new Set(existing.map((row) => row.id));
        const sectionErrors = { ...current.sectionErrors }; delete sectionErrors[key];
        return { ...current, activity: { ...current.activity, [key]: [...existing, ...page.rows.filter((row) => !seen.has(row.id))] },
          v2Pages: { ...current.v2Pages, [contentType]: { cursor: page.nextCursor, hasMore: page.hasMore } }, sectionErrors };
      });
    } catch (cause) { if (generation === loadRequest.current) setData((current) => current ? { ...current, sectionErrors: { ...current.sectionErrors, [profileSectionFor[contentType]]: cause instanceof Error ? cause.message : 'More portfolio items could not be loaded.' } } : current); }
    finally { pageRequests.current.delete(requestKey); setV2PageLoading(null); }
  }, [data, id, type]);

  const loadMoreV2Relationship = useCallback(async (key: 'idea' | 'project' | 'solution') => {
    if (!data || !isV2Enabled('V2_PROFILE')) return;
    const solutionState = data.v2SolutionPage;
    const collaborationState = key === 'solution' ? undefined : data.v2CollaborationPages[key];
    if (key === 'solution' ? !solutionState?.hasMore || !solutionState.cursor : !collaborationState?.hasMore || !collaborationState.cursor) return;
    const requestKey = `${type}:${id}:relationship:${key}`;
    if (pageRequests.current.has(requestKey)) return;
    const generation = loadRequest.current;
    pageRequests.current.add(requestKey); setV2PageLoading(requestKey);
    try {
      if (key === 'solution' && solutionState?.cursor) {
        const page = await studentDirectoryService.v2ProfileSolutionPage(id, solutionState.cursor);
        if (generation !== loadRequest.current) return;
        setData((current) => {
          if (!current || current.profile.authUserId !== id) return current;
          const existing = current.activity.Contributions || []; const seen = new Set(existing.map((row) => row.id));
          return { ...current, activity: { ...current.activity, Contributions: [...existing, ...page.rows.filter((row) => !seen.has(row.id))] }, v2SolutionPage: { cursor: page.nextCursor, hasMore: page.hasMore } };
        });
      } else if (key !== 'solution' && collaborationState?.cursor) {
        const page = await studentDirectoryService.v2CollaborationPage(id, key, collaborationState.cursor);
        if (generation !== loadRequest.current) return;
        setData((current) => {
          if (!current || current.profile.authUserId !== id) return current;
          const existing = current.activity.Collaborations || []; const seen = new Set(existing.map((row) => row.id));
          return { ...current, activity: { ...current.activity, Collaborations: [...existing, ...page.rows.filter((row) => !seen.has(row.id))] },
            v2CollaborationPages: { ...current.v2CollaborationPages, [key]: { cursor: page.nextCursor, hasMore: page.hasMore } } };
        });
      }
    } catch (cause) { if (generation === loadRequest.current) setData((current) => current ? { ...current, sectionErrors: { ...current.sectionErrors, [key === 'solution' ? 'Contributions' : 'Collaborations']: cause instanceof Error ? cause.message : 'More contributions could not be loaded.' } } : current); }
    finally { pageRequests.current.delete(requestKey); setV2PageLoading(null); }
  }, [data, id, type]);

  const openActivity = (item: StudentActivityItem) => {
    if (item.kind === 'resource' && item.resource) openResource(item.resource);
    else router.push(item.route as never);
  };
  const openResource = (item: any) => router.push(resourceReaderRoute(item));

  if (loading) return <SafeAreaView style={styles.safe} edges={['top']}><View style={styles.topBar}><Pressable accessibilityRole="button" accessibilityLabel="Back to students" onPress={() => safeBack()} hitSlop={10}><Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/></Pressable><Text style={styles.brand}>STUDOS</Text><View style={{ width: 22 }}/></View><ProfilePageSkeleton /></SafeAreaView>;
  if (!data && privatePreview) {
    const name = [privatePreview.first_name, privatePreview.middle_name, privatePreview.last_name].filter(Boolean).join(' ') || 'StudOS student';
    const requested = followState?.followStatus === 'requested';
    return <SafeAreaView style={styles.safe} edges={['top']}><ScrollView contentContainerStyle={styles.content}><View style={styles.topBar}><Pressable accessibilityRole="button" accessibilityLabel="Back to students" onPress={() => safeBack()} hitSlop={10}><Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/></Pressable><Text style={styles.brand}>STUDOS</Text><View style={{ width: 22 }}/></View><View style={styles.privatePreview}><Avatar uri={privatePreview.avatar_url || undefined} name={name} size={76}/><Text style={styles.name}>{name}</Text><Text style={styles.academic}>{[privatePreview.college, privatePreview.degree, privatePreview.branch].filter(Boolean).join(' · ')}</Text><Ionicons name="lock-closed-outline" size={24} color={Colors.primary}/><Text style={styles.errorTitle}>Private account</Text><Text style={styles.body}>Send a follow request to see this student’s profile and portfolio.</Text><Pressable accessibilityRole="button" disabled={followBusy} onPress={() => void toggleFollow()} style={styles.privateFollowButton}><Text style={styles.retryText}>{followBusy ? 'Updating…' : requested ? 'Requested · Cancel' : 'Request to follow'}</Text></Pressable></View></ScrollView></SafeAreaView>;
  }
  if (!data) return <SafeAreaView style={styles.safe} edges={['top']}><View style={styles.topBar}><Pressable accessibilityRole="button" accessibilityLabel="Back to students" onPress={() => safeBack()} hitSlop={10}><Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/></Pressable></View><View style={styles.errorBox}><Text style={styles.errorTitle}>Profile unavailable</Text><Text style={styles.body}>{error || 'Try again in a moment.'}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable></View></SafeAreaView>;

  const { profile } = data;
  const isSelf = type === 'real' && profile.id === user.id;
  const connectionRoute = (tab: 'followers' | 'following') => router.push({ pathname: '/profile/connections', params: { userId: profile.authUserId, tab } } as never);
  const profileStats = [
    { label: 'Posts', value: postCount ?? '—', icon: 'albums-outline' as const, onPress: () => { setSection('contributions'); setActiveTab('Stories'); } },
    { label: 'Followers', value: followState?.followerCount ?? '—', icon: 'people-outline' as const, onPress: () => connectionRoute('followers') },
    { label: 'Following', value: followState?.followingCount ?? '—', icon: 'person-add-outline' as const, onPress: () => connectionRoute('following') },
  ];
  const socials = [
    { kind: 'linkedin' as const, label: 'LinkedIn', value: profile.linkedinUrl, icon: 'logo-linkedin' as const },
    { kind: 'portfolio' as const, label: 'Portfolio', value: profile.portfolioUrl, icon: 'globe-outline' as const },
  ].filter((link) => link.value && validProfileUrl(link.kind, link.value));
  const academics = [formatBranchForDisplay(profile.branch), profile.college, profile.degree, profile.studyYear && `Year ${profile.studyYear}`, profile.gradYear && `Class of ${profile.gradYear}`].filter((value): value is string => Boolean(value?.trim()));
  const tabsToShow = contributionFilters;
  const errorKey = activeTab === 'All' ? '' : portfolioKey(activeTab);
  const currentError = activeTab === 'All' ? Object.entries(data.sectionErrors)[0] : data.sectionErrors[errorKey] ? [errorKey, data.sectionErrors[errorKey]] : undefined;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={Colors.primary} colors={[Colors.primary]}/>}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to students" onPress={() => safeBack()} hitSlop={10} style={styles.backButton}><Ionicons name="chevron-back" size={20} color={Colors.textPrimary}/><Text style={styles.backText}>Students</Text></Pressable>
        <View style={styles.brandActions}><Text style={styles.brand}>STUDOS</Text>{isSelf ? <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/profile' as never)} style={styles.editButton}><Text style={styles.editText}>Edit profile</Text></Pressable> : type === 'real' ? <><Pressable accessibilityRole="button" accessibilityLabel="Share profile" onPress={() => void shareProfile()} hitSlop={8}><Ionicons name="share-outline" size={19} color={Colors.textPrimary}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="More student actions" onPress={showStudentActions} hitSlop={8}><Ionicons name="ellipsis-horizontal" size={20} color={Colors.textPrimary}/></Pressable></> : null}</View>
      </View>

      <View style={styles.hero}>
        <Avatar uri={profile.avatar} name={profile.name} size={68}/>
        <View style={styles.identity}>
          <Text style={styles.name} numberOfLines={2}>{profile.name}</Text>
          {academics.length ? <Text style={styles.academic}>{academics.join(' · ')}</Text> : null}
          {profile.openToTeams ? <View style={styles.teamBadge}><Ionicons name="people-outline" size={13} color={Colors.primary}/><Text style={styles.teamBadgeText}>Open to Teams</Text></View> : null}
          {!isSelf && type === 'real' ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 2 }}><Pressable accessibilityRole="button" accessibilityLabel={following ? 'Unfollow student' : 'Follow student'} accessibilityState={{ disabled: followBusy, checked: following }} onPress={() => void toggleFollow()} disabled={followBusy} style={({ pressed }) => [styles.messageButton, following && { backgroundColor: Colors.primarySubtle }, pressed && styles.pressed]}><Ionicons name={following ? 'checkmark' : 'person-add-outline'} size={15} color={Colors.primary}/><Text style={styles.messageText}>{followBusy ? 'Updating…' : following ? 'Following' : 'Follow'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Message student" accessibilityState={{ disabled: messaging }} onPress={() => void messageStudent()} disabled={messaging} style={({ pressed }) => [styles.messageButton, pressed && styles.pressed]}><Ionicons name="chatbubble-ellipses-outline" size={15} color={Colors.primary}/><Text style={styles.messageText}>{messaging ? 'Opening…' : 'Message'}</Text></Pressable></View> : null}
        </View>
      </View>

      <View style={styles.statsGrid} accessibilityLabel="Profile statistics">
        {profileStats.map((stat) => <Pressable key={stat.label} accessibilityRole="button" accessibilityLabel={`${stat.value} ${stat.label}`} onPress={stat.onPress} style={styles.statCard}>
          <View style={styles.statIcon}><Ionicons name={stat.icon} size={16} color={Colors.primary}/></View>
          <View style={styles.statCopy}><Text style={styles.statValue}>{stat.value}</Text><Text style={styles.statLabel}>{stat.label}</Text></View>
        </Pressable>)}
      </View>

      {profile.shortBio?.trim() ? <ProfileBio text={profile.shortBio.trim()} style={styles.bio}/> : null}
      {profile.skills.length ? <View style={styles.profileSection}><Text style={styles.sectionHeading}>Skills</Text><View style={styles.chips}>{profile.skills.slice(0, 3).map((skill) => <Text key={skill} style={styles.skillChip}>{skill}</Text>)}{profile.skills.length > 3 ? <Text style={styles.moreChip}>+{profile.skills.length - 3}</Text> : null}</View></View> : null}
      {profile.interests.length ? <View style={styles.profileSection}><Text style={styles.sectionHeading}>Interests</Text><View style={styles.chips}>{profile.interests.slice(0, 3).map((interest) => <Text key={interest} style={styles.interestChip}>{interest}</Text>)}{profile.interests.length > 3 ? <Text style={styles.moreChip}>+{profile.interests.length - 3}</Text> : null}</View></View> : null}
      {socials.length ? <View style={styles.socials}>{socials.map(({ kind, label, value, icon }) => <Pressable key={kind} accessibilityRole="link" accessibilityLabel={`Open ${label}`} onPress={() => openLink(kind, value)} style={({ pressed }) => [styles.social, pressed && styles.pressed]}><Ionicons name={icon} size={16} color={Colors.textSecondary}/><Text style={styles.socialText}>{label}</Text><Ionicons name="arrow-up-outline" size={12} color={Colors.textMuted}/></Pressable>)}</View> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sectionTabs}>{(['portfolio', 'experience', 'contributions'] as const).map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: section === tab }} onPress={() => setSection(tab)} style={[styles.sectionTab, section === tab && styles.sectionTabActive]}><Ionicons name={tab === 'portfolio' ? 'stats-chart-outline' : tab === 'experience' ? 'briefcase-outline' : 'albums-outline'} size={15} color={section === tab ? Colors.primary : Colors.textMuted}/><Text style={[styles.sectionTabText, section === tab && styles.sectionTabTextActive]}>{tab === 'portfolio' ? 'Portfolio' : tab === 'experience' ? 'Experience' : 'Contributions'}</Text></Pressable>)}</ScrollView>
      {section === 'portfolio' ? <PortfolioTab user={profile} profileUserId={profile.authUserId} mode="public"/>: null}
      {section === 'experience' ? <ExperienceTab mode={isSelf ? 'owner' : 'visitor'} profileUserId={profile.authUserId}/>: null}
      {section === 'contributions' ? <>
      <View style={styles.activityHead}><Text style={styles.activityTitle}>Contributions</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityLabel="Profile contribution filters">
        {tabsToShow.map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: activeTab === tab }} onPress={() => setActiveTab(tab)} style={({ pressed }) => [styles.tab, activeTab === tab && styles.activeTab, pressed && styles.pressed]}><Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text></Pressable>)}
      </ScrollView>
      {currentError ? <View style={styles.inlineError}><Text style={styles.inlineErrorText}>Some contributions could not be loaded.</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry loading contributions" onPress={() => { setRefreshing(true); void load(); }} hitSlop={8}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
      {visibleItems.length ? <View style={styles.activityList}>{visibleItems.map((item) => <PublicActivityItem key={`${item.kind}:${item.id}`} item={item} viewerId={user.id} onOpen={() => openActivity(item)} onRefresh={load}/>)}</View> : !currentError ? <View style={styles.empty}><Ionicons name="layers-outline" size={20} color={Colors.textMuted}/><Text style={styles.emptyText}>Nothing here yet</Text></View> : null}
      {isV2Enabled('V2_PROFILE') && (activeTab === 'All' || activeTab === 'Ideas') && data.v2Pages.idea?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === 'idea'} onPress={() => void loadMoreV2Content('idea')} style={styles.loadMore}>{v2PageLoading === 'idea' ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.retryText}>Load more ideas</Text>}</Pressable> : null}
      {isV2Enabled('V2_PROFILE') && (activeTab === 'All' || activeTab === 'Achievements') && data.v2Pages.achievement?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === 'achievement'} onPress={() => void loadMoreV2Content('achievement')} style={styles.loadMore}>{v2PageLoading === 'achievement' ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.retryText}>Load more achievements</Text>}</Pressable> : null}
      {isV2Enabled('V2_PROFILE') && (activeTab === 'All' || activeTab === 'PDFs') && data.v2Pages.resource?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === 'resource'} onPress={() => void loadMoreV2Content('resource')} style={styles.loadMore}>{v2PageLoading === 'resource' ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.retryText}>Load more resources</Text>}</Pressable> : null}
      {isV2Enabled('V2_PROFILE') && (activeTab === 'All' || activeTab === 'Collaborations' || activeTab === 'Contributions') && data.v2CollaborationPages.idea?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === `${type}:${id}:relationship:idea`} onPress={() => void loadMoreV2Relationship('idea')} style={styles.loadMore}>{v2PageLoading === `${type}:${id}:relationship:idea` ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.retryText}>Load more idea collaborations</Text>}</Pressable> : null}
      {isV2Enabled('V2_PROFILE') && (activeTab === 'All' || activeTab === 'Collaborations' || activeTab === 'Contributions') && data.v2CollaborationPages.project?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === `${type}:${id}:relationship:project`} onPress={() => void loadMoreV2Relationship('project')} style={styles.loadMore}>{v2PageLoading === `${type}:${id}:relationship:project` ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.retryText}>Load more project collaborations</Text>}</Pressable> : null}
      {isV2Enabled('V2_PROFILE') && (activeTab === 'All' || activeTab === 'Problems' || activeTab === 'Contributions') && data.v2SolutionPage.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === `${type}:${id}:relationship:solution`} onPress={() => void loadMoreV2Relationship('solution')} style={styles.loadMore}>{v2PageLoading === `${type}:${id}:relationship:solution` ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.retryText}>Load more problem solutions</Text>}</Pressable> : null}
      </> : null}
    </ScrollView>
  </SafeAreaView>;
}

function PublicActivityItem({ item, viewerId, onOpen, onRefresh }: { item: StudentActivityItem; viewerId: string; onOpen: () => void; onRefresh: () => Promise<void> }) {
  const act = async (action: () => Promise<unknown>) => {
    try { await action(); await onRefresh(); }
    catch (cause) { appAlert('Could not update activity', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const contact = async () => {
    if (item.kind !== 'service' || item.data.provider.id === viewerId) return;
    try { router.push({ pathname: '/messages', params: { recipient: item.data.provider.id, intro: `Hi, I’m interested in your service: ${item.title}.` } }); }
    catch (cause) { appAlert('Could not contact provider', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const offerHelp = async () => {
    if (item.kind !== 'help' || item.data.authorId === viewerId) return;
    try { await chatService.createRequest(item.data.authorId, `Hi, I can help with your request: ${item.title}.`); appAlert('Offer sent', 'Your message request is pending.'); }
    catch (cause) { appAlert('Could not offer help', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  if (item.kind === 'resource' && item.resource) return <ResourceCard resource={item.resource} compact onOpen={onOpen} onBookmark={() => void act(() => saveResource(item.resource!.id, !item.resource!.isBookmarked, item.resource!.source === 'v2' ? 'v2' : 'legacy'))}/>;
  if (item.data && ['idea', 'post', 'problem', 'help', 'service'].includes(item.kind)) {
    const entry = { kind: item.kind, id: item.id, createdAt: item.createdAt, data: item.data } as HomeFeedEntry;
    const owner = item.kind === 'service' && item.data.provider.id === viewerId;
    return <HomeFeedItem
      entry={entry}
      onOpen={onOpen}
      onAuthor={() => router.push(`/student/real/${item.kind === 'idea' ? item.data.author.id : item.kind === 'service' ? item.data.provider.id : item.data.author.id}` as never)}
      onSpark={item.kind === 'idea' && item.data.source !== 'v2' ? () => void act(() => toggleIdeaSpark(item.id, viewerId)) : undefined}
      onSaveIdea={item.kind === 'idea' && item.data.source !== 'v2' ? () => void act(() => toggleIdeaSave(item.id, viewerId)) : undefined}
      onLike={item.kind === 'post' ? () => void act(() => postService.toggleLike(item.id)) : undefined}
      onSavePost={item.kind === 'post' ? () => void act(() => postService.toggleSave(item.id)) : undefined}
      onVoteProblem={item.kind === 'problem' ? () => void act(() => problemInteractionService.toggleVote(item.id)) : undefined}
      onDiscussProblem={item.kind === 'problem' ? () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'problem', id: item.id, discussion: '1' } } as never) : undefined}
      onSaveProblem={item.kind === 'problem' ? () => void act(() => problemInteractionService.toggleSaved(item.id)) : undefined}
      onSuggestProblem={item.kind === 'problem' ? () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'problem', id: item.id, suggest: '1' } } as never) : undefined}
      onSaveHelp={item.kind === 'help' ? () => void act(() => studentCommunityService.toggleHelpSaved(item.id)) : undefined}
      onOfferHelp={chatRequestsEnabled && item.kind === 'help' && item.data.authorId !== viewerId ? () => void offerHelp() : undefined}
      onSaveService={item.kind === 'service' ? () => void act(() => studentServicesService.toggleSaved(item.id, item.data.source || 'legacy')) : undefined}
      onContactService={chatRequestsEnabled && item.kind === 'service' && !owner ? () => void contact() : undefined}
      onServiceDetails={item.kind === 'service' ? onOpen : undefined}
      onManageService={owner ? () => appAlert('Manage service', item.title, [
        { text: 'Edit', onPress: () => router.push({ pathname: '/(tabs)/swipe', params: { section: 'services', editServiceId: item.id } } as never) },
        { text: 'Delete', style: 'destructive', onPress: () => appAlert('Delete service?', 'This removes your service from Connect.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await studentServicesService.remove(item.id, item.data.source || 'legacy'); await onRefresh(); } catch (cause) { appAlert('Could not delete service', cause instanceof Error ? cause.message : 'Please try again.'); } } },
        ]) }, { text: 'Cancel', style: 'cancel' },
      ]) : undefined}
      isServiceOwner={owner}
      onCollaborate={item.kind === 'post' ? onOpen : undefined}
    />;
  }
  return <Pressable accessibilityRole="button" onPress={onOpen} style={({ pressed }) => [styles.activityCard, pressed && styles.pressed]}>
    <View style={styles.cardTop}><Text style={styles.cardKind}>{item.category || item.kind}</Text>{item.createdAt ? <Text style={styles.cardDate}>{new Date(item.createdAt).toLocaleDateString()}</Text> : null}</View>
    <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
    {item.description ? <Text style={styles.cardDescription} numberOfLines={3}>{item.description}</Text> : null}
    <Ionicons style={styles.cardArrow} name="arrow-forward" size={15} color={Colors.textMuted}/>
  </Pressable>;
}

const styles = StyleSheet.create({
  privatePreview: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 28, minHeight: 420 },
  privateFollowButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, borderRadius: 10, backgroundColor: Colors.primarySubtle },
  analyticsNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card },
  safe: { flex: 1, backgroundColor: Colors.background }, content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: Spacing.screenPadding, paddingTop: 8, paddingBottom: 30, gap: 12 },
  topBar: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, backButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 3 }, backText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold }, brandActions: { flexDirection: 'row', alignItems: 'center', gap: 12 }, brand: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.bold, letterSpacing: 1.1 },
  editButton: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 11, borderRadius: BorderRadius.md, backgroundColor: Colors.surface }, editText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold },
  hero: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, padding: 14, borderRadius: BorderRadius.lg, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border }, identity: { flex: 1, minWidth: 0, gap: 5 }, name: { color: Colors.textPrimary, fontSize: 19, lineHeight: 23, fontWeight: Typography.bold }, academic: { color: Colors.textMuted, fontSize: 12, lineHeight: 17 }, teamBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: Colors.primarySubtle }, teamBadgeText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }, messageButton: { minHeight: 34, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3, paddingHorizontal: 10, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border }, messageText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  statsGrid: { flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'space-between', gap: 6 }, statCard: { flex: 1, minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 7, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface }, statIcon: { width: 27, height: 27, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: Colors.primarySubtle }, statCopy: { flex: 1, gap: 2, minWidth: 0 }, statValue: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold, fontVariant: ['tabular-nums'] }, statLabel: { color: Colors.textMuted, fontSize: 11, lineHeight: 13 },
  bio: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19, paddingHorizontal: 2 }, profileSection: { gap: 6 }, sectionHeading: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, skillChip: { overflow: 'hidden', color: Colors.textSecondary, backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1, borderRadius: 30, paddingHorizontal: 9, paddingVertical: 5, fontSize: 11 }, moreChip: { color: Colors.textSecondary, fontSize: 11, paddingHorizontal: 9, paddingVertical: 5 }, interestChip: { overflow: 'hidden', color: Colors.primary, backgroundColor: Colors.primarySubtle, borderRadius: 30, paddingHorizontal: 9, paddingVertical: 5, fontSize: 11 },
  socials: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, social: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, borderRadius: BorderRadius.md, backgroundColor: Colors.surface }, socialText: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.semiBold }, sectionTabs: { flexDirection: 'row', gap: 22, borderBottomWidth: 1, borderBottomColor: Colors.border }, sectionTab: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 2, borderBottomColor: 'transparent', paddingHorizontal: 2 }, sectionTabActive: { borderBottomColor: Colors.primary }, sectionTabText: { color: Colors.textMuted, fontSize: 12, fontWeight: Typography.medium }, sectionTabTextActive: { color: Colors.textPrimary, fontWeight: Typography.semiBold }, activityHead: { marginTop: 3 }, activityTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.bold }, tabs: { gap: 7, paddingRight: 8 }, tab: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 18, backgroundColor: Colors.surface }, activeTab: { backgroundColor: Colors.primarySubtle, borderWidth: 1, borderColor: Colors.primary }, tabText: { color: Colors.textMuted, fontSize: 12, fontWeight: Typography.semiBold }, activeTabText: { color: Colors.primary }, workHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, repoMeta: { color: Colors.textMuted, fontSize: 11, marginTop: 6 }, repoLink: { color: Colors.primary, fontSize: 11, marginTop: 4 }, loadMore: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  activityList: { gap: 8 }, activityCard: { position: 'relative', gap: 5, padding: 12, paddingRight: 34, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }, cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, cardKind: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold, textTransform: 'capitalize' }, cardDate: { color: Colors.textMuted, fontSize: 11 }, cardTitle: { color: Colors.textPrimary, fontSize: 14, lineHeight: 18, fontWeight: Typography.semiBold }, cardDescription: { color: Colors.textMuted, fontSize: 12, lineHeight: 17 }, cardArrow: { position: 'absolute', right: 12, top: '50%' }, empty: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surface }, emptyText: { color: Colors.textMuted, fontSize: 12 }, inlineError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 11, paddingVertical: 9, borderRadius: BorderRadius.md, backgroundColor: Colors.surface }, inlineErrorText: { flex: 1, color: Colors.warning, fontSize: 11 }, retry: { alignSelf: 'flex-start', marginTop: 12, paddingVertical: 8, paddingHorizontal: 12 }, retryText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, errorBox: { margin: 20, padding: 18, backgroundColor: Colors.card, borderRadius: BorderRadius.lg }, errorTitle: { color: Colors.textPrimary, fontWeight: Typography.bold, fontSize: 17, marginBottom: 5 }, body: { color: Colors.textMuted, fontSize: 13, lineHeight: 19 }, pressed: { opacity: 0.78 },
});
