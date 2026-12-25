import type { RecordKind } from '@/services/v2/profile/v2ProfileManagementRepository';

type RouteDestination = { type: 'route'; pathname: string; params?: Record<string, string> };
type RecordDestination = { type: 'record'; kind: RecordKind; filter?: string };
type ActionDestination = { type: 'action'; action: 'security' | 'login-sessions' | 'change-email' | 'support' | 'sign-out' };

export const SETTINGS_DESTINATIONS = {
  editProfile: { type: 'route', pathname: '/(tabs)/profile', params: { edit: '1' } },
  personalInformation: { type: 'route', pathname: '/(tabs)/profile', params: { edit: '1' } },
  accountSecurity: { type: 'action', action: 'security' },
  changeEmail: { type: 'action', action: 'change-email' },
  changePassword: { type: 'route', pathname: '/forgot-password' },
  loginSessions: { type: 'action', action: 'login-sessions' },
  likedPosts: { type: 'record', kind: 'likes' },
  upvotedPosts: { type: 'record', kind: 'upvotes' },
  comments: { type: 'record', kind: 'comments' },
  pollVotes: { type: 'record', kind: 'poll-votes' },
  problemSolutions: { type: 'record', kind: 'solutions' },
  recentlyViewed: { type: 'record', kind: 'recent' },
  searchHistory: { type: 'record', kind: 'searches' },
  allActivity: { type: 'record', kind: 'activity' },
  allSavedItems: { type: 'record', kind: 'saved' },
  savedPosts: { type: 'record', kind: 'saved', filter: 'posts' },
  savedAiTools: { type: 'record', kind: 'saved', filter: 'tool' },
  savedStudyResources: { type: 'record', kind: 'saved', filter: 'resource' },
  collections: { type: 'record', kind: 'collections' },
  publishedPosts: { type: 'record', kind: 'published' },
  drafts: { type: 'record', kind: 'drafts' },
  archivedPosts: { type: 'record', kind: 'archived' },
  recentlyDeleted: { type: 'record', kind: 'deleted' },
  blockedAccounts: { type: 'record', kind: 'blocked' },
  followRequests: { type: 'route', pathname: '/profile/follow-requests' },
  mutedAccounts: { type: 'record', kind: 'muted' },
  hiddenPosts: { type: 'record', kind: 'hidden' },
  reportHistory: { type: 'record', kind: 'reports' },
  myTeams: { type: 'route', pathname: '/teams/mine' },
  collaborationRequests: { type: 'record', kind: 'collaborations' },
  toolkitReviews: { type: 'record', kind: 'tool-reviews' },
  toolSuggestions: { type: 'route', pathname: '/toolkit/submissions' },
  studyResourceContributions: { type: 'route', pathname: '/(tabs)/profile', params: { section: 'contributions', filter: 'My PDFs' } },
  serviceRequests: { type: 'record', kind: 'service-requests' },
  reportProblem: { type: 'action', action: 'support' },
  myReports: { type: 'record', kind: 'issue-reports' },
  logOut: { type: 'action', action: 'sign-out' },
} as const satisfies Record<string, RouteDestination | RecordDestination | ActionDestination>;

export type SettingsDestinationId = keyof typeof SETTINGS_DESTINATIONS;
