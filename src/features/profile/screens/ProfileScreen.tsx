import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import type { CommunityPost, StudentDirectoryProfile, StudyResource } from '@/types/index';
import { postService } from '@/services/postService';
import { Header } from '@/components/navigation/Header';
import SearchableMultiSelect from '@/components/academic/SearchableMultiSelect';
import { interestSuggestions, normalizeSelections, skillSuggestions, validProfileUrl } from '@/data/profileOptions';
import { studentDirectoryService, type StudentActivityItem } from '@/services/studentDirectoryService';
import { fetchPublicRepositories, githubUsernameFromUrl, listFeaturedRepositories, setRepositoryFeatured, type GitHubRepository } from '@/services/shared/profiles/githubRepositoryService';
import { listSavedResources, listAllStudyResources, removeStudyResource, saveResource } from '@/services/resourceApi';
import { studentIdeaBookmarksService } from '@/services/studentIdeaBookmarksService';
import { getIdeas, toggleIdeaSave, toggleIdeaSpark, type StudentIdea } from '@/services/ideasService';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { v2IdeaHubRepository } from '@/services/v2/discovery/v2IdeaHubRepository';
import { studentServicesService } from '@/services/studentServicesService';
import { studentCommunityService } from '@/services/studentCommunityService';
import { problemInteractionService } from '@/services/problemInteractionService';
import { chatService } from '@/services/shared/messaging/chatService';
import { formatInstitutionName } from '@/utils/institutionDisplay';
import { resourceReaderRoute } from '@/navigation/resourceReader';
import { subscribeSavedContentChanges } from '@/services/shared/events/savedContentEvents';
import { subscribeStudyResourceChanges } from '@/services/shared/events/studyResourceEvents';
import { HomeFeedItem, type HomeFeedEntry } from '@/features/home/components/HomeFeedItem';
import { ResourceCard } from '@/features/study/components/ResourceCard';
import type { StudentService } from '@/services/homeDiscoveryData';
import { formatSavedContentLoadError } from '@/utils/savedContentErrors';
import { confirmDestructiveAction, showActionError } from '@/utils/confirmDestructiveAction';
import { v2InteractionRepository } from '@/services/v2/interactions/v2InteractionRepository';
import { subscribeV2InteractionInvalidations } from '@/hooks/v2/useV2Interactions';
import type { V2ProfileContentType } from '@/services/v2/profile/v2ProfileRepository';
import { ProfileStatsTab } from '@/features/profile/components/stats/ProfileStatsTab';

type ProfileSection = 'stats' | 'work' | 'contributions' | 'saved';
type SavedEntry = { id: string; kind: string; title: string; description: string; savedAt?: string; data?: any; open: () => void; remove: () => Promise<unknown> };
const flatWorkStyles = StyleSheet.create({
  row: {
    paddingHorizontal: 0,
    paddingVertical: 12,
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: 'transparent',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  icon: {
    borderRadius: 0,
    backgroundColor: 'transparent',
  },
});
const validHttps = (value?: string) => Boolean(value && /^https:\/\//i.test(value));
function portfolioSectionKey(filter: string) {
  return filter === 'PDFs' || filter === 'My PDFs' ? 'Resources' : filter === 'Help' || filter === 'Help Requests' ? 'Help Needed' : filter === 'Stories' ? 'Posts' : filter === 'Projects' ? 'Builds' : filter === 'Team Openings' ? 'Teams' : filter;
}
function portfolioFiltersFor(section: string) {
  if (section === 'All') return ['Ideas', 'Achievements', 'Posts', 'Problems', 'Help Needed', 'Polls', 'Services', 'Resources', 'Teams', 'Collaborations', 'Contributions'];
  return [portfolioSectionKey(section)];
}

export default function ProfileScreen() {
  const { user, updateProfile, dataErrors, refreshAll } = useApp();
  const { session } = useAuth();
  const [section, setSection] = useState<ProfileSection>('stats');
  const [editing, setEditing] = useState(false);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [workLoading, setWorkLoading] = useState(false);
  const [workError, setWorkError] = useState('');
  const [activityError, setActivityError] = useState('');
  const [portfolioData, setPortfolioData] = useState<Awaited<ReturnType<typeof studentDirectoryService.portfolio>> | null>(null);
  const [v2PageLoading, setV2PageLoading] = useState<string | null>(null);
  const v2PageRequests = useRef(new Set<string>());
  const portfolioAccountRef = useRef<string | undefined>(undefined);
  const [activeFilter, setActiveFilter] = useState('All');
  const [savedEntries, setSavedEntries] = useState<SavedEntry[]>([]);
  const [savedErrors, setSavedErrors] = useState<string[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [ownedPdfs, setOwnedPdfs] = useState<StudyResource[]>([]);
  const [ownedPdfsLoading, setOwnedPdfsLoading] = useState(false);
  const [ownedPdfsError, setOwnedPdfsError] = useState('');
  const [repositories, setRepositories] = useState<GitHubRepository[]>([]);
  const [repoPage, setRepoPage] = useState(1);
  const [repoHasMore, setRepoHasMore] = useState(false);
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoError, setRepoError] = useState('');
  const [repoExpanded, setRepoExpanded] = useState(false);
  const [featuredRepoIds, setFeaturedRepoIds] = useState<number[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [name, setName] = useState(user.name);
  const [middleName, setMiddleName] = useState(user.middleName || '');
  const [bio, setBio] = useState(user.shortBio);
  const [college, setCollege] = useState(user.college);
  const [degree, setDegree] = useState(user.degree);
  const [branch, setBranch] = useState(user.branch || '');
  const [year, setYear] = useState(user.studyYear || '');
  const [gradYear, setGradYear] = useState(user.gradYear || '');
  const [phone, setPhone] = useState(user.phoneNumber || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatar || '');
  const [skills, setSkills] = useState(user.skills.join(', '));
  const [interests, setInterests] = useState(user.interests.join(', '));
  const [github, setGithub] = useState(user.githubUrl || '');
  const [linkedin, setLinkedin] = useState(user.linkedinUrl || '');
  const [portfolio, setPortfolio] = useState(user.portfolioUrl || '');
  const authenticatedId = session?.user.id;
  useEffect(() => { portfolioAccountRef.current = authenticatedId; setPortfolioData(null); v2PageRequests.current.clear(); }, [authenticatedId]);
  const portfolioRequestId = useRef(0);

  const loadPortfolio = useCallback(async (onlySection?: string) => {
    if (!authenticatedId) return;
    const requestId = ++portfolioRequestId.current;
    setWorkLoading(true); setWorkError(''); if (!onlySection) setActivityError('');
    const [feedResult, profileResult] = await Promise.allSettled([
      onlySection ? Promise.resolve(null) : postService.feed(1, 100, undefined, authenticatedId),
      studentDirectoryService.portfolio({ type: 'real', id: authenticatedId }, onlySection ? [portfolioSectionKey(onlySection)] : undefined),
    ]);
    if (portfolioAccountRef.current !== authenticatedId || portfolioRequestId.current !== requestId) return;
    if (!onlySection && feedResult.status === 'fulfilled' && feedResult.value) setPosts(feedResult.value.posts.filter((post) => post.author.id === authenticatedId));
    else if (!onlySection && feedResult.status === 'rejected') setWorkError(feedResult.reason instanceof Error ? feedResult.reason.message : 'Your projects could not be loaded.');
    if (profileResult.status === 'fulfilled') setPortfolioData((current) => {
      if (!onlySection || !current) return profileResult.value;
      const key = portfolioSectionKey(onlySection);
      const sectionErrors = { ...current.sectionErrors }; delete sectionErrors[key]; Object.assign(sectionErrors, profileResult.value.sectionErrors);
      return { ...current, profile: profileResult.value.profile, activity: { ...current.activity, ...profileResult.value.activity }, sectionErrors,
        v2Pages: { ...current.v2Pages, ...profileResult.value.v2Pages }, v2CollaborationPages: { ...current.v2CollaborationPages, ...profileResult.value.v2CollaborationPages }, v2SolutionPage: profileResult.value.v2SolutionPage };
    });
    else if (profileResult.status === 'rejected') setActivityError(profileResult.reason instanceof Error ? profileResult.reason.message : 'Your contributions could not be loaded.');
    setWorkLoading(false); setRefreshing(false);
  }, [authenticatedId]);

  const loadMoreV2Content = useCallback(async (contentType: V2ProfileContentType) => {
    if (!authenticatedId || !isV2Enabled('V2_PROFILE')) return;
    const pageState = portfolioData?.v2Pages[contentType];
    if (!pageState?.hasMore || !pageState.cursor) return;
    const requestKey = `${authenticatedId}:${contentType}`;
    if (v2PageRequests.current.has(requestKey)) return;
    v2PageRequests.current.add(requestKey); setV2PageLoading(contentType);
    try {
      const page = await studentDirectoryService.v2ProfileContentPage(authenticatedId, contentType, pageState.cursor);
      if (portfolioAccountRef.current !== authenticatedId) return;
      const sectionKey = contentType === 'project' ? 'Builds' : contentType === 'idea' ? 'Ideas' : contentType === 'achievement' ? 'Achievements' : 'Resources';
      setPortfolioData((current) => {
        if (!current || current.profile.authUserId !== authenticatedId) return current;
        const existing = current.activity[sectionKey] || []; const seen = new Set(existing.map((item) => item.id));
        const sectionErrors = { ...current.sectionErrors }; delete sectionErrors[sectionKey];
        return { ...current, activity: { ...current.activity, [sectionKey]: [...existing, ...page.rows.filter((item) => !seen.has(item.id))] }, sectionErrors,
          v2Pages: { ...current.v2Pages, [contentType]: { cursor: page.nextCursor, hasMore: page.hasMore } } };
      });
    } catch (cause) {
      if (portfolioAccountRef.current === authenticatedId) setPortfolioData((current) => current ? { ...current, sectionErrors: { ...current.sectionErrors, [contentType === 'project' ? 'Builds' : contentType === 'idea' ? 'Ideas' : contentType === 'achievement' ? 'Achievements' : 'Resources']: cause instanceof Error ? cause.message : 'More V2 portfolio items could not be loaded.' } } : current);
    } finally { v2PageRequests.current.delete(requestKey); setV2PageLoading(null); }
  }, [authenticatedId, portfolioData]);

  const loadMoreV2Contributions = useCallback(async (sectionKey: 'idea' | 'project' | 'solution') => {
    if (!authenticatedId || !isV2Enabled('V2_PROFILE')) return;
    const solutionState = portfolioData?.v2SolutionPage;
    const collaborationState = sectionKey === 'solution' ? undefined : portfolioData?.v2CollaborationPages[sectionKey];
    if (sectionKey === 'solution' ? !solutionState?.hasMore || !solutionState.cursor : !collaborationState?.hasMore || !collaborationState.cursor) return;
    const requestKey = `${authenticatedId}:relationship:${sectionKey}`;
    if (v2PageRequests.current.has(requestKey)) return;
    v2PageRequests.current.add(requestKey); setV2PageLoading(requestKey);
    try {
      if (portfolioAccountRef.current !== authenticatedId) return;
      if (sectionKey === 'solution' && solutionState?.cursor) {
        const page = await studentDirectoryService.v2ProfileSolutionPage(authenticatedId, solutionState.cursor);
        if (portfolioAccountRef.current !== authenticatedId) return;
        setPortfolioData((current) => {
          if (!current || current.profile.authUserId !== authenticatedId) return current;
          const existing = current.activity.Contributions || []; const seen = new Set(existing.map((item) => item.id));
          return { ...current, activity: { ...current.activity, Contributions: [...existing, ...page.rows.filter((item) => !seen.has(item.id))] }, v2SolutionPage: { cursor: page.nextCursor, hasMore: page.hasMore } };
        });
      } else if (sectionKey !== 'solution' && collaborationState?.cursor) {
        const page = await studentDirectoryService.v2CollaborationPage(authenticatedId, sectionKey, collaborationState.cursor);
        if (portfolioAccountRef.current !== authenticatedId) return;
        setPortfolioData((current) => {
          if (!current || current.profile.authUserId !== authenticatedId) return current;
          const existing = current.activity.Collaborations || []; const seen = new Set(existing.map((item) => item.id));
          return { ...current, activity: { ...current.activity, Collaborations: [...existing, ...page.rows.filter((item) => !seen.has(item.id))] },
            v2CollaborationPages: { ...current.v2CollaborationPages, [sectionKey]: { cursor: page.nextCursor, hasMore: page.hasMore } } };
        });
      }
    } catch (cause) {
      if (portfolioAccountRef.current === authenticatedId) setActivityError(cause instanceof Error ? cause.message : 'More V2 contributions could not be loaded.');
    } finally { v2PageRequests.current.delete(requestKey); setV2PageLoading(null); }
  }, [authenticatedId, portfolioData]);
  const loadOwnedPdfs = useCallback(async () => {
    if (!authenticatedId) {
      setOwnedPdfs([]);
      setOwnedPdfsLoading(false);
      setRefreshing(false);
      return;
    }
    setOwnedPdfsLoading(true);
    setOwnedPdfsError('');
    try {
      setOwnedPdfs(await listAllStudyResources({ ownerId: authenticatedId }));
    } catch (cause) {
      setOwnedPdfsError(cause instanceof Error ? cause.message : 'Your PDFs could not be loaded.');
    } finally {
      setOwnedPdfsLoading(false);
      setRefreshing(false);
    }
  }, [authenticatedId]);
  useEffect(() => { const timer = setTimeout(() => { void loadPortfolio(); }, 0); return () => clearTimeout(timer); }, [loadPortfolio]);
  useEffect(() => subscribeStudyResourceChanges(() => {
    if (section === 'contributions') void loadPortfolio();
    if (section === 'contributions' && activeFilter === 'My PDFs') void loadOwnedPdfs();
  }), [section, activeFilter, loadPortfolio, loadOwnedPdfs]);
  useEffect(() => {
    if (section !== 'contributions' || activeFilter !== 'My PDFs') return;
    const timer = setTimeout(() => { void loadOwnedPdfs(); }, 0);
    return () => clearTimeout(timer);
  }, [section, activeFilter, loadOwnedPdfs]);

  const loadRepositories = useCallback(async (username: string | null, page = 1, append = false) => {
    if (!username) { setRepositories([]); setRepoError(user.githubUrl ? 'Add a valid GitHub profile URL to show public repositories.' : ''); return; }
    setRepoLoading(true); setRepoError('');
    try {
      const result = await fetchPublicRepositories(username, page);
      setRepositories((current) => append ? [...current, ...result.repositories] : result.repositories);
      setRepoPage(page); setRepoHasMore(result.hasMore);
    } catch (cause) { setRepoError(cause instanceof Error ? cause.message : 'GitHub repositories could not be loaded.'); }
    finally { setRepoLoading(false); }
  }, [user.githubUrl]);
  useEffect(() => { if (section !== 'work') return; const timer = setTimeout(() => { void loadRepositories(githubUsernameFromUrl(user.githubUrl)); }, 0); return () => clearTimeout(timer); }, [section, loadRepositories, user.githubUrl]);

  useEffect(() => { if (authenticatedId) void listFeaturedRepositories().then(setFeaturedRepoIds).catch((error) => { if (__DEV__) console.warn('[Profile repositories] Featured preferences unavailable.', { code: error?.code || 'unknown', message: error?.message }); }); }, [authenticatedId]);

  const loadSaved = useCallback(async () => {
    if (!authenticatedId) return;
    setSavedLoading(true); setSavedErrors([]);
    const results = await Promise.allSettled([Promise.resolve([]), listSavedResources(), isV2Enabled('V2_IDEA_HUB') ? v2IdeaHubRepository.savedRows() : studentIdeaBookmarksService.savedRows(), studentServicesService.savedRows(), Promise.resolve([]), studentCommunityService.savedHelpRows(), v2InteractionRepository.savedContent()]);
    const failures: string[] = [];
    const value = <T,>(index: number, source: string, migrationHint: string, fallback: T): T => {
      const result = results[index];
      if (!result) {
        failures.push(`${source} could not be loaded because its result was unavailable.`);
        return fallback;
      }
      if (result.status === 'fulfilled') return result.value as T;
      failures.push(formatSavedContentLoadError(source, result.reason, migrationHint));
      return fallback;
    };
    const savedPosts = value<any[]>(0, 'Posts', 'migrations 002_studos_application.sql and 008_post_engagement.sql', []);
    const resources = value<StudyResource[]>(1, 'PDF resources', 'migration 025_saved_resource_and_service_bookmarks.sql', []);
    const ideaRows = value<{ idea_id: string; created_at: string }[]>(2, 'Ideas', 'the expected idea_saves database schema', []);
    const serviceRows = value<{ service_id: string; created_at: string }[]>(3, 'Services', 'migration 025_saved_resource_and_service_bookmarks.sql', []);
    const problemRows = value<{ problem_id: string; created_at: string }[]>(4, 'Problems', 'migration 027_problem_interactions.sql', []);
    const helpRows = value<{ help_request_id: string; created_at: string }[]>(5, 'Help requests', 'migration 027_problem_interactions.sql', []);
    const v2SavedRows = value<Awaited<ReturnType<typeof v2InteractionRepository.savedContent>>>(6, 'V2 saved content', 'the reviewed V2 bookmarks read policy', []);
    const [ideaResult, serviceResult] = await Promise.allSettled([
      ideaRows.length ? getIdeas({ ideaIds: ideaRows.map((row) => row.idea_id), limit: 100 }) : Promise.resolve({ items: [] as StudentIdea[] }),
      serviceRows.length ? studentServicesService.list({ ids: serviceRows.map((row) => row.service_id), includeInactive: true }) : Promise.resolve([]),
    ]);
    const [problemResult, helpResult] = await Promise.allSettled([
      problemRows.length ? studentCommunityService.problemsByIds(problemRows.map((row) => row.problem_id)) : Promise.resolve([]),
      helpRows.length ? studentCommunityService.helpRequestsByIds(helpRows.map((row) => row.help_request_id)) : Promise.resolve([]),
    ]);
    if (ideaResult.status === 'rejected') failures.push(formatSavedContentLoadError('Idea details', ideaResult.reason, 'the ideas schema and API permissions'));
    if (serviceResult.status === 'rejected') failures.push(formatSavedContentLoadError('Service details', serviceResult.reason, 'the services schema and API permissions'));
    if (problemResult.status === 'rejected') failures.push(formatSavedContentLoadError('Problem details', problemResult.reason, 'the problems schema and API permissions'));
    if (helpResult.status === 'rejected') failures.push(formatSavedContentLoadError('Help request details', helpResult.reason, 'the help_requests schema and API permissions'));
    const ideas = ideaResult.status === 'fulfilled' ? ideaResult.value.items : [];
    const services = serviceResult.status === 'fulfilled' ? serviceResult.value : [];
    const problems = problemResult.status === 'fulfilled' ? problemResult.value : [];
    const helpRequests = helpResult.status === 'fulfilled' ? helpResult.value : [];
    const times = new Map<string, string>([...ideaRows.map((r) => [`idea:${r.idea_id}`, r.created_at] as [string, string]), ...serviceRows.map((r) => [`service:${r.service_id}`, r.created_at] as [string, string]), ...problemRows.map((r) => [`problem:${r.problem_id}`, r.created_at] as [string, string]), ...helpRows.map((r) => [`help:${r.help_request_id}`, r.created_at] as [string, string])]);
    const entries: SavedEntry[] = [
      ...ideas.filter((idea) => idea.source !== 'v2' || !v2SavedRows.some((row) => row.id === idea.id)).map((idea) => ({ id: `idea:${idea.id}`, kind: 'Idea', title: idea.title, description: idea.description || '', savedAt: times.get(`idea:${idea.id}`), data: idea, open: () => idea.source === 'v2' ? router.push({ pathname: '/v2-content/[id]', params: { id: idea.id } } as never) : router.push(`/ideahub/${idea.id}` as never), remove: async () => { if (idea.source === 'v2') { Alert.alert('V2 bookmark is read-only', 'Enable the development interaction preview after database approval.'); return; } await studentIdeaBookmarksService.toggle(idea.id); } })),
      ...v2SavedRows.map((row) => ({ id: `v2:${row.id}`, kind: row.kind, title: row.title, description: row.description || '', savedAt: row.createdAt, data: row, open: () => row.kind === 'resource' ? router.push(resourceReaderRoute({ id: row.id, source: 'v2' } as StudyResource) as never) : router.push({ pathname: '/v2-content/[id]', params: { id: row.id } } as never), remove: async () => { await v2InteractionRepository.setBookmark(row.id, false); await loadSaved(); } })),
      ...savedPosts.map((post) => ({ id: `post:${post.id}`, kind: post.type === 'project' ? 'Build' : 'Post', title: post.title, description: post.content || '', savedAt: post.savedAt || post.createdAt, data: post, open: () => router.push(`/v2-content/${post.id}` as never), remove: () => postService.toggleSave(post.id) })),
      ...services.map((service: StudentService) => ({ id: `service:${service.id}`, kind: 'Service', title: service.title, description: service.description || '', savedAt: times.get(`service:${service.id}`), data: service, open: () => router.push({ pathname: '/service/[id]', params: { id: service.id, source: service.source === 'v2' ? 'v2' : 'legacy' } } as never), remove: () => studentServicesService.toggleSaved(service.id, service.source || 'legacy') })),
      ...problems.map((problem: any) => ({ id: `problem:${problem.id}`, kind: 'Problem', title: problem.title, description: problem.description || '', savedAt: times.get(`problem:${problem.id}`), data: problem, open: () => router.push(`/community/problem/${problem.id}` as never), remove: () => problemInteractionService.toggleSaved(problem.id) })),
      ...helpRequests.map((help: any) => ({ id: `help:${help.id}`, kind: 'Help Request', title: help.title, description: help.description || '', savedAt: times.get(`help:${help.id}`), data: help, open: () => router.push(`/community/help/${help.id}` as never), remove: () => studentCommunityService.toggleHelpSaved(help.id) })),
      ...resources.map((resource) => ({ id: `resource:${resource.id}`, kind: 'PDF', title: resource.title, description: [resource.subject, resource.studyYear ? `Year ${resource.studyYear}` : '', resource.semester ? `Semester ${resource.semester}` : ''].filter(Boolean).join(' · '), savedAt: (resource as any).savedAt || resource.createdAt, data: resource, open: () => router.push(resourceReaderRoute(resource) as never), remove: () => saveResource(resource.id, false, resource.source === 'v2' ? 'v2' : 'legacy') })),
    ].sort((a, b) => Date.parse(b.savedAt || '') - Date.parse(a.savedAt || ''));
    setSavedEntries(entries); setSavedErrors(failures); setSavedLoading(false);
  }, [authenticatedId]);
  useEffect(() => { if (section !== 'saved') return; const timer = setTimeout(() => { void loadSaved(); }, 0); return () => clearTimeout(timer); }, [section, loadSaved]);
  useEffect(() => {
    if (section !== 'saved') return undefined;
    return subscribeStudyResourceChanges(() => { void loadSaved(); });
  }, [section, loadSaved]);
  useEffect(() => subscribeSavedContentChanges(() => {
    if (section === 'saved') void loadSaved();
    else if (section === 'contributions') void loadPortfolio();
  }), [section, loadPortfolio, loadSaved]);
  useEffect(() => subscribeV2InteractionInvalidations((event) => { if (section === 'saved' && event.action === 'bookmark') void loadSaved(); }), [section, loadSaved]);

  const academicDetails = [user.branch, formatInstitutionName(user.college), [user.degree, user.studyYear ? `Year ${user.studyYear}` : '', user.gradYear ? `Class of ${user.gradYear}` : ''].filter(Boolean).join(' · ')].filter(Boolean);
  const authenticatedPosts = authenticatedId ? posts.filter((post) => post.author.id === authenticatedId) : [];
  const featuredWork = isV2Enabled('V2_PROFILE') ? [] : authenticatedPosts.filter((post) => post.type === 'project');
  const v2Projects = isV2Enabled('V2_PROFILE') ? (portfolioData?.activity.Builds || []).filter((item) => item.data?.source === 'v2') : [];
  const allActivity = useMemo(() => [...new Map(Object.values(portfolioData?.activity || {}).flat().map((item) => [`${item.kind}:${item.id}`, item])).values()].sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')), [portfolioData]);
  const orderedRepositories = useMemo(() => [...repositories].sort((a, b) => {
    const ai = featuredRepoIds.indexOf(a.id); const bi = featuredRepoIds.indexOf(b.id);
    if (ai >= 0 || bi >= 0) return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
    return Date.parse(b.updated_at) - Date.parse(a.updated_at);
  }), [repositories, featuredRepoIds]);
  const visibleActivity = activeFilter === 'All' ? allActivity : allActivity.filter((item) => {
    const kindMap: Record<string, string[]> = { Ideas: ['idea'], Stories: ['post'], Achievements: ['achievement'], Projects: ['post'], Problems: ['problem', 'problem_solution'], 'Help Requests': ['help'], Services: ['service'], 'My PDFs': ['resource'], Polls: ['post'], 'Team Openings': ['team'], Teams: ['team'], Collaborations: ['collaboration'], Contributions: ['problem_solution'] };
    const postType = (item.category || '').toLowerCase();
    if (activeFilter === 'Stories') return item.kind === 'post' && !['project', 'poll', 'question', 'event_collab'].includes(postType);
    if (activeFilter === 'Projects') return item.kind === 'post' && postType === 'project';
    if (activeFilter === 'Achievements') return item.kind === 'achievement';
    if (activeFilter === 'Team Openings') return item.kind === 'team';
    if (activeFilter === 'Contributions') return item.kind === 'problem_solution' || item.kind === 'collaboration' || item.kind === 'team';
    if (activeFilter === 'Polls') return item.kind === 'post' && postType === 'poll';
    if (activeFilter === 'Problems') return item.kind === 'problem' || (item.kind === 'post' && postType === 'question');
    if (activeFilter === 'Help Requests') return item.kind === 'help' || (item.kind === 'post' && postType === 'event_collab');
    return (kindMap[activeFilter] || []).includes(item.kind);
  });
  const visibleActivityErrors = Object.entries(portfolioData?.sectionErrors || {}).filter(([key]) => portfolioFiltersFor(activeFilter).includes(key));

  const save = async () => {
    if (!validProfileUrl('github', github)) { Alert.alert('Check GitHub URL', 'Enter a valid GitHub profile URL using https://github.com/username.'); return; }
    if (!validProfileUrl('linkedin', linkedin)) { Alert.alert('Check LinkedIn URL', 'Enter a valid LinkedIn profile URL.'); return; }
    if (!validProfileUrl('portfolio', portfolio) || (avatarUrl.trim() && !validHttps(avatarUrl))) { Alert.alert('Check your links', 'Portfolio and image links must use HTTPS.'); return; }
    try {
      if (gradYear && (!/^\d{4}$/.test(gradYear) || Number(gradYear) < 2000 || Number(gradYear) > 2200)) { Alert.alert('Check graduation year', 'Enter a valid four-digit year.'); return; }
      if (phone.trim() && !/^[+\d().\-\s]{7,20}$/.test(phone.trim())) { Alert.alert('Check phone number', 'Enter a valid phone number.'); return; }
      const nameParts = name.trim().split(/\s+/).filter(Boolean);
      const refreshed = await updateProfile({ givenName: nameParts[0] || '', familyName: nameParts.slice(1).join(' '), middleName: middleName.trim(), shortBio: bio.trim(), college: college.trim(), degree: degree.trim(), branch: branch.trim(), studyYear: year.trim(), gradYear: gradYear.trim(), phoneNumber: phone.trim(), avatar: avatarUrl.trim(), skills: normalizeSelections(skills.split(',')), interests: normalizeSelections(interests.split(',')), githubUrl: github.trim(), linkedinUrl: linkedin.trim(), portfolioUrl: portfolio.trim() });
      setEditing(false);
      Alert.alert('Profile updated', refreshed.profileLinksAvailable === false ? 'Your profile details were saved. Professional links will save after migration 010 is deployed.' : 'Your portfolio information has been saved.');
    } catch (error) { Alert.alert('Could not update profile', error instanceof Error ? error.message : 'Please try again.'); }
  };
  const shareProfile = async () => {
    const url = typeof window !== 'undefined' ? `${window.location.origin}/student/real/${user.id}` : `studos://student/real/${user.id}`;
    try { await Share.share({ message: `${user.name} on STUDOS: ${url}`, url }); } catch (error) { console.error('Profile share failed:', error); }
  };
  const openLink = (kind: 'github' | 'linkedin' | 'portfolio', url?: string) => { if (url && validProfileUrl(kind, url)) void Linking.openURL(url); };
  const openEditor = () => {
    if (!session) { router.push('/login' as never); return; }
    setName([user.givenName, user.familyName].filter(Boolean).join(' ') || user.name); setMiddleName(user.middleName || ''); setBio(user.shortBio); setCollege(user.college); setDegree(user.degree); setBranch(user.branch || '');
    setYear(user.studyYear || ''); setGradYear(user.gradYear || ''); setPhone(user.phoneNumber || ''); setAvatarUrl(user.avatar || ''); setSkills(user.skills.join(', ')); setInterests(user.interests.join(', '));
    setGithub(user.githubUrl || ''); setLinkedin(user.linkedinUrl || ''); setPortfolio(user.portfolioUrl || ''); setEditing(true);
  };
  const removeBookmark = async (entry: SavedEntry) => {
    const previous = savedEntries;
    setSavedEntries((rows) => rows.filter((row) => row.id !== entry.id));
    try { await entry.remove(); await refreshAll(); }
    catch (cause) { setSavedEntries(previous); Alert.alert('Could not remove bookmark', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const confirmDeleteOwnedPdf = (resource: StudyResource) => confirmDestructiveAction({
    title: 'Delete PDF listing?',
    message: 'This removes the PDF entry from Study Hub. The original file in Google Drive will remain.',
    onConfirm: () => {
      void removeStudyResource(resource.id, resource.source === 'v2' ? 'v2' : 'legacy').then(() => {
        setOwnedPdfs((rows) => rows.filter((row) => row.id !== resource.id));
      }).catch((cause) => {
        showActionError('Could not delete PDF', cause instanceof Error ? cause.message : 'Please try again.');
      });
    },
  });

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Header hideGreeting showSearch={false} />
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void Promise.all([loadPortfolio(), section === 'saved' ? loadSaved() : Promise.resolve(), section === 'contributions' && activeFilter === 'My PDFs' ? loadOwnedPdfs() : Promise.resolve(), section === 'work' ? loadRepositories(githubUsernameFromUrl(user.githubUrl)) : Promise.resolve()]); }} tintColor={Colors.primary} colors={[Colors.primary]}/> }>
      {dataErrors.profile ? <View accessibilityRole="alert" style={styles.profileLoadError}><Text style={styles.error}>{dataErrors.profile}</Text><Pressable accessibilityRole="button" onPress={() => void refreshAll()}><Text style={styles.profileRetry}>Retry</Text></Pressable></View> : null}
      <View style={styles.identityPanel}>
        <View style={styles.identityTop}><Avatar uri={user.avatar} name={user.name} size={68}/><View style={styles.identityCopy}><Text style={styles.name}>{user.name && user.name !== 'Not provided' && user.name !== 'Student' ? user.name : 'Name not added'}</Text>{academicDetails.map((detail, index) => <Text key={`${index}:${detail}`} style={index === 1 ? styles.academicInstitution : styles.academic} numberOfLines={1}>{detail}</Text>)}{user.openToTeams ? <View style={styles.teamBadge}><Ionicons name="people-outline" size={13} color={Colors.primary}/><Text style={styles.teamBadgeText}>Open to Teams</Text></View> : null}</View></View>
        {user.shortBio?.trim() ? <Text style={styles.bio}>{user.shortBio.trim()}</Text> : null}
        {(user.skills.length > 0 || user.interests.length > 0) ? <View style={styles.aboutDetails}>{user.skills.length ? <View><Text style={styles.minorHeading}>Skills</Text><View style={styles.skills}>{user.skills.map((skill) => <View key={skill} style={styles.skill}><Text style={styles.skillText}>{skill}</Text></View>)}</View></View> : null}{user.interests.length ? <View><Text style={styles.minorHeading}>Interests</Text><View style={styles.skills}>{user.interests.map((interest) => <View key={interest} style={styles.interest}><Text style={styles.skillText}>{interest}</Text></View>)}</View></View> : null}</View> : null}
        <View style={styles.profileActions}><Pressable accessibilityRole="button" accessibilityLabel="My Teams" onPress={() => router.push("/teams/mine" as never)} style={styles.shareButton}><Ionicons name="people-circle-outline" size={17} color={Colors.textPrimary}/></Pressable><Pressable accessibilityRole="button" onPress={() => router.push("/open-to-teams" as never)} style={styles.shareButton}><Ionicons name="people-outline" size={16} color={Colors.textPrimary}/></Pressable><Pressable accessibilityRole="button" onPress={openEditor} style={styles.editButton}><Ionicons name="create-outline" size={15} color={Colors.textOnPrimary}/><Text style={styles.editText}>Edit Profile</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Share profile" onPress={() => void shareProfile()} style={styles.shareButton}><Ionicons name="share-outline" size={16} color={Colors.textPrimary}/></Pressable>{validProfileUrl('github', user.githubUrl || '') && user.githubUrl ? <Pressable accessibilityRole="link" accessibilityLabel="Open GitHub" onPress={() => openLink('github', user.githubUrl)} style={styles.shareButton}><Ionicons name="logo-github" size={16} color={Colors.textPrimary}/></Pressable> : null}{validProfileUrl('linkedin', user.linkedinUrl || '') && user.linkedinUrl ? <Pressable accessibilityRole="link" accessibilityLabel="Open LinkedIn" onPress={() => openLink('linkedin', user.linkedinUrl)} style={styles.shareButton}><Ionicons name="logo-linkedin" size={16} color={Colors.textPrimary}/></Pressable> : null}{validProfileUrl('portfolio', user.portfolioUrl || '') && user.portfolioUrl ? <Pressable accessibilityRole="link" accessibilityLabel="Open portfolio" onPress={() => openLink('portfolio', user.portfolioUrl)} style={styles.shareButton}><Ionicons name="globe-outline" size={16} color={Colors.textPrimary}/></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings' as never)} style={styles.shareButton}><Ionicons name="settings-outline" size={16} color={Colors.textPrimary}/></Pressable></View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sectionTabs} accessibilityLabel="Profile sections">{(['stats', 'work', 'contributions', 'saved'] as const).map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: section === tab }} onPress={() => setSection(tab)} style={[styles.sectionTab, section === tab && styles.sectionTabActive]}><Ionicons name={tab === 'stats' ? 'stats-chart-outline' : tab === 'work' ? 'briefcase-outline' : tab === 'contributions' ? 'albums-outline' : 'bookmark-outline'} size={15} color={section === tab ? Colors.primary : Colors.textMuted}/><Text style={[styles.sectionTabText, section === tab && styles.sectionTabTextActive]}>{tab === 'stats' ? 'Stats' : tab === 'work' ? 'Work' : tab === 'contributions' ? 'Contributions' : 'Saved'}</Text></Pressable>)}</ScrollView>
      {section === 'stats' ? <ProfileStatsTab mode="owner" profileUserId={authenticatedId} githubUrl={user.githubUrl} onEditGithub={openEditor} onAccountDisconnected={async () => { await refreshAll(); setGithub(''); }}/>: null}
      {section === 'work' ? <View style={styles.sectionBody}>
        {user.githubUrl ? <><View style={styles.workHeading}><SectionTitle title="GitHub repositories"/><Pressable accessibilityRole="button" accessibilityLabel="Refresh repositories" hitSlop={8} onPress={() => void loadRepositories(githubUsernameFromUrl(user.githubUrl))}><Ionicons name="refresh" size={17} color={Colors.textMuted}/></Pressable></View>
          {repoLoading && !repositories.length ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 15 }}/> : null}{repoError ? <View style={styles.errorRow}><Text style={styles.error}>{repoError}</Text><Pressable accessibilityRole="button" onPress={() => void loadRepositories(githubUsernameFromUrl(user.githubUrl))}><Text style={styles.profileRetry}>Retry</Text></Pressable></View> : null}
          {!repoLoading && !repoError && !repositories.length ? <Text style={styles.muted}>No public repositories found.</Text> : null}
          {(repoExpanded ? orderedRepositories : orderedRepositories.slice(0, 5)).map((repo) => (
            <View key={repo.id} style={[styles.repoCard, flatWorkStyles.row]}>
              <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(repo.html_url)} style={{ flex: 1 }}>
                <Text style={styles.workTitle}>{repo.name}</Text>
                <Text style={styles.repoDescription} numberOfLines={2}>{repo.description || ''}</Text>
                <View style={styles.repoMeta}>
                  {repo.language ? <Text style={styles.muted}>{repo.language}</Text> : null}
                  {repo.additional_languages?.length ? <Text style={styles.muted}>+ {repo.additional_languages.slice(0, 3).join(', ')}</Text> : null}
                  {repo.stargazers_count == null ? null : <Text style={styles.muted}>★ {repo.stargazers_count}</Text>}
                  {repo.forks_count == null ? null : <Text style={styles.muted}>⑂ {repo.forks_count}</Text>}
                  <Text style={styles.muted}>{new Date(repo.updated_at).toLocaleDateString()}</Text>
                  {repo.archived ? <Text style={styles.muted}>Archived</Text> : null}
                  {repo.personal_commits != null ? <Text style={styles.muted}>{repo.personal_commits} sampled commits</Text> : null}
                </View>
                {repo.homepage ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(repo.homepage!)}><Text style={styles.repoLink} numberOfLines={1}>{repo.homepage}</Text></Pressable> : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${featuredRepoIds.includes(repo.id) ? 'Unfeature' : 'Feature'} ${repo.name}`}
                hitSlop={8}
                onPress={async () => {
                  const next = !featuredRepoIds.includes(repo.id);
                  try {
                    await setRepositoryFeatured(repo, next, next ? featuredRepoIds.length : 0);
                    setFeaturedRepoIds((current) => next ? [...current, repo.id] : current.filter((id) => id !== repo.id));
                  } catch (cause) {
                    Alert.alert('Could not update featured repositories', cause instanceof Error ? cause.message : 'Apply migration 026, then try again.');
                  }
                }}
              >
                <Ionicons name={featuredRepoIds.includes(repo.id) ? 'star' : 'star-outline'} size={19} color={featuredRepoIds.includes(repo.id) ? Colors.primary : Colors.textMuted}/>
              </Pressable>
            </View>
          ))}
          {repoHasMore ? <Pressable accessibilityRole="button" disabled={repoLoading} onPress={() => { setRepoExpanded(true); void loadRepositories(githubUsernameFromUrl(user.githubUrl), repoPage + 1, true); }} style={styles.moreButton}>{repoLoading ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>View all repositories</Text>}</Pressable> : orderedRepositories.length > 5 ? <Pressable accessibilityRole="button" onPress={() => setRepoExpanded((value) => !value)} style={styles.moreButton}><Text style={styles.addWorkText}>{repoExpanded ? 'Show fewer' : 'View all repositories'}</Text></Pressable> : null}
        </> : null}
        <View style={[styles.workHeading, { marginTop: 15 }]}><SectionTitle title="Projects"/>{!isV2Enabled('V2_PROFILE') ? <Pressable accessibilityRole="button" accessibilityLabel="Add project" onPress={() => router.push('/profile/add-work' as never)} style={styles.addWork}><Ionicons name="add" size={19} color={Colors.primary}/></Pressable> : null}</View>
        {workLoading ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 14 }}/> : null}{workError ? <View style={styles.errorRow}><Text style={styles.error}>{workError}</Text><Pressable accessibilityRole="button" onPress={() => void loadPortfolio()}><Text style={styles.profileRetry}>Retry</Text></Pressable></View> : null}
        {featuredWork.map((post) => (
          <Pressable
            key={post.id}
            onPress={() => router.push(`/v2-content/${post.id}` as never)}
            style={[styles.workCard, flatWorkStyles.row]}
          >
            <View style={[styles.workIcon, flatWorkStyles.icon]}>
              <Ionicons name="code-slash-outline" size={19} color={Colors.primary}/>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.workTitle}>{post.title}</Text>
              {post.content ? <Text style={styles.bodyText} numberOfLines={3}>{post.content}</Text> : null}
              {post.technologies?.length || post.tags?.length ? <Text style={styles.workTags}>{(post.technologies || post.tags || []).join(' · ')}</Text> : null}
            </View>
            <Ionicons name="arrow-forward" size={15} color={Colors.textMuted}/>
          </Pressable>
        ))}
        {v2Projects.map((item) => <Pressable key={`v2:${item.id}`} onPress={() => router.push(item.route as never)} style={[styles.workCard, flatWorkStyles.row]}><View style={[styles.workIcon, flatWorkStyles.icon]}><Ionicons name="code-slash-outline" size={19} color={Colors.primary}/></View><View style={{ flex: 1 }}><Text style={styles.workTitle}>{item.title}</Text>{item.description ? <Text style={styles.bodyText} numberOfLines={3}>{item.description}</Text> : null}</View><Ionicons name="arrow-forward" size={15} color={Colors.textMuted}/></Pressable>)}
        {isV2Enabled('V2_PROFILE') && portfolioData?.v2Pages.project?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === 'project'} onPress={() => void loadMoreV2Content('project')} style={styles.moreButton}>{v2PageLoading === 'project' ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>Load more projects</Text>}</Pressable> : null}
        {!workLoading && !workError && !featuredWork.length && !v2Projects.length ? <Text style={styles.muted}>No projects or builds yet.</Text> : null}
        <View style={{ marginTop: 15 }}><SectionTitle title="Work & Experience"/><Text style={styles.muted}>No separately recorded employment, internships, freelance work, or leadership experience.</Text></View>
      </View> : null}
      {section === 'contributions' ? <View style={styles.sectionBody}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{['All', 'Ideas', 'Stories', 'Achievements', 'Projects', 'Problems', 'Polls', 'Help Requests', 'Services', 'Team Openings', 'My PDFs'].map((filter) => <Pressable key={filter} accessibilityRole="button" accessibilityState={{ selected: activeFilter === filter }} onPress={() => setActiveFilter(filter)} style={[styles.filterChip, activeFilter === filter && styles.filterChipActive]}><Text style={[styles.filterText, activeFilter === filter && styles.filterTextActive]}>{filter}</Text></Pressable>)}</ScrollView>
        {workLoading ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 14 }}/> : null}{activityError ? <View style={styles.errorRow}><Text style={styles.error}>{activityError}</Text><Pressable accessibilityRole="button" onPress={() => void loadPortfolio()}><Text style={styles.profileRetry}>Retry</Text></Pressable></View> : null}
        {visibleActivityErrors.map(([key, message]) => <View key={key} style={styles.categoryError}><Text style={styles.error}>{key}: {message}</Text><Pressable accessibilityRole="button" hitSlop={8} onPress={() => void loadPortfolio(key === 'Resources' ? 'PDFs' : key === 'Help Needed' ? 'Help Needed' : key)}><Text style={styles.profileRetry}>Retry</Text></Pressable></View>)}
        {activeFilter === 'My PDFs' ? <><Text style={styles.muted}>PDFs you have shared on Study Hub. Deleting an entry does not delete the original file.</Text>{ownedPdfsLoading ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 14 }}/> : null}{ownedPdfsError ? <View style={styles.errorRow}><Text style={styles.error}>{ownedPdfsError}</Text><Pressable accessibilityRole="button" onPress={() => void loadOwnedPdfs()}><Text style={styles.profileRetry}>Retry</Text></Pressable></View> : null}{ownedPdfs.map((resource) => <ResourceCard key={resource.id} resource={resource} compact onOpen={() => router.push(resourceReaderRoute(resource) as never)} onEdit={() => router.push({ pathname: '/share-resource', params: { id: resource.id } } as never)} onDelete={() => confirmDeleteOwnedPdf(resource)}/>)}{!ownedPdfsLoading && !ownedPdfsError && !ownedPdfs.length ? <Text style={styles.muted}>You have not shared any PDFs yet.</Text> : null}</> : visibleActivity.map((item) => <ActivityCard key={`${item.kind}:${item.id}`} item={item} viewerId={authenticatedId} fallbackAuthor={portfolioData?.profile} onRefresh={loadPortfolio}/>)}
        {isV2Enabled('V2_PROFILE') && (activeFilter === 'All' || activeFilter === 'Ideas') && portfolioData?.v2Pages.idea?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === 'idea'} onPress={() => void loadMoreV2Content('idea')} style={styles.moreButton}>{v2PageLoading === 'idea' ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>Load more ideas</Text>}</Pressable> : null}
        {isV2Enabled('V2_PROFILE') && (activeFilter === 'All' || activeFilter === 'Achievements') && portfolioData?.v2Pages.achievement?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === 'achievement'} onPress={() => void loadMoreV2Content('achievement')} style={styles.moreButton}>{v2PageLoading === 'achievement' ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>Load more achievements</Text>}</Pressable> : null}
        {isV2Enabled('V2_PROFILE') && (activeFilter === 'All' || activeFilter === 'My PDFs') && portfolioData?.v2Pages.resource?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === 'resource'} onPress={() => void loadMoreV2Content('resource')} style={styles.moreButton}>{v2PageLoading === 'resource' ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>Load more resources</Text>}</Pressable> : null}
        {isV2Enabled('V2_PROFILE') && (activeFilter === 'All' || activeFilter === 'Collaborations' || activeFilter === 'Contributions') && portfolioData?.v2CollaborationPages.idea?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === `${authenticatedId}:relationship:idea`} onPress={() => void loadMoreV2Contributions('idea')} style={styles.moreButton}>{v2PageLoading === `${authenticatedId}:relationship:idea` ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>Load more idea collaborations</Text>}</Pressable> : null}
        {isV2Enabled('V2_PROFILE') && (activeFilter === 'All' || activeFilter === 'Collaborations' || activeFilter === 'Contributions') && portfolioData?.v2CollaborationPages.project?.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === `${authenticatedId}:relationship:project`} onPress={() => void loadMoreV2Contributions('project')} style={styles.moreButton}>{v2PageLoading === `${authenticatedId}:relationship:project` ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>Load more project collaborations</Text>}</Pressable> : null}
        {isV2Enabled('V2_PROFILE') && (activeFilter === 'All' || activeFilter === 'Problems' || activeFilter === 'Contributions') && portfolioData?.v2SolutionPage.hasMore ? <Pressable accessibilityRole="button" disabled={v2PageLoading === `${authenticatedId}:relationship:solution`} onPress={() => void loadMoreV2Contributions('solution')} style={styles.moreButton}>{v2PageLoading === `${authenticatedId}:relationship:solution` ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.addWorkText}>Load more problem solutions</Text>}</Pressable> : null}
        {activeFilter !== 'My PDFs' && !workLoading && !visibleActivity.length ? <Text style={styles.muted}>{activeFilter === 'All' ? 'No contributions yet.' : `No ${activeFilter.toLowerCase()} yet.`}</Text> : null}
      </View> : null}
      {section === 'saved' ? <View style={styles.sectionBody}>
        {savedLoading ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 14 }}/> : null}{savedErrors.length ? <View accessibilityRole="alert" style={styles.errorRow}><View style={styles.savedErrorDetails}><Text style={styles.error}>Some saved items could not be loaded.</Text>{savedErrors.map((error, index) => <Text key={`${index}:${error}`} style={styles.savedErrorDetail}>{error}</Text>)}</View><Pressable accessibilityRole="button" onPress={() => void loadSaved()}><Text style={styles.profileRetry}>Retry</Text></Pressable></View> : null}
        {savedEntries.map((entry) => entry.kind === 'PDF' ? <ResourceCard key={entry.id} resource={entry.data as StudyResource} compact onOpen={entry.open} onBookmark={() => void removeBookmark(entry)}/> : <ActivityCard key={entry.id} item={{ id: entry.data.id, kind: entry.kind === 'Idea' ? 'idea' : entry.kind === 'Service' ? 'service' : entry.kind === 'Problem' ? 'problem' : entry.kind === 'Help Request' ? 'help' : 'post', title: entry.title, description: entry.description, createdAt: entry.data.createdAt || '', route: '', data: entry.data }} viewerId={authenticatedId} fallbackAuthor={portfolioData?.profile} onOpen={entry.open} onRefresh={loadSaved}/>) }
        {!savedLoading && !savedErrors.length && !savedEntries.length ? <Text style={styles.muted}>Nothing saved yet.</Text> : null}
      </View> : null}
    </ScrollView>
    <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}><View style={styles.scrim}><View style={styles.editor}><View style={styles.editorHead}><Text style={styles.editorTitle}>Edit Profile</Text><Pressable accessibilityRole="button" onPress={() => setEditing(false)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View><ScrollView keyboardShouldPersistTaps="handled"><Input label="First and last name" value={name} onChangeText={setName}/><Input label="Middle name (optional)" value={middleName} onChangeText={setMiddleName}/><Input label="College" value={college} onChangeText={setCollege}/><Input label="Degree" value={degree} onChangeText={setDegree}/><Input label="Branch" value={branch} onChangeText={setBranch}/><Input label="Study year" value={year} onChangeText={setYear} keyboardType="numeric"/><Input label="Graduation year" value={gradYear} onChangeText={setGradYear} keyboardType="numeric"/><Input label="Phone number (private)" value={phone} onChangeText={setPhone} keyboardType="phone-pad"/><Input label="Profile image URL (HTTPS)" value={avatarUrl} onChangeText={setAvatarUrl} autoCapitalize="none"/><Input label="Short bio" value={bio} onChangeText={setBio} multiline/><SearchableMultiSelect label="Skills" values={normalizeSelections(skills.split(','))} suggestions={skillSuggestions} onChange={(values) => setSkills(values.join(', '))}/><SearchableMultiSelect label="Interests" values={normalizeSelections(interests.split(','))} suggestions={interestSuggestions} onChange={(values) => setInterests(values.join(', '))}/><Input label="GitHub URL" value={github} onChangeText={setGithub} autoCapitalize="none"/><Input label="LinkedIn URL" value={linkedin} onChangeText={setLinkedin} autoCapitalize="none"/><Input label="Portfolio URL" value={portfolio} onChangeText={setPortfolio} autoCapitalize="none"/><Pressable accessibilityRole="button" onPress={() => void save()} style={styles.saveButton}><Text style={styles.editText}>Save Profile</Text></Pressable></ScrollView></View></View></Modal>
  </SafeAreaView>;
}

function SectionTitle({ title }: { title: string }) { return <Text style={styles.sectionTitle}>{title}</Text>; }
const activityPostTypes: Record<string, CommunityPost['type']> = {
  achievement: 'achievement', event_collab: 'event_collab', help: 'event_collab', help_request: 'event_collab',
  idea: 'idea', poll: 'poll', problem: 'question', project: 'project', question: 'question',
  service: 'service', story: 'story', study_material: 'study_material', team_opening: 'event_collab',
};

function normalizeActivityPost(item: StudentActivityItem, fallbackAuthor?: StudentDirectoryProfile): CommunityPost {
  const data = (item.data || {}) as Record<string, any>;
  const rawAuthor = data.author && typeof data.author === 'object' ? data.author : {};
  if (typeof rawAuthor.name === 'string' && typeof data.type === 'string' && typeof data.content === 'string') return data as CommunityPost;

  const contentType = String(data.content_type || data.kind || data.type || item.category || 'story').toLowerCase();
  const authorId = String(data.author_id || data.authorId || rawAuthor.id || fallbackAuthor?.authUserId || '');
  const isFallbackAuthor = Boolean(fallbackAuthor && authorId === fallbackAuthor.authUserId);
  const createdAt = String(data.published_at || data.created_at || data.createdAt || item.createdAt || '');
  const metadata = data.metadata && typeof data.metadata === 'object' ? data.metadata : {};

  return {
    id: item.id,
    type: activityPostTypes[contentType] || 'story',
    title: typeof data.title === 'string' ? data.title : item.title,
    content: typeof data.content === 'string' ? data.content : typeof data.description === 'string' ? data.description : item.description || '',
    visibility: data.visibility === 'private' ? 'private' : 'public',
    author: {
      id: authorId,
      ...(authorId ? { identity: { type: 'real' as const, id: authorId } } : {}),
      name: isFallbackAuthor ? fallbackAuthor!.name : typeof rawAuthor.name === 'string' ? rawAuthor.name : 'STUDOS member',
      avatar: isFallbackAuthor ? fallbackAuthor!.avatar : typeof rawAuthor.avatar === 'string' ? rawAuthor.avatar : '',
      college: isFallbackAuthor ? fallbackAuthor!.college : typeof rawAuthor.college === 'string' ? rawAuthor.college : '',
      role: isFallbackAuthor ? fallbackAuthor!.branch : typeof rawAuthor.role === 'string' ? rawAuthor.role : '',
    },
    createdAt,
    createdAtTimestamp: Date.parse(createdAt) || 0,
    tags: Array.isArray(data.tags) ? data.tags : [],
    skills: Array.isArray(data.skills) ? data.skills : [],
    links: Array.isArray(data.links) ? data.links : [],
    attachments: Array.isArray(data.attachments) ? data.attachments : [],
    images: Array.isArray(data.images) ? data.images : [],
    metadata: { ...metadata, v2Preview: data.source === 'v2' || Boolean(data.content_type || data.authorId), v2ContentType: contentType },
    likesAvailable: false,
    commentsAvailable: false,
    savesAvailable: false,
  };
}

function ActivityCard({ item, onRefresh, onOpen, viewerId, fallbackAuthor }: { item: StudentActivityItem; onRefresh: () => Promise<void>; onOpen?: () => void; viewerId?: string; fallbackAuthor?: StudentDirectoryProfile }) {
  const act = async (action: () => Promise<unknown>) => { try { await action(); await onRefresh(); } catch (cause) { Alert.alert('Could not update activity', cause instanceof Error ? cause.message : 'Please try again.'); } };
  const open = () => onOpen ? onOpen() : item.resource ? router.push(resourceReaderRoute(item.resource) as never) : router.push(item.route as never);
  if (item.kind === 'resource' && item.resource) return <ResourceCard resource={item.resource} compact onOpen={open} onBookmark={() => void act(() => saveResource(item.resource!.id, !item.resource!.isBookmarked, item.resource!.source === 'v2' ? 'v2' : 'legacy'))}/>;
  if (['idea', 'post', 'problem', 'help', 'service'].includes(item.kind) && item.data) {
    const data = item.kind === 'post' ? normalizeActivityPost(item, fallbackAuthor) : item.data;
    const entry = { kind: item.kind, id: item.id, createdAt: item.createdAt, data } as HomeFeedEntry;
    return <HomeFeedItem entry={entry} onOpen={open} onAuthor={() => router.push('/(tabs)/profile' as never)}
      onSpark={item.kind === 'idea' && item.data.source !== 'v2' ? () => void act(() => toggleIdeaSpark(item.id)) : undefined}
      onSaveIdea={item.kind === 'idea' && item.data.source !== 'v2' ? () => void act(() => toggleIdeaSave(item.id)) : undefined}
      onLike={item.kind === 'post' ? () => void act(() => postService.toggleLike(item.id)) : undefined}
      onSavePost={item.kind === 'post' ? () => void act(() => postService.toggleSave(item.id)) : undefined}
      onVoteProblem={item.kind === 'problem' ? () => void act(async () => { await problemInteractionService.toggleVote(item.id); }) : undefined}
      onSaveProblem={item.kind === 'problem' ? () => void act(async () => { await problemInteractionService.toggleSaved(item.id); }) : undefined}
      onSuggestProblem={item.kind === 'problem' ? () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'problem', id: item.id, suggest: '1' } } as never) : undefined}
      onSaveHelp={item.kind === 'help' ? () => void act(() => studentCommunityService.toggleHelpSaved(item.id)) : undefined}
      onOfferHelp={item.kind === 'help' && item.data.authorId !== viewerId ? () => void act(() => chatService.createRequest(item.data.authorId, `Hi, I can help with your request: ${item.title}.`)) : undefined}
      onSaveService={item.kind === 'service' ? () => void act(() => studentServicesService.toggleSaved(item.id, item.data.source || 'legacy')) : undefined}
      onContactService={item.kind === 'service' && item.data.provider.id !== viewerId ? () => router.push({ pathname: '/messages', params: { recipient: item.data.provider.id, intro: `Hi, I’m interested in your service: ${item.title}.` } }) : undefined}
      onServiceDetails={item.kind === 'service' ? open : undefined}
      onManageService={item.kind === 'service' && item.data.provider.id === viewerId && item.data.source === 'v2' ? () => Alert.alert('Manage service', item.title, [{ text: 'Edit', onPress: () => router.push({ pathname: '/(tabs)/swipe', params: { section: 'services', editServiceId: item.id } } as never) }, { text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Delete service?', 'This removes your service from Connect.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await studentServicesService.remove(item.id, 'v2'); await onRefresh(); } catch (cause) { Alert.alert('Could not delete service', cause instanceof Error ? cause.message : 'Please try again.'); } } }]) }, { text: 'Cancel', style: 'cancel' }]) : undefined}
      isServiceOwner={item.kind === 'service' && item.data.provider.id === viewerId}
      onCollaborate={open}/>;
  }
  return <Pressable accessibilityRole="button" onPress={open} style={styles.activityCard}>
    <View style={styles.cardTop}><Text style={styles.cardKind}>{item.category || item.kind}</Text>{item.createdAt ? <Text style={styles.cardDate}>{new Date(item.createdAt).toLocaleDateString()}</Text> : null}</View>
    <Text style={styles.workTitle}>{item.title}</Text>{item.description ? <Text style={styles.muted} numberOfLines={3}>{item.description}</Text> : null}
    <Ionicons style={styles.cardArrow} name="arrow-forward" size={15} color={Colors.textMuted}/>
  </Pressable>;
}

const styles = StyleSheet.create({
  analyticsNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  safe: { flex: 1, backgroundColor: Colors.background }, topBar: { minHeight: 42, maxWidth: 880, width: '100%', alignSelf: 'center', paddingHorizontal: Spacing.screenPadding, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pageTitle: { color: Colors.textPrimary, fontSize: 19, fontWeight: Typography.bold }, brand: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.bold, letterSpacing: 1.2 }, profileTopBar: { justifyContent: 'flex-end' }, topActions: { flexDirection: 'row', gap: 8 }, iconButton: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface },
  content: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: Spacing.screenPadding, paddingBottom: 50 }, identityPanel: { paddingTop: 6, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.border }, identityTop: { flexDirection: 'row', alignItems: 'center', gap: 12 }, identityCopy: { flex: 1, minWidth: 0 }, name: { color: Colors.textPrimary, fontSize: 22, lineHeight: 28, fontWeight: Typography.bold }, headline: { color: Colors.primary, fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold, marginTop: 3 }, academic: { color: Colors.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 2 }, academicInstitution: { color: Colors.textMuted, fontSize: 11, lineHeight: 15, marginTop: 2 }, bio: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 9, maxWidth: 680 }, profileActions: { flexDirection: 'row', gap: 7, marginTop: 9, alignItems: 'center' }, editButton: { minHeight: 38, paddingHorizontal: 12, borderRadius: 11, backgroundColor: Colors.primary, flexDirection: 'row', alignItems: 'center', gap: 7 }, editText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.bold }, shareButton: { minWidth: 38, minHeight: 38, paddingHorizontal: 9, borderRadius: 11, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center', gap: 7 }, shareText: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 }, linkChip: { minHeight: 34, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, flexDirection: 'row', alignItems: 'center', gap: 6 }, linkText: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.medium },
  sectionTabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.border, marginTop: 5 }, sectionTab: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderBottomWidth: 2, borderBottomColor: 'transparent', paddingHorizontal: 12 }, sectionTabActive: { borderBottomColor: Colors.primary }, sectionTabText: { color: Colors.textMuted, fontSize: 12, fontWeight: Typography.medium }, sectionTabTextActive: { color: Colors.textPrimary, fontWeight: Typography.semiBold }, sectionBody: { paddingTop: 10, paddingBottom: 16 }, sectionTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.bold, marginTop: 6, marginBottom: 8 }, bodyText: { color: Colors.textSecondary, fontSize: 13, lineHeight: 21 }, muted: { color: Colors.textMuted, fontSize: 12, lineHeight: 19 }, skills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, skill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border }, interest: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9, backgroundColor: Colors.primarySubtle, borderWidth: 1, borderColor: Colors.border }, skillText: { color: Colors.textSecondary, fontSize: 11 }, workHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, addWork: { minWidth: 40, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }, addWorkText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, workCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 13, marginTop: 9, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, backgroundColor: Colors.surface }, workIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: Colors.primarySubtle, alignItems: 'center', justifyContent: 'center' }, workTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold, marginBottom: 4 }, workTags: { color: Colors.primary, fontSize: 11, marginTop: 6 }, emptyWork: { alignItems: 'flex-start', gap: 8, padding: 18, marginTop: 13, borderWidth: 1, borderColor: Colors.border, borderRadius: 16, backgroundColor: Colors.surface }, emptyTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold }, addWorkCta: { minHeight: 40, paddingHorizontal: 13, borderRadius: 11, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 5 }, serviceRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, borderTopWidth: 1, borderTopColor: Colors.border }, contribution: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.border }, error: { flex: 1, color: Colors.primary, fontSize: 12, lineHeight: 17, marginVertical: 5 }, categoryError: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 }, savedLink: { minHeight: 48, paddingHorizontal: 3, borderTopWidth: 1, borderTopColor: Colors.border, flexDirection: 'row', alignItems: 'center', gap: 10 }, savedText: { flex: 1, color: Colors.textSecondary, fontSize: 12 },
  teamBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: Colors.primarySubtle }, teamBadgeText: { color: Colors.primary, fontSize: 10, fontWeight: Typography.semiBold }, aboutToggle: { minHeight: 38, marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 7 }, aboutToggleText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, aboutDetails: { gap: 11, paddingBottom: 3 }, minorHeading: { color: Colors.textMuted, fontSize: 11, marginBottom: 6 }, filterRow: { gap: 7, paddingVertical: 4, marginBottom: 9 }, filterChip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 18, backgroundColor: Colors.surface }, filterChipActive: { backgroundColor: Colors.primarySubtle, borderWidth: 1, borderColor: Colors.primary }, filterText: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.semiBold }, filterTextActive: { color: Colors.primary }, repoCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 13, backgroundColor: Colors.surface }, repoDescription: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17, marginTop: 2 }, repoMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 7 }, repoLink: { color: Colors.primary, fontSize: 11, marginTop: 5 }, moreButton: { minHeight: 42, justifyContent: 'center', alignItems: 'center' }, errorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, savedErrorDetails: { flex: 1, minWidth: 0 }, savedErrorDetail: { color: Colors.textMuted, fontSize: 10, lineHeight: 15, marginTop: 2 }, activityCard: { position: 'relative', padding: 12, paddingRight: 35, marginBottom: 8, borderWidth: 1, borderColor: Colors.border, borderRadius: 13, backgroundColor: Colors.surface }, cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 5 }, cardKind: { color: Colors.primary, fontSize: 10, fontWeight: Typography.semiBold, textTransform: 'capitalize' }, cardDate: { color: Colors.textMuted, fontSize: 10 }, cardArrow: { position: 'absolute', right: 12, top: '50%' }, savedCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8, padding: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 13, backgroundColor: Colors.surface }, savedFeedWrap: { position: 'relative' }, savedRemove: { position: 'absolute', top: 18, right: 28, zIndex: 2, minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: Colors.surface },
  profileLoadError: { padding: 12, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface }, profileRetry: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  workGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, workCardWide: { width: '48%', minWidth: 280, flexGrow: 1 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, editor: { width: '100%', maxWidth: 680, alignSelf: 'center', maxHeight: '90%', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28, backgroundColor: Colors.surfaceElevated, borderTopLeftRadius: 22, borderTopRightRadius: 22 }, editorHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12 }, editorTitle: { color: Colors.textPrimary, fontSize: 18, fontWeight: Typography.bold }, saveButton: { minHeight: 48, marginTop: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.primary },
});
