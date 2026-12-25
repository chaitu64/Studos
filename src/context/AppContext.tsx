import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'expo-router';
import {
  UserProfile,
  Idea,
  TeamListing,
  ChatConversation,
  NotificationItem,
  CommunityPost,
  CommunityPostComment,
} from '../types/index';
import { chatService } from '../services/shared/messaging/chatService';
import { dataService } from '../services/shared/dataService';
import { supabaseConfigured } from '../services/shared/supabase';
import { postService } from '../services/postService';
import { sharedContentService } from '../services/sharedContentService';
import { authIdentityProfile, updateStudentProfile } from '../services/shared/profiles/profileService';
import { isV2Enabled } from '../services/v2/core/v2FeatureFlags';
import { studentServicesService } from '../services/studentServicesService';
import { notificationService } from '../services/shared/notifications/notificationService';
import { subscribeSavedContentChanges } from '../services/shared/events/savedContentEvents';
import { addIdeaComment as addStudentIdeaComment, createStudentIdea, getIdeas, toggleIdeaSave, toggleIdeaSpark, toAppIdea } from '../services/ideasService';
import type { StudentService } from '../services/homeDiscoveryData';
import { useAuth } from './AuthContext';

interface AppContextType {
  user: UserProfile;
  students: UserProfile[];
  studentServices: StudentService[];
  ideas: Idea[];
  teams: TeamListing[];
  conversations: ChatConversation[];
  notifications: NotificationItem[];
  notificationsLoading: boolean;
  notificationsError: string;
  refreshNotifications: () => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  hasMoreNotifications: boolean;
  unreadNotifsCount: number;
  isLoading: boolean;
  dataErrors: Record<string, string>;
  communityPosts: CommunityPost[];
  refreshCommunityPosts: () => Promise<void>;
  addCommunityPost: (newPost: Omit<CommunityPost, 'id' | 'createdAt' | 'createdAtTimestamp' | 'likesCount' | 'commentsCount' | 'author'>) => Promise<CommunityPost>;
  toggleLikePost: (id: string) => Promise<void>;
  toggleSavePost: (id: string) => Promise<void>;
  addPostComment: (postId: string, text: string) => Promise<CommunityPostComment>;
  editCommunityPost: (id: string, patch: Partial<CommunityPost>) => Promise<void>;
  deleteCommunityPost: (id: string) => Promise<boolean>;
  applyToCollaborate: (postId: string, note: string, role?: string) => Promise<{ success: boolean; message: string }>;
  refreshAll: (updatedProfile?: UserProfile) => Promise<void>;
  updateProfile: (updated: Partial<UserProfile>) => Promise<UserProfile>;
  toggleUpvoteIdea: (id: string) => Promise<void>;
  toggleBookmarkIdea: (id: string) => Promise<void>;
  addIdeaComment: (id: string, content: string) => Promise<import('../types/index').IdeaComment>;
  submitIdea: (newIdea: Omit<Idea, 'id' | 'createdAt' | 'upvotes' | 'commentsCount' | 'creator'>) => Promise<Idea>;
  createTeam: (newTeam: Omit<TeamListing, 'id' | 'createdAt' | 'applicantCount' | 'lead' | 'members'>) => Promise<TeamListing>;
  applyToTeam: (teamId: string, roleName: string, message?: string) => Promise<{ success: boolean; message: string }>;
  respondToTeamApplication: (teamId: string, applicantId: string, status: 'accepted' | 'declined') => Promise<void>;
  sendMessage: (convId: string, text: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, profile, profileError, refreshProfileRouteState } = useAuth();
  const pathname = usePathname();
  const sessionRef = useRef(session);
  const loadedData = useRef<{ ownerId: string | null; keys: Set<string> }>({ ownerId: null, keys: new Set() });
  const inFlightDataRequests = useRef(new Map<string, Promise<unknown>>());
  const profileUpdateRequest = useRef<Promise<UserProfile> | null>(null);
  const ownerVersion = useRef(0);
  const [readyOwnerId, setReadyOwnerId] = useState<string | null>(null);
  const readyOwnerIdRef = useRef<string | null>(null);
  const userId = session?.user.id ?? null;
  const [userState, setUserState] = useState<UserProfile>(() => profile ?? (session ? authIdentityProfile(session.user) : { id: '', name: 'Not signed in', avatar: '', college: '', degree: '', gradYear: '', shortBio: '', skills: [], interests: [] }));
  const user = profile?.id === userId
    ? {
      ...userState,
      ...profile,
      points: userState.id === userId ? userState.points ?? profile.points : profile.points,
      leaderboardRank: userState.id === userId ? userState.leaderboardRank ?? profile.leaderboardRank : profile.leaderboardRank,
      ideasCount: userState.id === userId ? userState.ideasCount ?? profile.ideasCount : profile.ideasCount,
    }
    : userState.id === userId
      ? userState
      : session
        ? authIdentityProfile(session.user)
        : { id: '', name: 'Not signed in', avatar: '', college: '', degree: '', gradYear: '', shortBio: '', skills: [], interests: [] };
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [studentServices, setStudentServices] = useState<StudentService[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [teams, setTeams] = useState<TeamListing[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState('');
  const [hasMoreNotifications, setHasMoreNotifications] = useState(false);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const notificationsRequest = useRef(0);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dataErrors, setDataErrors] = useState<Record<string, string>>({});

  useEffect(() => subscribeSavedContentChanges(({ kind, id, saved }) => {
    if (kind === 'post') setCommunityPosts((rows) => rows.map((post) => post.id === id ? { ...post, isSaved: saved } : post));
    if (kind === 'idea') setIdeas((rows) => rows.map((idea) => idea.id === id ? { ...idea, isBookmarked: saved } : idea));
    if (kind === 'service') setStudentServices((rows) => rows.map((service) => service.id === id ? { ...service, isSavedByViewer: saved } : service));
  }), []);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => () => {
    ownerVersion.current += 1;
    inFlightDataRequests.current.clear();
  }, []);

  const loadData = useCallback(async (force = false) => {
    const currentSession = sessionRef.current;
    if (!currentSession || !supabaseConfigured) {
      ownerVersion.current += 1;
      loadedData.current = { ownerId: null, keys: new Set() };
      inFlightDataRequests.current.clear();
      readyOwnerIdRef.current = null;
      setReadyOwnerId(null);
      notificationsRequest.current += 1;
      setDataErrors({});
      setStudents([]); setStudentServices([]); setIdeas([]); setTeams([]); setCommunityPosts([]); setConversations([]);
      setNotifications([]); setNotificationsError(''); setNotificationsLoading(false);
      setIsLoading(false); return;
    }
    const currentUserId = currentSession.user.id;
    if (currentUserId !== userId) return;
    if (loadedData.current.ownerId !== currentUserId) {
      ownerVersion.current += 1;
      loadedData.current = { ownerId: currentUserId, keys: new Set() };
      inFlightDataRequests.current.clear();
      readyOwnerIdRef.current = null;
      setReadyOwnerId(null);
      notificationsRequest.current += 1;
      setDataErrors({});
      setStudents([]); setStudentServices([]); setIdeas([]); setTeams([]); setCommunityPosts([]); setConversations([]);
      setNotifications([]); setNotificationsError(''); setNotificationsLoading(false);
    }
    const ownerRequestVersion = ownerVersion.current;
    const p = pathname.replace(/\/+$/, '') || '/';
    const at = (prefix: string) => p === prefix || p.startsWith(`${prefix}/`);
    const atAny = (...prefixes: string[]) => prefixes.some(at);
    const needs = new Set<string>();
    if (!isV2Enabled('V2_HOME_FEED') && atAny('/', '/index', '/(tabs)', '/(tabs)/index')) needs.add('posts');
    if (atAny('/profile', '/(tabs)/profile')) ['services', 'ideas', 'conversations'].forEach((key) => needs.add(key));
    if (at('/search')) ['students', 'ideas', 'teams', 'posts'].forEach((key) => needs.add(key));
    if (at('/ideahub')) needs.add('ideas');
    if (at('/teams')) needs.add('teams');
    if (atAny('/chat', '/messages', '/(tabs)/chat')) needs.add('conversations');

    const requests: { key: string; table: string; run: () => Promise<unknown> }[] = [
      ...(needs.has('students') ? [{ key: 'students', table: 'profiles', run: () => sharedContentService.students() }] : []),
      ...(needs.has('services') ? [{ key: 'services', table: 'services', run: () => studentServicesService.list() }] : []),
      ...(needs.has('ideas') ? [{ key: 'ideas', table: 'ideas', run: () => getIdeas({ limit: 30 }).then((result) => result.items.map(toAppIdea)) }] : []),
      ...(needs.has('teams') ? [{ key: 'teams', table: 'public.teams,public.profiles,studos_v2.team_members', run: () => sharedContentService.list<TeamListing>('teams') }] : []),
      ...(needs.has('posts') ? [{ key: 'posts', table: 'studos_v2.contents', run: () => postService.feed(1, 20).then((result) => result.posts) }] : []),
      ...(needs.has('conversations') ? [{ key: 'conversations', table: 'conversation_members,conversations,messages', run: () => dataService.getConversations() }] : []),
    ];
    const pendingRequests = requests.filter((request) => force || !loadedData.current.keys.has(request.key));
    const ownerHasData = readyOwnerIdRef.current === currentUserId;
    const shouldShowLoading = !ownerHasData || (!force && pendingRequests.some((request) => !loadedData.current.keys.has(request.key)));
    setIsLoading(shouldShowLoading);
    if (pendingRequests.length === 0) {
      readyOwnerIdRef.current = currentUserId;
      setReadyOwnerId(currentUserId);
      setIsLoading(false);
      return;
    }
    setDataErrors((current) => {
      const next = { ...current };
      pendingRequests.forEach((request) => { delete next[request.key]; });
      return next;
    });
    const runRequest = (request: typeof requests[number]) => {
      const pending = inFlightDataRequests.current.get(request.key);
      if (pending) return pending;
      const promise = Promise.resolve().then(request.run).finally(() => {
        if (inFlightDataRequests.current.get(request.key) === promise) inFlightDataRequests.current.delete(request.key);
      });
      inFlightDataRequests.current.set(request.key, promise);
      return promise;
    };
    const results = await Promise.allSettled(pendingRequests.map(runRequest));
    if (ownerRequestVersion !== ownerVersion.current || sessionRef.current?.user.id !== currentUserId) return;
    const errors: Record<string, string> = {};
    const loaded = new Map<string, unknown>();
    results.forEach((result, index) => {
      const request = pendingRequests[index];
      if (result.status === 'rejected') {
        const cause = result.reason as { code?: string; message?: string; details?: string | null; hint?: string | null };
        const code = cause?.code || 'unknown';
        errors[request.key] = cause?.message
          ? `${request.key} data is unavailable: ${cause.message}${cause.code ? ` (Supabase ${code})` : ''}`
          : `${request.key} data is unavailable (Supabase ${code}).`;
        if (__DEV__) console.warn('[Supabase query failed]', { feature: request.key, relation: request.table, code, message: cause?.message, details: cause?.details, hint: cause?.hint });
        return;
      }
      loadedData.current.keys.add(request.key);
      loaded.set(request.key, result.value);
      switch (request.key) {
        case 'students': setStudents(result.value as UserProfile[]); break;
        case 'services': setStudentServices(result.value as StudentService[]); break;
        case 'ideas': setIdeas(result.value as Idea[]); break;
        case 'teams': setTeams(result.value as TeamListing[]); break;
        case 'posts': setCommunityPosts(result.value as CommunityPost[]); break;
        case 'conversations': setConversations(result.value as ChatConversation[]); break;
      }
    });
    setDataErrors((current) => ({ ...current, ...errors }));
    const ownIdeas = (loaded.get('ideas') as Idea[] | undefined)?.filter((item) => item.creator.id === currentUserId).length;
    if (ownIdeas !== undefined) setUserState((current) => ({ ...(current.id === currentUserId ? current : authIdentityProfile(currentSession.user)), ideasCount: ownIdeas }));
    readyOwnerIdRef.current = currentUserId;
    setReadyOwnerId(currentUserId);
    setIsLoading(false);
  }, [userId, pathname]);

  const refreshAll = useCallback(async (updatedProfile?: UserProfile) => {
    await Promise.all([loadData(true), refreshProfileRouteState(updatedProfile)]);
  }, [loadData, refreshProfileRouteState]);

  useEffect(() => { const timer = setTimeout(() => { void loadData(); }, 0); return () => clearTimeout(timer); }, [loadData]);
  const inboxOwner = session?.user.id;
  useEffect(() => {
    if (!inboxOwner) return;
    let active = true;
    let version = 0;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      const request = ++version;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void chatService.conversations().then((rows) => {
          if (active && request === version) {
            setConversations(rows);
            setDataErrors(({ conversations: _previous, ...other }) => other);
          }
        }).catch(() => {
          if (active && request === version) setDataErrors((other) => ({ ...other, conversations: 'Messages could not be refreshed.' }));
        });
      }, 80);
    };
    refresh();
    const unsubscribe = chatService.subscribeInbox(inboxOwner, refresh);
    return () => { active = false; clearTimeout(timer); unsubscribe(); };
  }, [inboxOwner]);
  const refreshNotifications = useCallback(async () => {
    const requestId = ++notificationsRequest.current;
    setNotificationsLoading(true); setNotificationsError('');
    try {
      const page = await notificationService.list(0);
      if (requestId === notificationsRequest.current) { setNotifications(page.items); setHasMoreNotifications(page.hasMore); setNotificationUnreadCount(page.unreadCount); }
    } catch (error) {
      const cause = error as { code?: string; message?: string; details?: string | null; hint?: string | null };
      if (__DEV__) console.warn('[STUDOS notifications] Feed unavailable.', { code: cause?.code || 'unknown', message: cause?.message, details: cause?.details, hint: cause?.hint });
      if (requestId === notificationsRequest.current) setNotificationsError('Couldn’t load notifications. Please try again.');
    } finally { if (requestId === notificationsRequest.current) setNotificationsLoading(false); }
  }, []);
  const loadMoreNotifications = useCallback(async () => {
    if (!hasMoreNotifications || notificationsLoading) return;
    setNotificationsLoading(true);
    try {
      const page = await notificationService.list(notifications.length);
      setNotifications(rows => [...rows, ...page.items.filter(item => !rows.some(existing => existing.id === item.id))]);
      setHasMoreNotifications(page.hasMore);
      setNotificationUnreadCount(page.unreadCount);
    } catch (error) {
      const cause = error as { code?: string; message?: string };
      if (__DEV__) console.warn('[STUDOS notifications] Next page unavailable.', { code: cause.code, message: cause.message });
      setNotificationsError('Couldn’t load notifications. Please try again.');
    } finally { setNotificationsLoading(false); }
  }, [hasMoreNotifications, notifications.length, notificationsLoading]);
  useEffect(() => {
    if (!session?.user.id) return;
    return notificationService.subscribe(session.user.id, () => { void refreshNotifications(); });
  }, [session?.user.id, refreshNotifications]);
  useEffect(() => {
    notificationsRequest.current += 1;
    const timer = setTimeout(() => {
      if (!session?.user.id) { setNotifications([]); setNotificationsError(''); setNotificationsLoading(false); setHasMoreNotifications(false); setNotificationUnreadCount(0); return; }
      void refreshNotifications();
    }, 0);
    return () => clearTimeout(timer);
  }, [session?.user.id, refreshNotifications]);

  const updateProfile = async (updated: Partial<UserProfile>) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to edit your profile.');
    if (profileUpdateRequest.current) return profileUpdateRequest.current;
    const request = (async () => {
      const refreshed = await updateStudentProfile(session.user.id, updated, user, session.user);
      setUserState(refreshed);
      // AuthContext owns the canonical profile snapshot used by routing and all
      // profile consumers. Apply the database-confirmed profile immediately.
      await refreshProfileRouteState(refreshed);
      return refreshed;
    })();
    profileUpdateRequest.current = request;
    try { return await request; }
    finally { if (profileUpdateRequest.current === request) profileUpdateRequest.current = null; }
  };

  const toggleUpvoteIdea = async (id: string) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to vote on an idea.');
    const active = await toggleIdeaSpark(id, session.user.id);
    setIdeas((rows) => rows.map((idea) => idea.id === id ? { ...idea, isUpvoted: active, upvotes: Math.max(0, (idea.upvotes || 0) + (active ? 1 : -1)) } : idea));
  };

  const toggleBookmarkIdea = async (id: string) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to save ideas.');
    const active = await toggleIdeaSave(id, session.user.id);
    setIdeas((rows) => rows.map((idea) => idea.id === id ? { ...idea, isBookmarked: active } : idea));
  };
  const addIdeaComment = async (id: string, content: string) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to comment on ideas.');
    const saved = await addStudentIdeaComment(id, content);
    const comment = { id: saved.id, userId: saved.authorId, userName: saved.authorName, userAvatar: saved.avatarUrl || '', userRole: saved.branch || '', content: saved.body, createdAt: saved.createdAt, likes: 0 };
    setIdeas((rows) => rows.map((idea) => idea.id === id ? { ...idea, commentsCount: (idea.commentsCount || 0) + 1 } : idea));
    return comment;
  };

  const submitIdea = async (newIdea: Omit<Idea, 'id' | 'createdAt' | 'upvotes' | 'commentsCount' | 'creator'>) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to submit an idea.');
    const created = await createStudentIdea({
      title: newIdea.title, description: newIdea.problemStatement || newIdea.tagline,
      category: newIdea.category, ideaType: newIdea.ideaType, stage: newIdea.stage,
      tags: newIdea.tags, skillsNeeded: newIdea.requiredSkills, collaborationOpen: newIdea.collaborationOpen,
      problemStatement: newIdea.problemStatement, proposedSolution: newIdea.proposedSolution,
      targetAudience: newIdea.targetAudience, rolesNeeded: newIdea.rolesNeeded,
      visibility: newIdea.visibility === 'Private' ? 'private' : 'public',
      githubUrl: newIdea.resources?.find((item) => /github\.com/i.test(item.url))?.url,
      youtubeUrl: newIdea.resources?.find((item) => /youtube\.com|youtu\.be/i.test(item.url))?.url,
      links: newIdea.resources?.map((item) => item.url) || [],
    });
    const mapped = toAppIdea(created);
    if (mapped.visibility === 'Public') setIdeas((rows) => [mapped, ...rows.filter((idea) => idea.id !== mapped.id)]);
    return mapped;
  };

  const createTeam = async (newTeam: Omit<TeamListing, 'id' | 'createdAt' | 'applicantCount' | 'lead' | 'members'>) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to create a team.');
    const created = await sharedContentService.create<TeamListing>('teams', { ...newTeam, id: '', lead: { id: session.user.id, name: user.name, avatar: user.avatar, role: user.branch || 'Student', isLead: true }, members: [], applicantCount: 0, createdAt: new Date().toISOString() });
    if (user.openToTeams && created.visibility !== 'private') setTeams((rows) => [created, ...rows]);
    return created;
  };

  const applyToTeam = async (teamId: string, roleName: string, message = '') => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to apply to a team.');
    return sharedContentService.applyToTeam(teamId, roleName, message);
  };

  const respondToTeamApplication = async (teamId: string, applicantId: string, status: 'accepted' | 'declined') => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to manage team applications.');
    const team = teams.find((item) => item.id === teamId);
    const application = team?.applications?.find((item) => item.applicantId === applicantId);
    if (!team || team.lead.id !== session.user.id || !application) throw new Error('You cannot manage this team application.');
    await sharedContentService.respondToTeamApplication(teamId, applicantId, status, application.requestedRole || 'Member');
    setTeams((rows) => rows.map((item) => {
      if (item.id !== teamId) return item;
      const applications = (item.applications || []).map((entry) => entry.applicantId === applicantId ? { ...entry, status } : entry);
      const members = status === 'accepted' && !item.members.some((member) => member.id === applicantId)
        ? [...item.members, { id: applicantId, name: application.applicantName, avatar: application.applicantAvatar, role: application.requestedRole || 'Member' }]
        : item.members;
      return { ...item, applications, members };
    }));
  };


  const sendMessage = async (convId: string, text: string) => {
    await dataService.sendMessage(convId, text);
    const updatedConvs = await dataService.getConversations();
    setConversations(updatedConvs);
  };

  const markNotificationRead = async (id: string) => {
    const previous = notifications;
    const wasUnread = previous.some(item => item.id === id && !item.read);
    setNotifications((rows) => rows.map((item) => item.id === id ? { ...item, read: true } : item));
    if (wasUnread) setNotificationUnreadCount(count => Math.max(0, count - 1));
    try { await notificationService.markRead(id); }
    catch (error) { setNotifications(previous); if (wasUnread) setNotificationUnreadCount(count => count + 1); throw error; }
  };

  const markAllNotificationsRead = async () => {
    await notificationService.markAllRead();
    setNotifications((rows) => rows.map((item) => ({ ...item, read: true })));
    setNotificationUnreadCount(0);
  };

  const refreshCommunityPosts = async () => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to load community posts.');
    try {
      setCommunityPosts((await postService.feed(1, 20)).posts);
      setDataErrors((current) => { const next = { ...current }; delete next.posts; return next; });
    } catch (error) {
      const cause = error as { code?: string; message?: string };
      setDataErrors((current) => ({ ...current, posts: cause.message || `Community posts are unavailable (${cause.code || 'query error'}).` }));
      throw error;
    }
  };

  const addCommunityPost = async (newPost: Omit<CommunityPost, 'id' | 'createdAt' | 'createdAtTimestamp' | 'likesCount' | 'commentsCount' | 'author'>) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to create a post.');
    const created = await postService.create({ title: newPost.title || newPost.content.trim().slice(0, 80) || 'Post', content: newPost.content, type: newPost.type, category: newPost.category, tags: newPost.tags, visibility: newPost.visibility, links: newPost.links, attachments: newPost.attachments, mediaAssets: newPost.mediaAssets, metadata: { skills: newPost.type === 'project' ? undefined : newPost.skills, githubUrl: newPost.githubUrl, demoUrl: newPost.demoUrl, technologies: newPost.technologies, rolesNeeded: newPost.rolesNeeded, problemStatement: newPost.problemStatement, proposedSolution: newPost.proposedSolution, targetAudience: newPost.targetAudience, stage: newPost.stage, servicePricing: newPost.servicePricing, serviceAvailability: newPost.serviceAvailability, eventName: newPost.eventName, eventRoleNeeded: newPost.eventRoleNeeded, eventDate: newPost.eventDate, ...newPost.metadata } });
    if (created.visibility !== 'private') setCommunityPosts((rows) => [created, ...rows]); return created;
  };

  const editCommunityPost = async (id: string, patch: Partial<CommunityPost>) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to edit a community post.');
    const updated = await postService.update(id, { title: patch.title, content: patch.content, type: patch.type, category: patch.category, tags: patch.tags, links: patch.links, attachments: patch.attachments, visibility: patch.visibility, metadata: patch.metadata });
    setCommunityPosts((previous) => updated.visibility === 'private' ? previous.filter((post) => post.id !== id) : previous.some((post) => post.id === id) ? previous.map((post) => post.id === id ? updated : post) : [updated, ...previous]);
  };
  const deleteCommunityPost = async (id: string) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to delete a community post.');
    const result = await postService.remove(id);
    setCommunityPosts((previous) => previous.filter((post) => post.id !== id));
    return result.recoverable;
  };

  const toggleLikePost = async (id: string) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to like posts.');
    const isLiked = await postService.toggleLike(id);
    setCommunityPosts((rows) => rows.map((post) => post.id === id ? { ...post, isLiked, likesCount: Math.max(0, (post.likesCount || 0) + (isLiked ? 1 : -1)) } : post));
  };
  const toggleSavePost = async (id: string) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to save posts.');
    const isSaved = await postService.toggleSave(id); setCommunityPosts((rows) => rows.map((post) => post.id === id ? { ...post, isSaved } : post));
  };
  const addPostComment = async (postId: string, text: string) => {
    if (!session || !supabaseConfigured) throw new Error('Sign in to comment on posts.');
    return postService.addComment(postId, text);
  };

  const applyToCollaborate = async (postId: string, note: string, role?: string) => {
    if (session && supabaseConfigured && !postId.startsWith('post_')) return sharedContentService.applyToPost(postId, note, role);
    throw new Error('Collaboration requests are unavailable in the current database schema.');
  };

  const hasCurrentSessionData = Boolean(session && supabaseConfigured && readyOwnerId === session.user.id);
  const unreadNotifsCount = hasCurrentSessionData ? notificationUnreadCount : 0;
  const visibleUser = hasCurrentSessionData && user.id === session?.user.id
    ? user
    : session && supabaseConfigured
      ? authIdentityProfile(session.user)
      : { id: '', name: 'Not signed in', avatar: '', college: '', degree: '', gradYear: '', shortBio: '', skills: [], interests: [] };

  return (
    <AppContext.Provider
      value={{
        user: visibleUser,
        students: hasCurrentSessionData ? students : [],
        studentServices: hasCurrentSessionData ? studentServices : [],
        ideas: hasCurrentSessionData ? ideas : [],
        teams: hasCurrentSessionData ? teams : [],
        conversations: hasCurrentSessionData ? conversations : [],
        notifications: hasCurrentSessionData ? notifications : [],
        notificationsLoading: hasCurrentSessionData && notificationsLoading,
        notificationsError: hasCurrentSessionData ? notificationsError : '',
        refreshNotifications,
        loadMoreNotifications,
        hasMoreNotifications,
        unreadNotifsCount,
        isLoading: isLoading || Boolean(session && supabaseConfigured && !hasCurrentSessionData),
        dataErrors: hasCurrentSessionData ? (profileError ? { ...dataErrors, profile: profileError } : dataErrors) : {},
        communityPosts: hasCurrentSessionData ? communityPosts : [],
        refreshCommunityPosts,
        addCommunityPost,
        toggleLikePost,
        toggleSavePost,
        addPostComment,
        editCommunityPost,
        deleteCommunityPost,
        applyToCollaborate,
        refreshAll,
        updateProfile,
        toggleUpvoteIdea,
        toggleBookmarkIdea,
        addIdeaComment,
        submitIdea,
        createTeam,
        applyToTeam,
        respondToTeamApplication,
        sendMessage,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
