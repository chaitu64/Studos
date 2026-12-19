import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import * as ExpoLinking from 'expo-linking';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '@/components/navigation/Header';
import { Avatar } from '@/components/ui/Avatar';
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
import { v2ProfileDirectoryRepository, type V2RecentDirectoryProfile } from '@/services/v2/profile/v2ProfileDirectoryRepository';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { notifyV2CommentChanged } from '@/hooks/v2/useV2Interactions';
import { appAlert } from '@/utils/appAlert';

type FeedFilter = 'All' | 'Posts' | 'Ideas' | 'Problems' | 'Builds' | 'Help Needed' | 'Services' | 'Polls';
type FeedSource = 'ideas' | 'problems' | 'help' | 'posts' | 'services';
type ShareRecipient = { id: string; name: string; avatar: string; college: string; branch: string };
const SOURCES: FeedSource[] = ['ideas', 'problems', 'help', 'posts', 'services'];
const PAGE_SIZE = 20;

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
  const insets = useSafeAreaInsets();
  const accountId = session?.user.id || null;
  const { width } = useWindowDimensions();
  const { addCommunityPost, deleteCommunityPost, toggleLikePost, toggleSavePost, applyToCollaborate } = useApp();
  const [ideas, setIdeas] = useState<StudentIdea[]>([]);
  const [problems, setProblems] = useState<StudentProblem[]>([]);
  const [helpRequests, setHelpRequests] = useState<StudentHelpRequest[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [services, setServices] = useState<StudentService[]>([]);
  const [v2Items, setV2Items] = useState<V2FeedItem[]>([]);
  const [v2HasMore, setV2HasMore] = useState(true);
  const v2Cursor = useRef<V2FeedCursor | null>(null);
  const filter: FeedFilter = 'All';
  const [newProfiles, setNewProfiles] = useState<V2RecentDirectoryProfile[]>([]);
  const [newProfilesLoading, setNewProfilesLoading] = useState(true);
  const [newProfilesError, setNewProfilesError] = useState('');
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
  const [sharingEntry, setSharingEntry] = useState<HomeFeedEntry | null>(null);
  const [shareRecipients, setShareRecipients] = useState<ShareRecipient[]>([]);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const feedListRef = useRef<FlatList<HomeFeedEntry>>(null);
  const requestVersion = useRef(0);
  const newProfilesRequestVersion = useRef(0);
  const loadingMoreRef = useRef(false);
  const offsets = useRef<Record<FeedSource, number>>({ ideas: 0, problems: 0, help: 0, posts: 0, services: 0 });
  const canLoadMore = useRef<Record<FeedSource, boolean>>({ ideas: true, problems: true, help: true, posts: true, services: true });
  const lastLoaded = useRef(0);
  const loadedFilter = useRef<FeedFilter | null>(null);
  const loadedUser = useRef<string | null>(null);
  const diagnosticsStarted = useRef(false);
  const v2Draft = useRef(new V2ContentDraft());
  const sharingEntryId = sharingEntry?.id;

  useEffect(() => {
    if (!sharingEntryId || !session?.user.id) return;
    let active = true;
    void (async () => {
      const { data, error } = await v2ReadRepository.schema().from('follows')
        .select('following_id,created_at')
        .eq('follower_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      const followingIds = (data || []).map((row) => row.following_id);
      const profiles = await v2ProfileDirectoryRepository.byAuthIds(followingIds);
      const recipients = followingIds.flatMap((id): ShareRecipient[] => {
        const profile = profiles.get(id);
        if (!profile) return [];
        return [{
          id,
          name: [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ') || 'STUDOS student',
          avatar: profile.avatar_url || '',
          college: profile.college || '',
          branch: profile.branch || '',
        }];
      });
      if (active) setShareRecipients(recipients);
    })().catch((cause) => {
      if (active) setShareError(cause instanceof Error ? cause.message : 'Following students could not be loaded.');
    }).finally(() => {
      if (active) setShareLoading(false);
    });
    return () => { active = false; };
  }, [sharingEntryId, session?.user.id]);

  const publishV2 = async (input: V2CreateInput) => {
    const id = await v2Draft.current.submit(input);
    try {
      const refreshed = await loadPage(true);
      const published = await v2FeedRepository.detail(id);
      if (published) setV2Items((items) => [published, ...items.filter((item) => item.content.id !== id)]);
      else appAlert('Published', 'The content was published, but it is not visible in the current feed. Refresh or check its visibility.');
      if (refreshed === false) appAlert('Published', 'The content was published, but the feed could not refresh. Pull to refresh to load it.');
      if (__DEV__) console.info('[V2 create]', { readSource: 'v2', writeSource: 'v2', schema: 'studos_v2', contentId: id, feedRefresh: refreshed === false ? 'failed' : published ? 'loaded' : 'not-visible', legacyWriteAttempts: 0 });
    } catch {
      appAlert('Published', 'The content was published, but the feed could not refresh. Pull to refresh to load it.');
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

  const loadNewProfiles = useCallback(async () => {
    if (!accountId) return;
    const version = ++newProfilesRequestVersion.current;
    try {
      const recent = await v2ProfileDirectoryRepository.recent(8, accountId);
      if (version !== newProfilesRequestVersion.current) return;
      setNewProfiles(recent);
      setNewProfilesError('');
    } catch (cause) {
      if (version === newProfilesRequestVersion.current) {
        setNewProfilesError(cause instanceof Error ? cause.message : 'New profiles could not be loaded.');
      }
    } finally {
      if (version === newProfilesRequestVersion.current) setNewProfilesLoading(false);
    }
  }, [accountId]);

  useFocusEffect(useCallback(() => {
    if (!accountId) return;
    void loadNewProfiles();
    const timer = setInterval(() => { void loadNewProfiles(); }, 30_000);
    return () => {
      clearInterval(timer);
      newProfilesRequestVersion.current += 1;
    };
  }, [accountId, loadNewProfiles]));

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

  const anyMore = v2Home ? v2HasMore : SOURCES.some((source) => sourceMatchesFilter(source, filter) && sourceHasMore[source]);
  const retryLoad = () => { setRefreshing(true); void loadPage(true); void loadNewProfiles(); };
  const refresh = () => { setRefreshing(true); void loadPage(true); void loadNewProfiles(); };
  const retryNewProfiles = () => { setNewProfilesLoading(true); setNewProfilesError(''); void loadNewProfiles(); };
  const loadMore = () => { if (anyMore && !loadingMoreRef.current) void loadPage(false); };
  const requireAuth = (message: string) => {
    if (session?.user.id) return true;
    appAlert('Sign in required', message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign in', onPress: () => router.push('/login' as never) }]);
    return false;
  };
  const addFeedComment = async (entry: HomeFeedEntry, text: string) => {
    if (entry.kind !== 'post') return null;
    if (!requireAuth('Sign in to comment on posts.')) return null;
    const post = entry.data;
    const contentId = await postService.resolveContentId(post.id);
    const comment = await postService.addComment(contentId, text);
    notifyV2CommentChanged(contentId);
    if (!v2Home) setPosts((rows) => rows.map((row) => row.id === post.id ? { ...row, commentsCount: (row.commentsCount || 0) + 1 } : row));
    return comment;
  };
  const shareMessage = (entry: HomeFeedEntry) => {
    const title = entry.kind === 'idea' ? entry.data.title
      : entry.kind === 'post' ? entry.data.title
        : entry.kind === 'problem' || entry.kind === 'help' ? entry.data.title
          : entry.data.title;
    const description = entry.kind === 'idea' ? entry.data.description
      : entry.kind === 'post' ? entry.data.content
        : entry.kind === 'problem' || entry.kind === 'help' ? entry.data.description
          : entry.data.description;
    const route = entry.kind === 'idea' ? `ideahub/${entry.id}`
      : entry.kind === 'post' ? `post/${entry.id}`
        : entry.kind === 'service' ? `service/${entry.id}`
          : `community/${entry.kind}/${entry.id}`;
    return `${title}\n\n${description}\n\n${ExpoLinking.createURL(route)}`;
  };
  const shareWithEveryone = async () => {
    if (!sharingEntry || shareBusy) return;
    setShareBusy(true);
    setShareError('');
    try {
      await Share.share({ message: shareMessage(sharingEntry) });
      setSharingEntry(null);
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'The share sheet could not be opened.');
    } finally {
      setShareBusy(false);
    }
  };
  const shareWithFollowing = async (recipient: ShareRecipient) => {
    if (!sharingEntry || shareBusy) return;
    setShareBusy(true);
    setShareError('');
    const message = shareMessage(sharingEntry);
    try {
      const result = await chatService.startOrRequest(recipient.id, message);
      if (result.kind === 'conversation') {
        await chatService.sendMessage(result.conversationId, message);
        setSharingEntry(null);
        router.push({ pathname: '/chat/[id]', params: { id: result.conversationId } } as never);
      } else if (result.kind === 'request') {
        setSharingEntry(null);
        appAlert('Post shared', 'The post was sent as your message request. They need to accept the request before you can chat.');
      } else {
        setShareError('A message request is already pending. You can share the post once the request is accepted.');
      }
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'The post could not be sent. Please try again.');
    } finally {
      setShareBusy(false);
    }
  };

  const onIdeaAction = async (idea: StudentIdea, action: 'spark' | 'save') => {
    if (v2Ideas) { appAlert('Read-only preview', 'Idea reactions and bookmarks are not enabled during Phase 5D.'); return; }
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
    } catch (cause) { setIdeas((rows) => rows.map((row) => row.id === idea.id ? idea : row)); appAlert('Could not update idea', cause instanceof Error ? cause.message : 'Please try again.'); }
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
      appAlert('Could not update post', cause instanceof Error ? cause.message : 'Please try again.');
    } finally { setBusyAction(null); }
  };

  const deleteFeedPost = (post: CommunityPost) => {
    if (!requireAuth('Sign in to delete your post.')) return;
    if (post.author.id !== accountId) {
      appAlert('Cannot delete post', 'You can only delete your own posts.');
      return;
    }
    if (busyAction) return;
    setBusyAction(`delete:${post.id}`);
    void postService.resolveContentId(post.id).then(async (contentId) => {
      await deleteCommunityPost(contentId);
      setPosts((rows) => rows.filter((row) => row.id !== post.id && row.id !== contentId));
      setV2Items((rows) => rows.filter((row) => row.content.id !== contentId));
    }).catch((cause) => {
      appAlert('Could not delete post', cause instanceof Error ? cause.message : 'Please try again.');
    }).finally(() => setBusyAction(null));
  };

  const onServiceSave = async (service: StudentService) => {
    if (!requireAuth('Sign in to save services.') || busyAction) return;
    const previous = Boolean(service.isSavedByViewer);
    setBusyAction(`save:${service.id}`);
    setServices((rows) => rows.map((row) => row.id === service.id ? { ...row, isSavedByViewer: !previous } : row));
    try { const saved = await studentServicesService.toggleSaved(service.id, service.source || 'legacy'); setServices((rows) => rows.map((row) => row.id === service.id ? { ...row, isSavedByViewer: saved } : row)); }
    catch (cause) { setServices((rows) => rows.map((row) => row.id === service.id ? { ...row, isSavedByViewer: previous } : row)); appAlert('Could not save service', cause instanceof Error ? cause.message : 'Please try again.'); }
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
    } catch (cause) { setProblems((rows) => rows.map((row) => row.id === problem.id ? problem : row)); appAlert('Could not upvote problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); trace.finish(); }
  };

  const onProblemSave = async (problem: StudentProblem) => {
    if (!requireAuth('Sign in to save problems.') || busyAction) return;
    setBusyAction(`save:${problem.id}`);
    setProblems((rows) => rows.map((row) => row.id === problem.id ? { ...row, engagement: { voteCount: row.engagement?.voteCount || 0, hasUpvoted: Boolean(row.engagement?.hasUpvoted), suggestionCount: row.engagement?.suggestionCount || 0, isSaved: !row.engagement?.isSaved } } : row));
    try {
      const active = await problemInteractionService.toggleSaved(problem.id);
      setProblems((rows) => rows.map((row) => row.id === problem.id ? { ...row, engagement: { voteCount: row.engagement?.voteCount || 0, hasUpvoted: Boolean(row.engagement?.hasUpvoted), suggestionCount: row.engagement?.suggestionCount || 0, isSaved: active } } : row));
    } catch (cause) { setProblems((rows) => rows.map((row) => row.id === problem.id ? problem : row)); appAlert('Could not save problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const onHelpSave = async (help: StudentHelpRequest) => {
    if (!requireAuth('Sign in to save help requests.') || busyAction) return;
    setBusyAction(`save:${help.id}`);
    setHelpRequests((rows) => rows.map((row) => row.id === help.id ? { ...row, isSavedByViewer: !row.isSavedByViewer } : row));
    try {
      const active = await studentCommunityService.toggleHelpSaved(help.id);
      setHelpRequests((rows) => rows.map((row) => row.id === help.id ? { ...row, isSavedByViewer: active } : row));
    } catch (cause) { setHelpRequests((rows) => rows.map((row) => row.id === help.id ? help : row)); appAlert('Could not save help request', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const offerHelp = async (help: StudentHelpRequest) => {
    if (!requireAuth('Sign in to offer help.') || busyAction) return;
    if (help.authorId === session?.user.id) { appAlert('Your help request', 'You cannot offer help to yourself.'); return; }
    setBusyAction(`offer:${help.id}`);
    try {
      const result = await chatService.startOrRequest(help.authorId, `Hi, I can help with your request: ${help.title}.`);
      if (result.kind === 'conversation') router.push({ pathname: '/chat/[id]', params: { id: result.conversationId } } as never);
      else if (result.kind === 'pending') appAlert('Request pending', 'A message request is already pending for this student.');
      else appAlert('Offer sent', 'Your message request is pending.');
    }
    catch (cause) { appAlert('Could not offer help', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const contactService = async (service: StudentService) => {
    if (!requireAuth('Sign in to contact this student.') || busyAction) return;
    if (service.provider.id === session?.user.id) return;
    setBusyAction(`contact:${service.id}`);
    try { router.push({ pathname: '/messages', params: { recipient: service.provider.id, intro: `Hi, I’m interested in your service: ${service.title}.` } }); }
    catch (cause) { appAlert('Could not contact provider', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyAction(null); }
  };

  const manageService = (service: StudentService) => {
    if (service.source !== 'v2') { appAlert('Management unavailable', 'Historical V1 services remain readable. Their records are not changed from this app.'); return; }
    appAlert('Manage service', service.title, [
    { text: 'Edit', onPress: () => router.push({ pathname: '/(tabs)/swipe', params: { section: 'services', editServiceId: service.id } } as never) },
    { text: 'Delete', style: 'destructive', onPress: () => appAlert('Delete service?', 'This removes your service from Connect.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await studentServicesService.remove(service.id, service.source || 'legacy'); setServices((rows) => rows.filter((row) => row.id !== service.id)); } catch (cause) { appAlert('Could not delete service', cause instanceof Error ? cause.message : 'Please try again.'); } } },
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
      appAlert(result.success ? 'Request sent' : 'Request not sent', result.message);
      if (result.success) { setCollaborationPost(null); setCollaborationNote(''); }
    } catch (cause) { appAlert('Could not send request', cause instanceof Error ? cause.message : 'Please try again.'); }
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
        skillRelationship: 'required', links: draft.attachments, mediaAssets: draft.mediaAssets,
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
        mediaAssets: draft.mediaAssets,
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
        links: draft.links, mediaAssets: draft.mediaAssets,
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
        visibility: draft.visibility || 'public', mediaAssets: draft.mediaAssets,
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
    onDeletePost={item.kind === 'post' && item.data.author.id === accountId ? () => deleteFeedPost(item.data) : undefined}
    canDeletePost={item.kind === 'post' && item.data.author.id === accountId}
    onAddComment={item.kind === 'post' ? addFeedComment : undefined}
    onShare={() => { setShareRecipients([]); setShareLoading(true); setShareError(''); setSharingEntry(item); }}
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
  const listHeader = <View
    style={[styles.discoveryHeader, { maxWidth: Math.min(width, 452) }]}
  >
    <View style={styles.newPeopleSection}>
      <View style={styles.newPeopleHeading}>
        <View style={styles.newPeopleHeadingCopy}>
          <Text style={styles.sectionTitle}>New on Studos</Text>
          <Text style={styles.sectionSubtitle}>Discover people joining your community</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity accessibilityRole="button" onPress={() => router.push('/search' as never)} style={styles.seeAllButton}>
            <Text style={styles.seeAllText}>See all →</Text>
          </TouchableOpacity>
        </View>
      </View>
      {!accountId ? <Text style={styles.newPeopleStatus}>Sign in to discover students.</Text>
        : newProfilesLoading && !newProfiles.length ? <Text style={styles.newPeopleStatus}>Finding new students…</Text>
          : newProfiles.length ? <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.newProfileRail} style={styles.newProfileScroll}>
              {newProfiles.map((profile) => {
                const name = [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ') || 'STUDOS student';
                return <Pressable
                  key={profile.auth_user_id}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${name}'s profile`}
                  onPress={() => router.push(studentProfileRoute({ type: 'real', id: profile.auth_user_id }) as never)}
                  style={styles.newProfileCard}
                >
                  <View style={styles.newProfileAvatarSlot}>
                    <Avatar uri={profile.avatar_url || undefined} name={name} size={50}/>
                  </View>
                  <View style={styles.newProfileNameSlot}>
                    <Text numberOfLines={2} style={styles.newProfileName}>{name}</Text>
                  </View>
                </Pressable>;
              })}
            </ScrollView>
            {newProfilesError ? <TouchableOpacity accessibilityRole="button" onPress={retryNewProfiles}><Text style={styles.newPeopleError}>Could not refresh new profiles · Tap to retry</Text></TouchableOpacity> : null}
          </> : newProfilesError ? <TouchableOpacity accessibilityRole="button" onPress={retryNewProfiles} style={styles.newPeopleStatusButton}><Text style={styles.newPeopleError}>Could not load new profiles · Tap to retry</Text></TouchableOpacity>
            : <Text style={styles.newPeopleStatus}>No new profiles to show yet.</Text>}
    </View>
  </View>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Header hideGreeting searchPosition="right" brandAlignment="center" />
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
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Create content"
      onPress={() => session ? setComposerChoiceOpen(true) : router.push('/login' as never)}
      style={[styles.createFab, { bottom: Math.max(insets.bottom, 12) + 76 }]}
    >
      <Ionicons name="add" size={25} color={Colors.primary}/>
    </TouchableOpacity>

    <Modal visible={composerChoiceOpen} transparent animationType="slide" onRequestClose={() => setComposerChoiceOpen(false)}>
      <View style={styles.modalScrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss create menu" style={StyleSheet.absoluteFill} onPress={() => setComposerChoiceOpen(false)} />
        <View style={styles.choiceSheet}>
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
        </View>
      </View>
    </Modal>
    {composerChoice ? <PostComposerModal key={composerChoice} visible initialType={composerChoice} allowedTypes={[composerChoice]} v2RolesUnavailable={v2Home} onClose={() => setComposerChoice(null)} onSubmit={submitPost} /> : null}
    {communityForm ? <CommunityRecordComposer key={communityForm} visible kind={communityForm} onClose={() => setCommunityForm(null)} onSubmit={submitCommunityRecord} /> : null}
    <Modal visible={Boolean(collaborationPost)} transparent animationType="fade" onRequestClose={() => setCollaborationPost(null)}>
      <View style={styles.modalScrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss collaboration request dialog" style={StyleSheet.absoluteFill} onPress={() => setCollaborationPost(null)} />
        <View style={styles.collaborationSheet}>
          <Text style={styles.sheetTitle}>Request to collaborate</Text>
          <Text style={styles.emptyText}>{collaborationPost?.title}</Text>
          <TextInput accessibilityLabel="Collaboration request message" value={collaborationNote} onChangeText={setCollaborationNote} placeholder="Introduce yourself and what you can contribute" placeholderTextColor={Colors.textMuted} multiline maxLength={600} style={styles.collaborationInput}/>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: collaborationBusy || !collaborationNote.trim() }} disabled={collaborationBusy || !collaborationNote.trim()} onPress={() => void submitCollaborationRequest()} style={styles.sendRequest}><Text style={styles.sendRequestText}>{collaborationBusy ? 'Sending…' : 'Send request'}</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={() => setCollaborationPost(null)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
    <Modal visible={Boolean(sharingEntry)} transparent animationType="slide" onRequestClose={() => setSharingEntry(null)}>
      <View style={styles.modalScrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss share sheet" style={StyleSheet.absoluteFill} onPress={() => setSharingEntry(null)} />
        <View style={styles.shareSheet}>
          <Text style={styles.sheetTitle}>Share post</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: shareBusy }} disabled={shareBusy} onPress={() => void shareWithEveryone()} style={styles.shareEveryone}>
            <View style={styles.shareEveryoneIcon}><Ionicons name="share-social-outline" size={18} color={Colors.primary}/></View>
            <View style={styles.shareRecipientCopy}><Text style={styles.shareRecipientName}>Share with everyone</Text><Text style={styles.shareRecipientMeta}>Open your device’s share options</Text></View>
            <Ionicons name="chevron-forward" size={18} color={Colors.textMuted}/>
          </TouchableOpacity>
          <Text style={styles.shareSectionTitle}>People you follow</Text>
          {!session ? <Text style={styles.shareStatus}>Sign in to share directly with students you follow.</Text>
            : shareLoading ? <Text style={styles.shareStatus}>Loading people you follow…</Text>
              : shareError ? <Text accessibilityRole="alert" style={styles.shareError}>{shareError}</Text>
                : shareRecipients.length ? <ScrollView style={styles.shareRecipientList} keyboardShouldPersistTaps="handled">
                  {shareRecipients.map((recipient) => <TouchableOpacity key={recipient.id} accessibilityRole="button" accessibilityState={{ disabled: shareBusy }} disabled={shareBusy} onPress={() => void shareWithFollowing(recipient)} style={styles.shareRecipient}>
                    <Avatar uri={recipient.avatar} name={recipient.name} size={38}/>
                    <View style={styles.shareRecipientCopy}>
                      <Text numberOfLines={1} style={styles.shareRecipientName}>{recipient.name}</Text>
                      <Text numberOfLines={1} style={styles.shareRecipientMeta}>{[recipient.college, recipient.branch].filter(Boolean).join(' · ') || 'STUDOS student'}</Text>
                    </View>
                    <Ionicons name="paper-plane-outline" size={17} color={Colors.textMuted}/>
                  </TouchableOpacity>)}
                </ScrollView>
                : <Text style={styles.shareStatus}>You’re not following any students yet.</Text>}
          <TouchableOpacity accessibilityRole="button" onPress={() => setSharingEntry(null)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
    <Modal visible={Boolean(sharingEntry)} transparent animationType="slide" onRequestClose={() => setSharingEntry(null)}>
      <Pressable style={styles.modalScrim} onPress={() => setSharingEntry(null)}><Pressable style={styles.shareSheet} onPress={(event) => event.stopPropagation()}>
        <Text style={styles.sheetTitle}>Share post</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: shareBusy }} disabled={shareBusy} onPress={() => void shareWithEveryone()} style={styles.shareEveryone}>
          <View style={styles.shareEveryoneIcon}><Ionicons name="share-social-outline" size={18} color={Colors.primary}/></View>
          <View style={styles.shareRecipientCopy}><Text style={styles.shareRecipientName}>Share with everyone</Text><Text style={styles.shareRecipientMeta}>Open your device’s share options</Text></View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted}/>
        </TouchableOpacity>
        <Text style={styles.shareSectionTitle}>People you follow</Text>
        {!session ? <Text style={styles.shareStatus}>Sign in to share directly with students you follow.</Text>
          : shareLoading ? <Text style={styles.shareStatus}>Loading people you follow…</Text>
            : shareError ? <Text accessibilityRole="alert" style={styles.shareError}>{shareError}</Text>
              : shareRecipients.length ? <ScrollView style={styles.shareRecipientList} keyboardShouldPersistTaps="handled">
                {shareRecipients.map((recipient) => <TouchableOpacity key={recipient.id} accessibilityRole="button" accessibilityState={{ disabled: shareBusy }} disabled={shareBusy} onPress={() => void shareWithFollowing(recipient)} style={styles.shareRecipient}>
                  <Avatar uri={recipient.avatar} name={recipient.name} size={38}/>
                  <View style={styles.shareRecipientCopy}>
                    <Text numberOfLines={1} style={styles.shareRecipientName}>{recipient.name}</Text>
                    <Text numberOfLines={1} style={styles.shareRecipientMeta}>{[recipient.college, recipient.branch].filter(Boolean).join(' · ') || 'STUDOS student'}</Text>
                  </View>
                  <Ionicons name="paper-plane-outline" size={17} color={Colors.textMuted}/>
                </TouchableOpacity>)}
              </ScrollView>
              : <Text style={styles.shareStatus}>You’re not following any students yet.</Text>}
        <TouchableOpacity accessibilityRole="button" onPress={() => setSharingEntry(null)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
      </Pressable></Pressable>
    </Modal>
  </SafeAreaView>;
}

function sourceMatchesFilter(source: FeedSource, filter: FeedFilter) {
  return filter === 'All' || (filter === 'Ideas' && source === 'ideas') || (filter === 'Posts' && source === 'posts') || (filter === 'Problems' && source === 'problems') || (filter === 'Help Needed' && source === 'help') || (filter === 'Services' && source === 'services') || (filter === 'Builds' && source === 'posts') || (filter === 'Polls' && source === 'posts');
}

function CreateOption({ label, icon, onPress }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.createOption}><Ionicons name={icon} size={18} color={Colors.textMuted}/><Text style={styles.createOptionText}>{label}</Text><Ionicons name="chevron-forward" size={16} color={Colors.textMuted}/></TouchableOpacity>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  feedContent: { paddingBottom: 112, flexGrow: 1 },
  discoveryHeader: { width: '100%', alignSelf: 'center', backgroundColor: Colors.background, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seeAllButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  seeAllText: { color: Colors.textSecondary, fontSize: 13, lineHeight: 18, fontWeight: Typography.medium },
  createFab: { position: 'absolute', right: 18, bottom: 18, width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: Colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, elevation: 5, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  newPeopleSection: { marginHorizontal: -16 },
  newPeopleHeading: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  newPeopleHeadingCopy: { flex: 1, minWidth: 0 },
  sectionTitle: { color: Colors.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: Typography.semiBold },
  sectionSubtitle: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 1 },
  newProfileScroll: { marginTop: 2 },
  newProfileRail: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  newProfileCard: { width: 100, height: 104, alignItems: 'center', justifyContent: 'flex-start', gap: 4, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, borderRadius: 12, backgroundColor: Colors.surface },
  newProfileAvatarSlot: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  newProfileNameSlot: { width: '100%', height: 34, alignItems: 'center' },
  newProfileName: { color: Colors.textSecondary, fontSize: 12, lineHeight: 16, fontWeight: Typography.medium, textAlign: 'center' },
  newPeopleStatus: { color: Colors.textMuted, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingVertical: 16 },
  newPeopleStatusButton: { alignSelf: 'flex-start' },
  newPeopleError: { color: Colors.error, fontSize: 12, lineHeight: 17, paddingHorizontal: 16, paddingBottom: 8 },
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
  shareSheet: { width: '100%', maxWidth: 560, maxHeight: '82%', alignSelf: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, backgroundColor: Colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  shareEveryone: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  shareEveryoneIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.primarySubtle },
  shareSectionTitle: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold, marginTop: 18, marginBottom: 6 },
  shareRecipientList: { maxHeight: 300 },
  shareRecipient: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  shareRecipientCopy: { flex: 1, minWidth: 0 },
  shareRecipientName: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.medium },
  shareRecipientMeta: { color: Colors.textMuted, fontSize: 11, marginTop: 2 },
  shareStatus: { color: Colors.textMuted, fontSize: 13, lineHeight: 18, paddingVertical: 12 },
  shareError: { color: Colors.error, fontSize: 13, lineHeight: 18, paddingVertical: 12 },
  collaborationInput: { minHeight: 104, maxHeight: 180, marginTop: 12, padding: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, color: Colors.textPrimary, fontSize: 14, lineHeight: 20, textAlignVertical: 'top' },
  sendRequest: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 12, borderRadius: 8, backgroundColor: Colors.primary },
  sendRequestText: { color: Colors.textOnPrimary, fontSize: 14, fontWeight: Typography.semiBold },
  sheetTitle: { color: Colors.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: Typography.semiBold, marginBottom: 8 },
  createOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  createOptionText: { flex: 1, color: Colors.textPrimary, fontSize: 14 },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  cancelText: { color: Colors.textSecondary, fontSize: 14 },
});
