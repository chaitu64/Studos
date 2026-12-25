import type { Idea, StudentIdentity } from '../types/index';
import { resolveStudentIdentity } from './shared/profiles/studentIdentity';
import { formatStudentName } from '../utils/studentName';
import { requireSupabase } from './shared/supabase';
import { v2ReadRepository } from './v2/core/v2ReadRepository';
import { studentIdeaBookmarksService } from './studentIdeaBookmarksService';
import { v2IdeaHubRepository } from './v2/discovery/v2IdeaHubRepository';
import { V2ContentDraft, v2ContentWriteRepository } from './v2/content/v2ContentWriteRepository';
import { v2InteractionRepository } from './v2/interactions/v2InteractionRepository';
import { v2CollaborationRepository } from './v2/collaboration/v2CollaborationRepository';

const ideaDraft = new V2ContentDraft();

type IdeaAuthor = {
  id: string;
  identity: StudentIdentity;
  name: string;
  username?: string | null;
  avatarUrl: string | null;
  college: string | null;
  branch: string | null;
  studyYear: string | null;
};

export type StudentIdea = {
  id: string;
  /** Identifies the repository that produced this row for source-safe navigation. */
  source?: 'legacy' | 'v2';
  isOwn?: boolean;
  visibility: 'public' | 'private';
  author: IdeaAuthor;
  title: string;
  description: string;
  problemStatement: string;
  proposedSolution: string;
  targetAudience: string;
  category: string | null;
  ideaType: string | null;
  stage: string | null;
  tags: string[];
  skillsNeeded: string[];
  rolesNeeded: string[];
  collaborationOpen: boolean;
  githubUrl: string | null;
  youtubeUrl: string | null;
  links: string[];
  images: string[];
  createdAt: string;
  sparkCount: number | null;
  commentCount: number | null;
  collaboratorCount: number | null;
  isSparkedByViewer: boolean;
  isSavedByViewer: boolean;
  bookmarkAvailable: boolean;
  requestStatus: 'pending' | 'accepted' | 'rejected' | 'withdrawn' | null;
};

type IdeaComment = {
  id: string;
  ideaId: string;
  authorId: string;
  authorName: string;
  authorUsername: string | null;
  avatarUrl: string | null;
  branch: string | null;
  createdAt: string;
  body: string;
  isMine: boolean;
};

export type IdeaCollaborator = {
  id: string;
  name: string;
  avatarUrl: string | null;
  branch: string | null;
  skills: string[];
  role: string | null;
  joinedAt: string;
};

type IdeaLoadResult = {
  items: StudentIdea[];
  total: number;
  hasMore: boolean;
  nextCursor?: { publishedAt: string; id: string } | null;
  interactionErrors: string[];
};

type IdeaPaginationOptions = {
  offset?: number;
  limit?: number;
  search?: string;
  category?: string;
  skill?: string;
  collaborationOpen?: boolean;
  institutionId?: string;
  cursor?: { publishedAt: string; id: string } | null;
  authorId?: string;
  ideaIds?: string[];
};

type NewStudentIdea = {
  title: string; description: string; category?: string; ideaType?: string; stage?: string;
  tags?: string[]; skillsNeeded?: string[]; collaborationOpen?: boolean; githubUrl?: string;
  youtubeUrl?: string; problemStatement?: string; proposedSolution?: string;
  targetAudience?: string; rolesNeeded?: string[]; links?: string[]; visibility?: 'public' | 'private';
  mediaAssets?: import('expo-image-picker').ImagePickerAsset[];
};

export const toAppIdea = (idea: StudentIdea): Idea => ({
  id: idea.id,
  source: idea.source,
  title: idea.title,
  tagline: idea.ideaType ? `${idea.ideaType} · ${idea.category || 'Idea'}` : idea.category || '',
  problemStatement: idea.problemStatement || idea.description,
  proposedSolution: idea.proposedSolution,
  targetAudience: idea.targetAudience,
  category: idea.category || 'Other',
  ideaType: idea.ideaType || undefined,
  stage: idea.stage || 'Concept',
  visibility: idea.visibility === 'private' ? 'Private' : 'Public',
  requiredSkills: idea.skillsNeeded,
  rolesNeeded: idea.rolesNeeded,
  roadmap: [],
  teamSizeNeeded: Math.max(1, idea.collaboratorCount || 1),
  currentTeamSize: Math.max(1, idea.collaboratorCount || 1),
  tags: idea.tags,
  upvotes: idea.sparkCount || 0,
  commentsCount: idea.commentCount || 0,
  createdAt: idea.createdAt,
  isUpvoted: idea.isSparkedByViewer,
  isBookmarked: idea.isSavedByViewer,
  bookmarkAvailable: idea.bookmarkAvailable,
  collaborationOpen: idea.collaborationOpen,
  resources: [
    ...(validWebUrl(idea.githubUrl) ? [{ label: 'GitHub repository', url: idea.githubUrl! }] : []),
    ...(validWebUrl(idea.youtubeUrl) ? [{ label: 'YouTube video', url: idea.youtubeUrl! }] : []),
    ...idea.links.filter(validWebUrl).map((url) => ({ label: 'Related link', url })),
  ],
  images: idea.images,
  creator: {
    id: idea.author.id,
    name: idea.author.name,
    avatar: idea.author.avatarUrl || '',
    college: idea.author.college || '',
    role: idea.author.branch || '',
    studyYear: idea.author.studyYear ? `Year ${idea.author.studyYear}` : undefined,
    identity: resolveStudentIdentity('auth', idea.author.id),
  },
});

function validWebUrl(value: string | null): boolean {
  if (!value) return false;
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:'; }
  catch { return false; }
}

export async function getSavedIdeaIds(_userId?: string | null): Promise<string[]> { return studentIdeaBookmarksService.allSavedIds(); }

export async function getIdeas(options: IdeaPaginationOptions = {}): Promise<IdeaLoadResult> {
  return v2IdeaHubRepository.page(options);
}

export async function getIdeaById(id: string, _source?: 'legacy' | 'v2'): Promise<StudentIdea | null> {
  return v2IdeaHubRepository.detail(id);
}

export async function createStudentIdea(input: NewStudentIdea): Promise<StudentIdea> {
  const id = await ideaDraft.submit({ kind: 'idea', title: input.title, description: input.description, visibility: input.visibility || 'public',
    details: { problem_statement: input.problemStatement || null, proposed_solution: input.proposedSolution || null, target_audience: input.targetAudience || null, stage: input.stage || 'concept', collaboration_open: input.collaborationOpen ?? true },
    tags: input.tags, skills: input.skillsNeeded, skillRelationship: 'required', links: input.links, mediaAssets: input.mediaAssets });
  const created = await v2IdeaHubRepository.detail(id);
  if (!created) throw new Error('Idea publication was confirmed, but the V2 detail is not visible. Refresh before retrying.');
  return created;
}

export async function updateStudentIdea(id: string, input: NewStudentIdea): Promise<StudentIdea> {
  if (input.tags?.length || input.skillsNeeded?.length || input.rolesNeeded?.length || input.githubUrl || input.youtubeUrl || input.links?.length) throw new Error('Editing V2 idea metadata requires an approved contract.');
  await v2ContentWriteRepository.editContent(id, input.title, input.description);
  const updated = await v2IdeaHubRepository.detail(id);
  if (!updated) throw new Error('Updated V2 idea is unavailable.');
  return updated;
}

export async function toggleIdeaSpark(id: string, _userId?: string): Promise<boolean> {
  const state = await v2InteractionRepository.reactionState([id]);
  return v2InteractionRepository.setReaction(id, !state.get(id));
}
export async function toggleIdeaSave(id: string, _userId?: string): Promise<boolean> { return studentIdeaBookmarksService.toggle(id); }

export async function getIdeaComments(id: string): Promise<IdeaComment[]> {
  const db = requireSupabase();
  const rows = await v2InteractionRepository.comments(id, { limit: 100 });
  const authors = [...new Set(rows.map((row) => row.author_id))];
  const [{ data: profiles, error }, { data: { user } }] = await Promise.all([
    authors.length ? v2ReadRepository.schema().from('profiles').select('auth_user_id,first_name,middle_name,last_name,username,avatar_url,branch').in('auth_user_id', authors) : Promise.resolve({ data: [], error: null }),
    db.auth.getUser(),
  ]);
  if (error) throw error;
  const byId = new Map((profiles || []).map((row) => [row.auth_user_id, row]));
  return rows.map((row) => { const profile = byId.get(row.author_id); return { id: row.id, ideaId: id, authorId: row.author_id, authorName: formatStudentName(profile), authorUsername: profile?.username || null, avatarUrl: profile?.avatar_url || null, branch: profile?.branch || null, createdAt: row.created_at, body: row.body, isMine: row.author_id === user?.id }; });
}
export async function addIdeaComment(id: string, content: string): Promise<IdeaComment> {
  const commentId = await v2InteractionRepository.createComment(id, content);
  const row = await v2InteractionRepository.comment(commentId);
  if (!row) throw new Error('Comment was saved but is unavailable.');
  const { data: profile, error } = await v2ReadRepository.schema().from('profiles').select('first_name,middle_name,last_name,username,avatar_url,branch').eq('auth_user_id', row.author_id).maybeSingle();
  if (error) throw error;
  return { id: row.id, ideaId: id, authorId: row.author_id, authorName: formatStudentName(profile), authorUsername: profile?.username || null, avatarUrl: profile?.avatar_url || null, branch: profile?.branch || null, createdAt: row.created_at, body: row.body, isMine: true };
}
export async function deleteIdeaComment(commentId: string): Promise<void> { await v2InteractionRepository.removeComment(commentId); }
export async function requestIdeaCollaboration(id: string, message: string): Promise<string> { return v2CollaborationRepository.submit({ source: 'v2', id, contentType: 'idea' }, null, message); }
export async function getIdeaCollaborators(id: string): Promise<IdeaCollaborator[]> {
  const rows = await v2CollaborationRepository.confirmedCollaborators({ source: 'v2', id, contentType: 'idea' });
  if (!rows.length) return [];
  const { data, error } = await v2ReadRepository.schema().from('profiles').select('auth_user_id,username,first_name,middle_name,last_name,avatar_url,branch').in('auth_user_id', rows.map((row) => row.userId));
  if (error) throw error;
  const profiles = new Map((data || []).map((row) => [row.auth_user_id, row]));
  return rows.flatMap((row) => { const profile = profiles.get(row.userId); return profile ? [{ id: row.userId, name: formatStudentName(profile), avatarUrl: profile.avatar_url || null, branch: profile.branch || null, skills: [], role: row.role, joinedAt: row.joinedAt || '' }] : []; });
}

