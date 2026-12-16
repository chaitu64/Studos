import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '@/components/navigation/Header';
import { PostComposerModal } from '@/components/modals/PostComposerModal';
import { CommunityDraft, CommunityRecordComposer } from '@/features/home/components/CommunityRecordComposer';
import { HomeFeedEntry, HomeFeedItem } from '@/features/home/components/HomeFeedItem';
import { FeedLoadingState } from '@/features/home/components/FeedLoadingState';
import { useAuth } from '@/context/AuthContext';
import { resourceReaderRoute } from '@/navigation/resourceReader';
import { useApp } from '@/context/AppContext';
import { Colors, Typography } from '@/constants/theme';
import { createStudentIdea, getIdeas, toggleIdeaSave, toggleIdeaSpark, type StudentIdea } from '@/services/ideasService';
import { studentCommunityService, StudentHelpRequest, StudentProblem } from '@/services/studentCommunityService';
import { problemInteractionService } from '@/services/problemInteractionService';
import { studentServicesService } from '@/services/studentServicesService';
import { parseServicePrice } from '@/utils/serviceListing';
import { chatRequestsEnabled, chatService } from '@/services/shared/messaging/chatService';
import type { StudentService } from '@/services/homeDiscoveryData';
import { postService } from '@/services/postService';
import type { CommunityPost, CommunityPostType } from '@/types/index';
import { studentProfileRoute } from '@/services/shared/profiles/studentIdentity';
import { beginInteractionTrace } from '@/utils/performanceTrace';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { v2FeedRepository, type V2FeedCursor, type V2FeedItem } from '@/services/v2/content/v2FeedRepository';
import { toV2HomeEntry } from '@/services/v2/content/v2FeedAdapter';
import { runV2Diagnostics } from '@/services/v2/core/v2Diagnostics';
import { V2ContentDraft, type V2CreateInput } from '@/services/v2/content/v2ContentWriteRepository';

type FeedFilter = 'All' | 'Posts' | 'Ideas' | 'Problems' | 'Builds' | 'Help Needed' | 'Services' | 'Polls';
type FeedSource = 'ideas' | 'problems' | 'help' | 'posts' | 'services';
const SOURCES: FeedSource[] = ['ideas', 'problems', 'help', 'posts', 'services'];
const PAGE_SIZE = 20;

type FeaturedFilter = 'Trending' | 'Posts' | 'Ideas' | 'Problems' | 'Builds' | 'Help Needed' | 'Services' | 'Polls';

const FEATURED_FILTERS: FeaturedFilter[] = ['Trending', 'Posts', 'Ideas', 'Problems', 'Builds', 'Help Needed', 'Services', 'Polls'];

const CATEGORY_TILES: {
  label: FeedFilter;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  accent: string;
  tint: string;
}[] = [
  { label: 'All', icon: 'compass-outline', accent: Colors.primary, tint: Colors.primarySubtle },
  { label: 'Posts', icon: 'newspaper-outline', accent: Colors.accentCyan, tint: Colors.accentCyanSubtle },
  { label: 'Ideas', icon: 'bulb-outline', accent: Colors.accentAmber, tint: Colors.accentAmberSubtle },
  { label: 'Problems', icon: 'help-buoy-outline', accent: Colors.accentPurple, tint: Colors.accentPurpleSubtle },
  { label: 'Builds', icon: 'code-slash-outline', accent: Colors.accentGreen, tint: Colors.accentGreenSubtle },
  { label: 'Help Needed', icon: 'hand-left-outline', accent: '#EC9A88', tint: '#34211F' },
  { label: 'Services', icon: 'briefcase-outline', accent: Colors.info, tint: Colors.infoSubtle },
  { label: 'Polls', icon: 'stats-chart-outline', accent: '#D49BD7', tint: '#302334' },
];

function mergeUnique<T extends { id: string }>(previous: T[], next: T[], reset: boolean) {
  const rows = reset ? [] : previous;
  const byId = new Map(rows.map((item) => [item.id, item]));
  next.forEach((item) => byId.set(item.id, item));
  return [...byId.values()];
}

function postFilter(post: CommunityPost): FeedFilter | null {
  if (post.type === 'idea') return 'Ideas';
  if (post.type === 'project') return 'Builds';
  if (post.type === 'question') {
    return 'Problems';
  }
  if (post.type === 'event_collab') return 'Help Needed';
  if (post.type === 'poll') return 'Polls';
  if (post.type === 'story' || post.type === 'achievement') return 'Posts';
  return null;
}

export default function HomeScreen() {
  const v2Home = isV2Enabled('V2_HOME_FEED');
  const v2Ideas = isV2Enabled('V2_IDEA_HUB');
  const { session } = useAuth();
  const accountId = session?.user.id || null;
  const { width } = useWindowDimensions();
  const { addCommunityPost, toggleLikePost, toggleSavePost, applyToCollaborate } = useApp();
  const [ideas, setIdeas] = useState<StudentIdea[]>([]);
  const [problems, setProblems] = useState<StudentProblem[]>([]);
  const [helpRequests, setHelpRequests] = useState<StudentHelpRequest[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [services, setServices] = useState<StudentService[]>([]);
  const [v2Items, setV2Items] = useState<V2FeedItem[]>([]);
  const [v2HasMore, setV2HasMore] = useState(true);
  const v2Cursor = useRef<V2FeedCursor | null>(null);
  const [filter, setFilter] = useState<FeedFilter>('All');
  const [featuredFilter, setFeaturedFilter] = useState<FeaturedFilter>('Trending');
  const [sourceErrors, setSourceErrors] = useState<Partial<Record<FeedSource, string>>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sourceHasMore, setSourceHasMore] = useState<Record<FeedSource, boolean>>({ ideas: true, problems: true, help: true, posts: true, services: true });
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [composerChoiceOpen, setComposerChoiceOpen] = useState(false);
  const [composerChoice, setComposerChoice] = useState<CommunityPostType | null>(null);
  const [communityForm, setCommunityForm] = useState<'problem' | 'help' | null>(null);
  const [collaborationPost, setCollaborationPost] = useState<CommunityPost | null>(null);
  const [collaborationNote, setCollaborationNote] = useState('');
  const [collaborationBusy, setCollaborationBusy] = useState(false);
  const feedListRef = useRef<FlatList<HomeFeedEntry>>(null);
  const discoveryHeaderHeight = useRef(0);
  const requestVersion = useRef(0);
  const loadingMoreRef = useRef(false);
  const offsets = useRef<Record<FeedSource, number>>({ ideas: 0, problems: 0, help: 0, posts: 0, services: 0 });
  const canLoadMore = useRef<Record<FeedSource, boolean>>({ ideas: true, problems: true, help: true, posts: true, services: true });
  const lastLoaded = useRef(0);
  const loadedFilter = useRef<FeedFilter | null>(null);
  const loadedUser = useRef<string | null>(null);
  const diagnosticsStarted = useRef(false);
  const v2Draft = useRef(new V2ContentDraft());

  const publishV2 = async (input: V2CreateInput) => {
    const id = await v2Draft.current.submit(input);
    try {
      const refreshed = await loadPage(true);
      const published = await v2FeedRepository.detail(id);
      if (published) setV2Items((items) => [published, ...items.filter((item) => item.content.id !== id)]);
      else Alert.alert('Published', 'The content was published, but it is not visible in the current feed. Refresh or check its visibility.');
      if (refreshed === false) Alert.alert('Published', 'The content was published, but the feed could not refresh. Pull to refresh to load it.');
      if (__DEV__) console.info('[V2 create]', { readSource: 'v2', writeSource: 'v2', schema: 'studos_v2', contentId: id, feedRefresh: refreshed === false ? 'failed' : published ? 'loaded' : 'not-visible', legacyWriteAttempts: 0 });
    } catch {
      Alert.alert('Published', 'The content was published, but the feed could not refresh. Pull to refresh to load it.');
      if (__DEV__) console.info('[V2 create]', { readSource: 'v2', writeSource: 'v2', schema: 'studos_v2', contentId: id, feedRefresh: 'failed', legacyWriteAttempts: 0 });
    }
    return id;
  };

  useEffect(() => {
    if (!isV2Enabled('V2_DIAGNOSTICS') || diagnosticsStarted.current) return;
    diagnosticsStarted.current = true;
    void runV2Diagnostics().catch((error) => {
      const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code || 'UNKNOWN') : 'AUTH_REQUIRED';
      console.info('[StudOS V2 diagnostic]', { operation: 'diagnostic-session', relation: 'auth.session', status: 'error', errorCode: code, durationMs: 0, visibleRowCount: null });
    });
  }, []);

  const loadPage = useCallback(async (reset: boolean) => {
    if (!reset && loadingMoreRef.current) return;
    if (v2Home) {
      if (!reset && !v2HasMore) return;
      if (reset) { setLoading(true); setRefreshing(true); }
      else { loadingMoreRef.current = true; setLoadingMore(true); }
      const version = ++requestVersion.current;
      try {
        const page = await v2FeedRepository.page({ cursor: reset ? null : v2Cursor.current, limit: PAGE_SIZE });
        if (version !== requestVersion.current) return false;
        setV2Items((previous) => {
          const byId = new Map((reset ? [] : previous).map((item) => [item.content.id, item]));
          page.items.forEach((item) => byId.set(item.content.id, item));
          return [...byId.values()];
        });
        v2Cursor.current = page.nextCursor;
        setV2HasMore(page.hasMore);
        setSourceErrors({});
        if (reset) { lastLoaded.current = Date.now(); loadedFilter.current = filter; loadedUser.current = accountId; }
        return true;
      } catch (cause) {
        if (version === requestVersion.current) setSourceErrors({ posts: cause instanceof Error ? cause.message : 'V2 feed could not be loaded.' });
        return false;
      } finally {
        if (version === requestVersion.current) { setLoading(false); setRefreshing(false); setLoadingMore(false); loadingMoreRef.current = false; }
      }
    }
    if (!reset) { loadingMoreRef.current = true; setLoadingMore(true); }
    else {
      setLoading(true);
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
    const version = ++requestVersion.current;
    const pageOffsets = reset ? { ideas: 0, problems: 0, help: 0, posts: 0, services: 0 } : { ...offsets.current };
    const requests = {
      ideas: () => getIdeas({ offset: pageOffsets.ideas, limit: PAGE_SIZE }),
      problems: () => studentCommunityService.problems(pageOffsets.problems, PAGE_SIZE),
      help: () => studentCommunityService.helpRequests(pageOffsets.help, PAGE_SIZE),
      posts: () => postService.feed(Math.floor(pageOffsets.posts / PAGE_SIZE) + 1, PAGE_SIZE),
      services: () => studentServicesService.list({ offset: pageOffsets.services, limit: PAGE_SIZE }),
    };
    const activeSources = SOURCES.filter((source) => sourceMatchesFilter(source, filter));
    const results = await Promise.allSettled(activeSources.map((source) => requests[source]()));
    if (version !== requestVersion.current) return;
    results.forEach((result, index) => {
      const source = activeSources[index];
      if (result.status === 'rejected') {
        setSourceErrors((current) => ({ ...current, [source]: result.reason instanceof Error ? result.reason.message : `${source} could not be loaded.` }));
        canLoadMore.current[source] = false;
        setSourceHasMore((current) => ({ ...current, [source]: false }));
        return;
      }
      setSourceErrors((current) => { const next = { ...current }; delete next[source]; return next; });
      if (source === 'ideas') {
        const page = result.value as Awaited<ReturnType<typeof requests.ideas>>;
        setIdeas((current) => mergeUnique(current, page.items, reset));
        offsets.current.ideas = pageOffsets.ideas + page.items.length;
        canLoadMore.current.ideas = page.hasMore;
        setSourceHasMore((current) => ({ ...current, ideas: page.hasMore }));
      } else if (source === 'problems') {
        const page = result.value as StudentProblem[];
        setProblems((current) => mergeUnique(current, page, reset));
        offsets.current.problems = pageOffsets.problems + page.length;
        canLoadMore.current.problems = page.length === PAGE_SIZE;
        setSourceHasMore((current) => ({ ...current, problems: page.length === PAGE_SIZE }));
      } else if (source === 'help') {
        const page = result.value as StudentHelpRequest[];
        setHelpRequests((current) => mergeUnique(current, page, reset));
        offsets.current.help = pageOffsets.help + page.length;
        canLoadMore.current.help = page.length === PAGE_SIZE;
        setSourceHasMore((current) => ({ ...current, help: page.length === PAGE_SIZE }));
      } else if (source === 'posts') {
        const page = (result.value as Awaited<ReturnType<typeof requests.posts>>).posts;
        setPosts((current) => mergeUnique(current, page, reset));
        offsets.current.posts = pageOffsets.posts + page.length;
        canLoadMore.current.posts = (result.value as Awaited<ReturnType<typeof requests.posts>>).hasMore;
        setSourceHasMore((current) => ({ ...current, posts: (result.value as Awaited<ReturnType<typeof requests.posts>>).hasMore }));
      } else {
        const page = result.value as StudentService[];
        setServices((current) => mergeUnique(current, page, reset));
        offsets.current.services = pageOffsets.services + page.length;
        canLoadMore.current.services = page.length === PAGE_SIZE;
        setSourceHasMore((current) => ({ ...current, services: page.length === PAGE_SIZE }));
      }
    });
    setLoading(false);
    setRefreshing(false);
    loadingMoreRef.current = false;
    setLoadingMore(false);
    if (reset) {
      lastLoaded.current = Date.now();
      loadedFilter.current = filter;
      loadedUser.current = accountId;
    }
  }, [accountId, filter, v2Home, v2HasMore]);

  useFocusEffect(useCallback(() => {
    if (!lastLoaded.current || loadedFilter.current !== filter || loadedUser.current !== accountId || Date.now() - lastLoaded.current > 30_000) void loadPage(true);
  }, [accountId, filter, loadPage]));

  const entries = useMemo<HomeFeedEntry[]>(() => {
    if (v2Home) return v2Items.map(toV2HomeEntry).filter((entry) => {
      const kind = entry.kind === 'post' ? entry.data.metadata?.v2ContentType : undefined;
      if (filter === 'All') return true;
      if (filter === 'Posts') return kind === 'story' || kind === 'achievement';
      if (filter === 'Builds') return kind === 'project';
      if (filter === 'Polls') return kind === 'poll';
      if (filter === 'Ideas') return kind === 'idea';
      if (filter === 'Problems') return kind === 'problem';
      if (filter === 'Help Needed') return kind === 'help_request' || kind === 'team_opening';
      return kind === 'service';
    });
    const rows: HomeFeedEntry[] = [
      ...ideas.map((data) => ({ kind: 'idea' as const, id: data.id, createdAt: data.createdAt, data })),
      ...problems.map((data) => ({ kind: 'problem' as const, id: data.id, createdAt: data.createdAt, data })),
      ...helpRequests.map((data) => ({ kind: 'help' as const, id: data.id, createdAt: data.createdAt, data })),
      ...posts.map((data) => ({ kind: 'post' as const, id: data.id, createdAt: data.createdAt, data })),
      ...services.map((data) => ({ kind: 'service' as const, id: data.id, createdAt: data.createdAt || '', data })),
    ];
    const seen = new Set<string>();
    return rows.filter((row) => {
      // PDFs belong in Study Hub and profile Contributions; they are not a Home Feed category.
      if (row.kind === 'post' && row.data.type === 'study_material') return false;
      const key = `${row.kind}:${row.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      if (filter === 'All') return true;
      if (row.kind === 'idea') return filter === 'Ideas';
      if (row.kind === 'problem') return filter === 'Problems';
      if (row.kind === 'help') return filter === 'Help Needed';
      if (row.kind === 'service') return filter === 'Services';
      return postFilter(row.data) === filter;
    }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [filter, ideas, problems, helpRequests, posts, services, v2Home, v2Items]);

  const discoveryEntries = useMemo<HomeFeedEntry[]>(() => {
    if (v2Home) {
      return v2Items.map(toV2HomeEntry).filter((entry) => {
        if (entry.kind !== 'post') return true;
        return entry.data.type !== 'study_material';
      });
    }
    const rows: HomeFeedEntry[] = [
      ...ideas.map((data) => ({ kind: 'idea' as const, id: data.id, createdAt: data.createdAt, data })),
      ...problems.map((data) => ({ kind: 'problem' as const, id: data.id, createdAt: data.createdAt, data })),
      ...helpRequests.map((data) => ({ kind: 'help' as const, id: data.id, createdAt: data.createdAt, data })),
      ...posts.map((data) => ({ kind: 'post' as const, id: data.id, createdAt: data.createdAt, data })),
      ...services.map((data) => ({ kind: 'service' as const, id: data.id, createdAt: data.createdAt || '', data })),
    ];
    const seen = new Set<string>();
    return rows.filter((row) => {
      if (row.kind === 'post' && row.data.type === 'study_material') return false;
      const key = `${row.kind}:${row.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [ideas, problems, helpRequests, posts, services, v2Home, v2Items]);

  const featuredEntries = useMemo(() => {
    const matching = discoveryEntries.filter((entry) => {
      if (featuredFilter === 'Trending') return true;
      const category = homeEntryCategory(entry);
      return category === (featuredFilter === 'Builds' ? 'Builds' : featuredFilter === 'Help Needed' ? 'Help Needed' : featuredFilter);
    });
    return [...matching].sort((a, b) => {
      if (featuredFilter === 'Trending') {
        const scoreDiff = homeEntryEngagementScore(b) - homeEntryEngagementScore(a);
        if (scoreDiff !== 0) return scoreDiff;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    }).slice(0, 12);
  }, [discoveryEntries, featuredFilter]);

  const anyMore = v2Home ? v2HasMore : SOURCES.some((source) => sourceMatchesFilter(source, filter) && sourceHasMore[source]);
  const retryLoad = () => { setRefreshing(true); void loadPage(true); };
  const refresh = () => { setRefreshing(true); void loadPage(true); };
  const loadMore = () => { if (anyMore && !loadingMoreRef.current) void loadPage(false); };
  const requireAuth = (message: string) => {
    if (session?.user.id) return true;
    Alert.alert('Sign in required', message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign in', onPress: () => router.push('/login' as never) }]);
    return false;
  };

  const onIdeaAction = async (idea: StudentIdea, action: 'spark' | 'save') => {
    if (v2Ideas) { Alert.alert('Read-only preview', 'Idea reactions and bookmarks are not enabled during Phase 5D.'); return; }
    if (!requireAuth(action === 'spark' ? 'Sign in to Spark ideas.' : 'Sign in to save ideas.')) return;
    const busy = `${action}:${idea.id}`;
    if (busyAction) return;
    const trace = beginInteractionTrace(`idea.${action}`);
    setBusyAction(busy);
    setIdeas((rows) => rows.map((row) => row.id !== idea.id ? row : action === 'spark'
      ? { ...row, isSparkedByViewer: !row.isSparkedByViewer, sparkCount: row.sparkCount == null ? null : Math.max(0, row.sparkCount + (row.isSparkedByViewer ? -1 : 1)) }
      : { ...row, isSavedByViewer: !row.isSavedByViewer }));
    try {
      if (action === 'spark') {
        const active = await trace.request(() => toggleIdeaSpark(idea.id, session?.user.id));
        setIdeas((rows) => rows.map((row) => row.id === idea.id && row.isSparkedByViewer !== active ? { ...row, isSparkedByViewer: active, sparkCount: row.sparkCount == null ? null : Math.max(0, row.sparkCount + (active ? 1 : -1)) } : row));
      } else {
        const active = await trace.request(() => toggleIdeaSave(idea.id, session?.user.id));
        setIdeas((rows) => rows.map((row) => row.id === idea.id ? { ...row, isSavedByViewer: active } : row));
      }
    } catch (cause) { setIdeas((rows) => rows.map((row) => row.id === idea.id ? idea : row)); Alert.alert('Could not update idea', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); trace.finish(); }
  };

  const onPostAction = async (post: CommunityPost, action: 'like' | 'save') => {
    if (!requireAuth(action === 'like' ? 'Sign in to react to posts.' : 'Sign in to save posts.')) return;
    const busy = `${action}:${post.id}`;
    if (busyAction) return;
    setBusyAction(busy);
    const oldLiked = Boolean(post.isLiked);
    const oldSaved = Boolean(post.isSaved);
    setPosts((rows) => rows.map((row) => row.id === post.id ? action === 'like'
      ? { ...row, isLiked: !oldLiked, likesCount: typeof row.likesCount === 'number' ? Math.max(0, row.likesCount + (oldLiked ? -1 : 1)) : undefined }
      : { ...row, isSaved: !oldSaved } : row));
    try { if (action === 'like') await toggleLikePost(post.id); else await toggleSavePost(post.id); }
    catch (cause) {
      setPosts((rows) => rows.map((row) => row.id === post.id ? { ...row, isLiked: oldLiked, isSaved: oldSaved, likesCount: post.likesCount } : row));
      Alert.alert('Could not update post', cause instanceof Error ? cause.message : 'Please try again.');
    } finally { setBusyAction(null); }
  };

  const onServiceSave = async (service: StudentService) => {
    if (!requireAuth('Sign in to save services.') || busyAction) return;
    const previous = Boolean(service.isSavedByViewer);
    setBusyAction(`save:${service.id}`);
    setServices((rows) => rows.map((row) => row.id === service.id ? { ...row, isSavedByViewer: !previous } : row));
    try { const saved = await studentServicesService.toggleSaved(service.id, service.source || 'legacy'); setServices((rows) => rows.map((row) => row.id === service.id ? { ...row, isSavedByViewer: saved } : row)); }
    catch (cause) { setServices((rows) => rows.map((row) => row.id === service.id ? { ...row, isSavedByViewer: previous } : row)); Alert.alert('Could not save service', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const onProblemVote = async (problem: StudentProblem) => {
    if (!requireAuth('Sign in to upvote problems.') || busyAction) return;
    const trace = beginInteractionTrace('problem.vote');
    setBusyAction(`vote:${problem.id}`);
    const wasUpvoted = Boolean(problem.engagement?.hasUpvoted);
    setProblems((rows) => rows.map((row) => row.id === problem.id ? { ...row, engagement: { voteCount: Math.max(0, (row.engagement?.voteCount || 0) + (wasUpvoted ? -1 : 1)), hasUpvoted: !wasUpvoted, isSaved: Boolean(row.engagement?.isSaved), suggestionCount: row.engagement?.suggestionCount || 0 } } : row));
    try {
      const active = await trace.request(() => problemInteractionService.toggleVote(problem.id));
      if (active !== !wasUpvoted) setProblems((rows) => rows.map((row) => row.id === problem.id ? problem : row));
    } catch (cause) { setProblems((rows) => rows.map((row) => row.id === problem.id ? problem : row)); Alert.alert('Could not upvote problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); trace.finish(); }
  };

  const onProblemSave = async (problem: StudentProblem) => {
    if (!requireAuth('Sign in to save problems.') || busyAction) return;
    setBusyAction(`save:${problem.id}`);
    setProblems((rows) => rows.map((row) => row.id === problem.id ? { ...row, engagement: { voteCount: row.engagement?.voteCount || 0, hasUpvoted: Boolean(row.engagement?.hasUpvoted), suggestionCount: row.engagement?.suggestionCount || 0, isSaved: !row.engagement?.isSaved } } : row));
    try {
      const active = await problemInteractionService.toggleSaved(problem.id);
      setProblems((rows) => rows.map((row) => row.id === problem.id ? { ...row, engagement: { voteCount: row.engagement?.voteCount || 0, hasUpvoted: Boolean(row.engagement?.hasUpvoted), suggestionCount: row.engagement?.suggestionCount || 0, isSaved: active } } : row));
    } catch (cause) { setProblems((rows) => rows.map((row) => row.id === problem.id ? problem : row)); Alert.alert('Could not save problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const onHelpSave = async (help: StudentHelpRequest) => {
    if (!requireAuth('Sign in to save help requests.') || busyAction) return;
    setBusyAction(`save:${help.id}`);
    setHelpRequests((rows) => rows.map((row) => row.id === help.id ? { ...row, isSavedByViewer: !row.isSavedByViewer } : row));
    try {
      const active = await studentCommunityService.toggleHelpSaved(help.id);
      setHelpRequests((rows) => rows.map((row) => row.id === help.id ? { ...row, isSavedByViewer: active } : row));
    } catch (cause) { setHelpRequests((rows) => rows.map((row) => row.id === help.id ? help : row)); Alert.alert('Could not save help request', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const offerHelp = async (help: StudentHelpRequest) => {
    if (!requireAuth('Sign in to offer help.') || busyAction) return;
    if (help.authorId === session?.user.id) { Alert.alert('Your help request', 'You cannot offer help to yourself.'); return; }
    setBusyAction(`offer:${help.id}`);
    try {
      const result = await chatService.startOrRequest(help.authorId, `Hi, I can help with your request: ${help.title}.`);
      if (result.kind === 'conversation') router.push({ pathname: '/chat/[id]', params: { id: result.conversationId } } as never);
      else if (result.kind === 'pending') Alert.alert('Request pending', 'A message request is already pending for this student.');
      else Alert.alert('Offer sent', 'Your message request is pending.');
    }
    catch (cause) { Alert.alert('Could not offer help', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const contactService = async (service: StudentService) => {
    if (!requireAuth('Sign in to contact this student.') || busyAction) return;
    if (service.provider.id === session?.user.id) return;
    setBusyAction(`contact:${service.id}`);
    try { router.push({ pathname: '/messages', params: { recipient: service.provider.id, intro: `Hi, I’m interested in your service: ${service.title}.` } }); }
    catch (cause) { Alert.alert('Could not contact provider', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const manageService = (service: StudentService) => {
    if (service.source !== 'v2') { Alert.alert('Management unavailable', 'Historical V1 services remain readable. Their records are not changed from this app.'); return; }
    Alert.alert('Manage service', service.title, [
    { text: 'Edit', onPress: () => router.push({ pathname: '/(tabs)/swipe', params: { section: 'services', editServiceId: service.id } } as never) },
    { text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Delete service?', 'This removes your service from Connect.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await studentServicesService.remove(service.id, service.source || 'legacy'); setServices((rows) => rows.filter((row) => row.id !== service.id)); } catch (cause) { Alert.alert('Could not delete service', cause instanceof Error ? cause.message : 'Please try again.'); } } },
    ]) },
    { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const submitCollaborationRequest = async () => {
    if (!collaborationPost || !collaborationNote.trim() || collaborationBusy) return;
    if (!requireAuth('Sign in to request collaboration.')) return;
    setCollaborationBusy(true);
    try {
      const result = await applyToCollaborate(collaborationPost.id, collaborationNote.trim());
      Alert.alert(result.success ? 'Request sent' : 'Request not sent', result.message);
      if (result.success) { setCollaborationPost(null); setCollaborationNote(''); }
    } catch (cause) { Alert.alert('Could not send request', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setCollaborationBusy(false); }
  };

  const openEntry = (entry: HomeFeedEntry) => {
    if (v2Home) { router.push({ pathname: '/v2-content/[id]', params: { id: entry.id } } as never); return; }
    if (entry.kind === 'idea' && entry.data.source === 'v2') router.push({ pathname: '/v2-content/[id]', params: { id: entry.id } } as never);
    else if (entry.kind === 'idea') router.push({ pathname: '/ideahub/[id]', params: { id: entry.id } } as never);
    else if (entry.kind === 'post' && entry.data.type === 'study_material' && entry.data.document?.id) router.push(resourceReaderRoute(entry.data.document));
    else if (entry.kind === 'post') router.push({ pathname: entry.data.metadata?.v2Preview === true ? '/v2-content/[id]' : '/post/[id]', params: { id: entry.id } } as never);
    else if (entry.kind === 'service') router.push({ pathname: '/service/[id]', params: { id: entry.id, source: entry.data.source === 'v2' ? 'v2' : 'legacy' } } as never);
    else router.push({ pathname: '/community/[kind]/[id]', params: { kind: entry.kind === 'problem' ? 'problem' : 'help', id: entry.id } } as never);
  };

  const openAuthor = (entry: HomeFeedEntry) => {
    if (entry.kind === 'idea') router.push(studentProfileRoute(entry.data.author.identity) as never);
    else if (entry.kind === 'post') router.push(`/student/real/${entry.data.author.id}` as never);
    else if (entry.kind === 'service') router.push(`/student/real/${entry.data.provider.id}` as never);
    else router.push(studentProfileRoute(entry.data.author.identity) as never);
  };

  const submitCommunityRecord = async (draft: CommunityDraft) => {
    if (v2Home) {
      await publishV2({
        kind: communityForm === 'problem' ? 'problem' : 'help_request',
        title: draft.title, description: draft.description,
        visibility: draft.visibility === 'private' ? 'private' : 'public',
        details: communityForm === 'problem'
          ? { context: draft.context || null, expected_outcome: draft.expectedSolution || null }
          : { help_type: draft.helpType || 'general' },
        tags: draft.tags, skills: draft.skillsNeeded,
        skillRelationship: 'required', links: draft.attachments,
      });
      return;
    }
    if (communityForm === 'problem') {
      const created = await studentCommunityService.createProblem(draft);
      if (created.visibility === 'public') setProblems((rows) => mergeUnique(rows, [created], false)); return;
    }
    if (communityForm === 'help') {
      const created = await studentCommunityService.createHelpRequest(draft);
      if (created.visibility === 'public') setHelpRequests((rows) => mergeUnique(rows, [created], false));
    }
  };

  const submitPost = async (draft: Parameters<typeof addCommunityPost>[0]) => {
    // Services use the same V2 directory and lifecycle from Home and Connect.
    // The composer picker returns a canonical categories.id UUID; do not turn it
    // into a free-text tag or pass it through the generic content path.
    if (draft.type === 'service') {
      const priceText = draft.servicePricing?.trim() || '';
      const created = await studentServicesService.create({
        title: draft.title.trim(),
        description: [
          draft.content.trim(),
          draft.serviceAvailability?.trim() ? `Availability: ${draft.serviceAvailability.trim()}` : '',
        ].filter(Boolean).join('\n\n'),
        categoryId: draft.category?.trim() || '',
        priceFrom: parseServicePrice(priceText),
        visibility: draft.visibility || 'public',
      });
      if (created.visibility === 'public') setServices((rows) => mergeUnique(rows, [created], false));
      return;
    }

    if (v2Home) {
      const kind = draft.type;
      if (!['story', 'achievement', 'project', 'idea'].includes(kind)) {
        throw new Error('This content type needs its dedicated creation form.');
      }
      if ((kind === 'idea' || kind === 'project') && draft.rolesNeeded?.length) {
        throw new Error('Required roles cannot be saved to V2 yet. Remove the roles before publishing.');
      }
      const details = kind === 'idea'
        ? { problem_statement: draft.problemStatement || null, proposed_solution: draft.proposedSolution || null, stage: draft.stage || 'concept', collaboration_open: true }
        : kind === 'project'
          ? { github_url: draft.githubUrl || null, demo_url: draft.demoUrl || null, collaboration_open: Boolean(draft.rolesNeeded?.length) }
          : {};
      await publishV2({
        kind: kind as V2CreateInput['kind'], title: draft.title || draft.content.trim().slice(0, 80),
        description: draft.content,
        visibility: draft.visibility === 'private' ? 'private' : 'public',
        details, tags: draft.tags,
        skills: draft.skills,
        skillRelationship: kind === 'idea' || kind === 'project' ? 'required' : 'used',
        links: draft.links,
      });
      return;
    }
    if (draft.type === 'idea') {
      if (v2Ideas) throw new Error('Create this V2 idea through the Idea Hub form.');
      const created = await createStudentIdea({
        title: draft.title,
        description: draft.content,
        problemStatement: draft.problemStatement,
        proposedSolution: draft.proposedSolution,
        stage: draft.stage,
        tags: draft.tags,
        skillsNeeded: draft.skills,
        rolesNeeded: draft.rolesNeeded,
        links: draft.links,
        collaborationOpen: true,
        visibility: draft.visibility || 'public',
      });
      if (created.visibility === 'public') setIdeas((rows) => mergeUnique(rows, [created], false));
      return;
    }
    const created = await addCommunityPost(draft);
    if (created.visibility === 'public') setPosts((rows) => mergeUnique(rows, [created], false));
  };

  const renderEntry = ({ item }: { item: HomeFeedEntry }) => <HomeFeedItem
    entry={item}
    busyAction={busyAction}
    onOpen={() => openEntry(item)}
    onCardPress={() => openEntry(item)}
    onAuthor={() => openAuthor(item)}
    onSpark={!v2Home && !v2Ideas && item.kind === 'idea' ? () => void onIdeaAction(item.data, 'spark') : undefined}
    onSaveIdea={!v2Home && !v2Ideas && item.kind === 'idea' ? () => void onIdeaAction(item.data, 'save') : undefined}
    onLike={!v2Home && item.kind === 'post' ? () => void onPostAction(item.data, 'like') : undefined}
    onSavePost={!v2Home && item.kind === 'post' ? () => void onPostAction(item.data, 'save') : undefined}
    onCollaborate={!v2Home && item.kind === 'post' ? () => { setCollaborationPost(item.data); setCollaborationNote(''); } : undefined}
    onVoteProblem={!v2Home && item.kind === 'problem' ? () => void onProblemVote(item.data) : undefined}
    onDiscussProblem={!v2Home && item.kind === 'problem' ? () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'problem', id: item.id, discussion: '1' } } as never) : undefined}
    onSaveProblem={!v2Home && item.kind === 'problem' ? () => void onProblemSave(item.data) : undefined}
    onSuggestProblem={!v2Home && item.kind === 'problem' ? () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'problem', id: item.id, suggest: '1' } } as never) : undefined}
    onSaveHelp={!v2Home && item.kind === 'help' ? () => void onHelpSave(item.data) : undefined}
    onOfferHelp={chatRequestsEnabled && !v2Home && item.kind === 'help' ? () => void offerHelp(item.data) : undefined}
    onSaveService={!v2Home && item.kind === 'service' ? () => void onServiceSave(item.data) : undefined}
    onContactService={chatRequestsEnabled && !v2Home && item.kind === 'service' ? () => void contactService(item.data) : undefined}
    onServiceDetails={!v2Home && item.kind === 'service' ? () => router.push({ pathname: '/service/[id]', params: { id: item.id, source: item.data.source === 'v2' ? 'v2' : 'legacy' } } as never) : undefined}
    onManageService={!v2Home && item.kind === 'service' && item.data.provider.id === session?.user.id && item.data.source === 'v2' ? () => manageService(item.data) : undefined}
    isServiceOwner={!v2Home && item.kind === 'service' && item.data.provider.id === session?.user.id && item.data.source === 'v2'}
  />;

  const visibleErrors = Object.entries(sourceErrors).filter(([source]) => v2Home || filter === 'All' || sourceMatchesFilter(source as FeedSource, filter));
  const columns = 3;
  const discoveryGap = 8;
  const discoveryWidth = Math.min(width - 32, 420);
  const tileWidth = (discoveryWidth - (discoveryGap * (columns - 1))) / columns;
  const featuredCardWidth = width >= 840 ? 248 : Math.min(248, width - 72);

  const listHeader = <View
    onLayout={(event) => { discoveryHeaderHeight.current = event.nativeEvent.layout.height; }}
    style={[styles.discoveryHeader, { maxWidth: Math.min(width, 452) }]}
  >
    <View style={styles.discoveryTopRow}>
      <Text style={styles.discoveryTitle}>Explore</Text>
      <View style={styles.headerActions}>
        {isV2Enabled('V2_TOOLKIT') ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open Student Toolkit" onPress={() => router.push('/toolkit' as never)} style={styles.headerAction}><Ionicons name="grid-outline" size={18} color={Colors.textSecondary}/></TouchableOpacity> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Create content" onPress={() => session ? setComposerChoiceOpen(true) : router.push('/login' as never)} style={styles.headerAction}><Ionicons name="add" size={20} color={Colors.primary}/></TouchableOpacity>
      </View>
    </View>

    <View style={[styles.categoryGrid, { width: discoveryWidth, columnGap: discoveryGap, rowGap: discoveryGap }]}>
      {CATEGORY_TILES.map((tile) => {
        const selected = filter === tile.label;
        return <Pressable
          key={tile.label}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          accessibilityLabel={`Filter feed by ${tile.label}`}
          onPress={() => {
            setFilter(tile.label);
            feedListRef.current?.scrollToOffset({ offset: discoveryHeaderHeight.current, animated: true });
          }}
          style={[styles.categoryTile, { width: tileWidth, backgroundColor: selected ? tile.tint : Colors.surface }, selected && { borderColor: tile.accent }]}
        >
          <View style={[styles.categoryIcon, { backgroundColor: tile.tint }]}>
            <Ionicons name={tile.icon} size={22} color={tile.accent}/>
          </View>
          <Text numberOfLines={2} style={[styles.categoryName, selected && { color: tile.accent }]}>{tile.label}</Text>
        </Pressable>;
      })}
    </View>

    <View style={styles.featuredSection}>
      <View style={styles.sectionHeading}>
        <View>
          <Text style={styles.sectionTitle}>Featured</Text>
          <Text style={styles.sectionSubtitle}>Discover what students are creating.</Text>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredFilters} style={styles.featuredFiltersScroll}>
        {FEATURED_FILTERS.map((item) => <Pressable
          key={item}
          accessibilityRole="tab"
          accessibilityState={{ selected: featuredFilter === item }}
          onPress={() => setFeaturedFilter(item)}
          style={[styles.featuredFilter, featuredFilter === item && styles.featuredFilterSelected]}
        >
          <Text style={[styles.featuredFilterText, featuredFilter === item && styles.featuredFilterTextSelected]}>{item}</Text>
        </Pressable>)}
      </ScrollView>
      {featuredEntries.length ? <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={featuredCardWidth + 10}
        snapToAlignment="start"
        disableIntervalMomentum
        contentContainerStyle={styles.featuredCarousel}
        style={styles.featuredCarouselScroll}
      >
        {featuredEntries.map((entry) => <FeaturedContentCard key={`${entry.kind}:${entry.id}`} entry={entry} width={featuredCardWidth} onOpen={() => openEntry(entry)}/>)}
      </ScrollView> : <View style={styles.featuredEmpty}><Ionicons name="newspaper-outline" size={22} color={Colors.textMuted}/><Text style={styles.featuredEmptyText}>No featured content in this category yet.</Text></View>}
    </View>

    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open Student Toolkit"
      onPress={() => router.push('/toolkit' as never)}
      style={({ pressed }) => [styles.exploreMore, pressed && styles.exploreMorePressed]}
    >
      <View>
        <Text style={styles.sectionTitle}>Explore More</Text>
        <Text style={styles.sectionSubtitle}>More ways to discover STUDOS are coming soon.</Text>
      </View>
      <View style={styles.exploreIcon}><Ionicons name="grid-outline" size={17} color={Colors.textMuted}/></View>
    </Pressable>
  </View>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Header hideGreeting searchPosition="right" brandAlignment="left" />
    <FlatList
      ref={feedListRef}
      data={entries}
      renderItem={renderEntry}
      keyExtractor={(item) => `${item.kind}:${item.id}`}
      extraData={`${filter}:${busyAction}`}
      ListHeaderComponent={listHeader}
      contentContainerStyle={styles.feedContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing && entries.length > 0} onRefresh={refresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
      onEndReached={loadMore}
      onEndReachedThreshold={0.55}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      ListEmptyComponent={loading ? <FeedLoadingState/> : visibleErrors.length ? <View style={styles.emptyState}><Ionicons name="cloud-offline-outline" size={27} color={Colors.textMuted}/><Text style={styles.emptyText}>We couldn’t load this feed. Check your connection and try again.</Text><TouchableOpacity accessibilityRole="button" onPress={retryLoad} style={styles.emptyAction}><Text style={styles.retryText}>Retry</Text></TouchableOpacity></View> : <View style={styles.emptyState}><Ionicons name="people-outline" size={28} color={Colors.primary}/><Text style={styles.emptyTitle}>Your community starts here</Text><Text style={styles.emptyText}>Share a thought, idea or project to get the conversation going.</Text><TouchableOpacity accessibilityRole="button" onPress={() => session ? setComposerChoiceOpen(true) : router.push('/login' as never)} style={styles.emptyAction}><Text style={styles.retryText}>Create your first post</Text></TouchableOpacity></View>}
      ListFooterComponent={loading ? <View /> : loadingMore ? <FeedLoadingState/> : visibleErrors.length > 0 && entries.length > 0 ? <TouchableOpacity accessibilityRole="button" onPress={retryLoad} style={styles.partialError}><Text style={styles.partialErrorText}>{`${visibleErrors.map(([source]) => source === 'help' ? 'Help Needed' : source[0].toUpperCase() + source.slice(1)).join(', ')} could not refresh. Showing previously loaded items · Retry`}</Text></TouchableOpacity> : anyMore ? <View style={styles.footerSpace}/> : <View style={styles.footerSpace}/>}
    />

    <Modal visible={composerChoiceOpen} transparent animationType="slide" onRequestClose={() => setComposerChoiceOpen(false)}>
      <Pressable style={styles.modalScrim} onPress={() => setComposerChoiceOpen(false)}><Pressable style={styles.choiceSheet} onPress={(event) => event.stopPropagation()}>
        <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.sheetTitle}>Create</Text>
        <CreateOption label="Story" icon="create-outline" onPress={() => { setComposerChoiceOpen(false); setComposerChoice('story'); }}/>
        <CreateOption label="Achievement" icon="ribbon-outline" onPress={() => { setComposerChoiceOpen(false); setComposerChoice('achievement'); }}/>
        <CreateOption label="Idea" icon="bulb-outline" onPress={() => { setComposerChoiceOpen(false); if (v2Home) setComposerChoice('idea'); else router.push('/ideahub/submit' as never); }}/>
        <CreateOption label="Problem" icon="help-circle-outline" onPress={() => { setComposerChoiceOpen(false); setCommunityForm('problem'); }}/>
        <CreateOption label="Build" icon="construct-outline" onPress={() => { setComposerChoiceOpen(false); setComposerChoice('project'); }}/>
        <CreateOption label="Help Needed" icon="hand-right-outline" onPress={() => { setComposerChoiceOpen(false); setCommunityForm('help'); }}/>
        <CreateOption label="Service" icon="briefcase-outline" onPress={() => { setComposerChoiceOpen(false); setComposerChoice('service'); }}/>
        <CreateOption label="Poll" icon="stats-chart-outline" onPress={() => { setComposerChoiceOpen(false); router.push('/poll/create' as never); }}/>
        <TouchableOpacity accessibilityRole="button" style={styles.cancel} onPress={() => setComposerChoiceOpen(false)}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
        </ScrollView>
      </Pressable></Pressable>
    </Modal>
    {composerChoice ? <PostComposerModal key={composerChoice} visible initialType={composerChoice} allowedTypes={[composerChoice]} v2RolesUnavailable={v2Home} onClose={() => setComposerChoice(null)} onSubmit={submitPost} /> : null}
    {communityForm ? <CommunityRecordComposer key={communityForm} visible kind={communityForm} onClose={() => setCommunityForm(null)} onSubmit={submitCommunityRecord} /> : null}
    <Modal visible={Boolean(collaborationPost)} transparent animationType="fade" onRequestClose={() => setCollaborationPost(null)}>
      <Pressable style={styles.modalScrim} onPress={() => setCollaborationPost(null)}><Pressable style={styles.collaborationSheet} onPress={(event) => event.stopPropagation()}>
        <Text style={styles.sheetTitle}>Request to collaborate</Text>
        <Text style={styles.emptyText}>{collaborationPost?.title}</Text>
        <TextInput accessibilityLabel="Collaboration request message" value={collaborationNote} onChangeText={setCollaborationNote} placeholder="Introduce yourself and what you can contribute" placeholderTextColor={Colors.textMuted} multiline maxLength={600} style={styles.collaborationInput}/>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: collaborationBusy || !collaborationNote.trim() }} disabled={collaborationBusy || !collaborationNote.trim()} onPress={() => void submitCollaborationRequest()} style={styles.sendRequest}><Text style={styles.sendRequestText}>{collaborationBusy ? 'Sending…' : 'Send request'}</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={() => setCollaborationPost(null)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
      </Pressable></Pressable>
    </Modal>
  </SafeAreaView>;
}

function sourceMatchesFilter(source: FeedSource, filter: FeedFilter) {
  return filter === 'All' || (filter === 'Ideas' && source === 'ideas') || (filter === 'Posts' && source === 'posts') || (filter === 'Problems' && source === 'problems') || (filter === 'Help Needed' && source === 'help') || (filter === 'Services' && source === 'services') || (filter === 'Builds' && source === 'posts') || (filter === 'Polls' && source === 'posts');
}

function homeEntryCategory(entry: HomeFeedEntry): FeedFilter {
  if (entry.kind === 'idea') return 'Ideas';
  if (entry.kind === 'problem') return 'Problems';
  if (entry.kind === 'help') return 'Help Needed';
  if (entry.kind === 'service') return 'Services';
  return postFilter(entry.data) || 'Posts';
}

function homeEntryEngagementScore(entry: HomeFeedEntry) {
  if (entry.kind === 'idea') return entry.data.sparkCount || 0;
  if (entry.kind === 'problem') return (entry.data.engagement?.voteCount || 0) + (entry.data.engagement?.suggestionCount || 0);
  if (entry.kind === 'help') return entry.data.isSavedByViewer ? 1 : 0;
  if (entry.kind === 'service') return entry.data.isSavedByViewer ? 1 : 0;
  return (entry.data.likesCount || 0) + (entry.data.commentsCount || 0);
}

function featuredEntryDetails(entry: HomeFeedEntry) {
  if (entry.kind === 'idea') return {
    title: entry.data.title,
    description: entry.data.description,
    author: entry.data.author?.name || 'STUDOS member',
    profile: [entry.data.author?.college, entry.data.author?.branch].filter(Boolean).join(' · '),
  };
  if (entry.kind === 'problem') return {
    title: entry.data.title,
    description: entry.data.description,
    author: entry.data.author?.name || 'STUDOS member',
    profile: [entry.data.author?.college, entry.data.author?.branch].filter(Boolean).join(' · '),
  };
  if (entry.kind === 'help') return {
    title: entry.data.title,
    description: entry.data.description,
    author: entry.data.author?.name || 'STUDOS member',
    profile: [entry.data.author?.college, entry.data.author?.branch].filter(Boolean).join(' · '),
  };
  if (entry.kind === 'service') return {
    title: entry.data.title,
    description: entry.data.description,
    author: entry.data.provider?.name || 'STUDOS member',
    profile: [entry.data.provider?.college, entry.data.provider?.branch || entry.data.provider?.degree].filter(Boolean).join(' · '),
  };
  return {
    title: entry.data.title,
    description: entry.data.content,
    author: entry.data.author?.name || 'STUDOS member',
    profile: [entry.data.author?.college, entry.data.author?.role].filter(Boolean).join(' · '),
  };
}

function featuredEngagement(entry: HomeFeedEntry) {
  const counts: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }[] = [];
  if (entry.kind === 'idea' && entry.data.sparkCount != null) counts.push({ icon: 'flash-outline', label: String(entry.data.sparkCount) });
  if (entry.kind === 'problem') {
    if (entry.data.engagement?.voteCount != null) counts.push({ icon: 'arrow-up-circle-outline', label: String(entry.data.engagement.voteCount) });
    if (entry.data.engagement?.suggestionCount != null) counts.push({ icon: 'chatbubble-outline', label: String(entry.data.engagement.suggestionCount) });
  }
  if (entry.kind === 'post') {
    if (entry.data.likesCount != null) counts.push({ icon: 'heart-outline', label: String(entry.data.likesCount) });
    if (entry.data.commentsCount != null) counts.push({ icon: 'chatbubble-outline', label: String(entry.data.commentsCount) });
  }
  if (entry.kind === 'service' && entry.data.startingPrice != null) counts.push({ icon: 'pricetag-outline', label: `₹${entry.data.startingPrice.toLocaleString('en-IN')}` });
  return counts.slice(0, 3);
}

function FeaturedContentCard({ entry, width, onOpen }: { entry: HomeFeedEntry; width: number; onOpen: () => void }) {
  const category = homeEntryCategory(entry);
  const tile = CATEGORY_TILES.find((item) => item.label === category) || CATEGORY_TILES[0];
  const details = featuredEntryDetails(entry);
  const engagement = featuredEngagement(entry);
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={`Open ${details.title || category}`}
    onPress={onOpen}
    style={[styles.featuredCard, { width, borderTopColor: tile.accent }]}
  >
    <View style={styles.featuredCardTop}>
      <View style={[styles.featuredCategory, { backgroundColor: tile.tint }]}>
        <Ionicons name={tile.icon} size={13} color={tile.accent}/>
        <Text style={[styles.featuredCategoryText, { color: tile.accent }]}>{category}</Text>
      </View>
    </View>
    <Text numberOfLines={2} style={styles.featuredCardTitle}>{details.title || 'Untitled'}</Text>
    {details.description ? <Text numberOfLines={3} style={styles.featuredCardDescription}>{details.description}</Text> : null}
    <View style={styles.featuredAuthor}>
      <View style={[styles.featuredAvatar, { backgroundColor: tile.tint }]}><Text style={[styles.featuredAvatarText, { color: tile.accent }]}>{details.author.charAt(0).toUpperCase()}</Text></View>
      <View style={styles.featuredAuthorCopy}>
        <Text numberOfLines={1} style={styles.featuredAuthorName}>{details.author}</Text>
        {details.profile ? <Text numberOfLines={1} style={styles.featuredAuthorMeta}>{details.profile}</Text> : null}
      </View>
    </View>
    {engagement.length ? <View style={styles.featuredEngagement}>
      {engagement.map((item, index) => <View key={`${item.icon}:${index}`} style={styles.featuredMetric}><Ionicons name={item.icon} size={14} color={Colors.textMuted}/><Text style={styles.featuredMetricText}>{item.label}</Text></View>)}
    </View> : null}
  </Pressable>;
}

function CreateOption({ label, icon, onPress }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.createOption}><Ionicons name={icon} size={18} color={Colors.textMuted}/><Text style={styles.createOptionText}>{label}</Text><Ionicons name="chevron-forward" size={16} color={Colors.textMuted}/></TouchableOpacity>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  feedContent: { paddingBottom: 20, flexGrow: 1 },
  discoveryHeader: { width: '100%', alignSelf: 'center', backgroundColor: Colors.background, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  discoveryTopRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, paddingTop: 4 },
  discoveryTitle: { color: Colors.textPrimary, fontSize: 20, lineHeight: 26, fontWeight: Typography.semiBold },
  discoveryTitleAccent: { color: Colors.primary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerAction: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center' },
  categoryTile: { height: 78, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', gap: 5 },
  categoryIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  categoryName: { color: Colors.textPrimary, fontSize: 11, lineHeight: 14, fontWeight: Typography.semiBold, textAlign: 'center' },
  featuredSection: { marginTop: 22, marginHorizontal: -16, paddingTop: 4 },
  sectionHeading: { minHeight: 48, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 16 },
  sectionTitle: { color: Colors.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: Typography.semiBold },
  sectionSubtitle: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  featuredFiltersScroll: { marginTop: 8 },
  featuredFilters: { gap: 7, paddingHorizontal: 16, paddingBottom: 10 },
  featuredFilter: { minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 17, backgroundColor: Colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  featuredFilterSelected: { backgroundColor: Colors.primarySubtle, borderColor: Colors.primaryBorder },
  featuredFilterText: { color: Colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: Typography.medium },
  featuredFilterTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  featuredCarouselScroll: {},
  featuredCarousel: { gap: 10, paddingHorizontal: 16, paddingBottom: 4 },
  featuredCard: { height: 228, borderTopWidth: 3, borderRadius: 16, backgroundColor: Colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.cardBorder, padding: 12 },
  featuredCardTop: { minHeight: 26, flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  featuredCategory: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, borderRadius: 12 },
  featuredCategoryText: { fontSize: 11, lineHeight: 14, fontWeight: Typography.semiBold },
  featuredCardTitle: { color: Colors.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: Typography.semiBold },
  featuredCardDescription: { minHeight: 36, color: Colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  featuredAuthor: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto' },
  featuredAvatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  featuredAvatarText: { fontSize: 13, fontWeight: Typography.semiBold },
  featuredAuthorCopy: { flex: 1, minWidth: 0 },
  featuredAuthorName: { color: Colors.textSecondary, fontSize: 12, lineHeight: 16, fontWeight: Typography.medium },
  featuredAuthorMeta: { color: Colors.textSubtle, fontSize: 10, lineHeight: 14 },
  featuredEngagement: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.divider, paddingTop: 8 },
  featuredMetric: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  featuredMetricText: { color: Colors.textMuted, fontSize: 11, lineHeight: 14 },
  featuredEmpty: { height: 96, marginHorizontal: 16, borderRadius: 14, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center', gap: 6 },
  featuredEmptyText: { color: Colors.textMuted, fontSize: 12 },
  exploreMore: { minHeight: 72, marginTop: 20, marginBottom: 4, borderRadius: 14, backgroundColor: Colors.surfaceSubtle, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  exploreMorePressed: { opacity: 0.8 },
  exploreIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  emptyState: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  emptyTitle: { color: Colors.textSecondary, fontSize: 15, lineHeight: 20, fontWeight: Typography.semiBold, textAlign: 'center' },
  emptyAction: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.primarySubtle },
  emptyText: { color: Colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  retryText: { color: Colors.primary, fontSize: 13, fontWeight: Typography.medium },
  footerSpace: { height: 12 },
  partialError: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  partialErrorText: { color: Colors.textMuted, fontSize: 12 },
  modalScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  choiceSheet: { width: '100%', maxWidth: 560, maxHeight: '90%', alignSelf: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, backgroundColor: Colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  collaborationSheet: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 20, backgroundColor: Colors.surface, borderRadius: 16 },
  collaborationInput: { minHeight: 104, maxHeight: 180, marginTop: 12, padding: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, color: Colors.textPrimary, fontSize: 14, lineHeight: 20, textAlignVertical: 'top' },
  sendRequest: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 12, borderRadius: 8, backgroundColor: Colors.primary },
  sendRequestText: { color: Colors.textOnPrimary, fontSize: 14, fontWeight: Typography.semiBold },
  sheetTitle: { color: Colors.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: Typography.semiBold, marginBottom: 8 },
  createOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  createOptionText: { flex: 1, color: Colors.textPrimary, fontSize: 14 },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  cancelText: { color: Colors.textSecondary, fontSize: 14 },
});
