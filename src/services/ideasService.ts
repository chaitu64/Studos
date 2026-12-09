import type { Idea, StudentIdentity } from '../types';
import { resolveStudentIdentity } from './studentIdentity';
import { formatStudentName } from '../utils/studentName';
import { requireSupabase } from './supabase';
import { studentIdeaBookmarksService } from './studentIdeaBookmarksService';

export type IdeaAuthor = {
  id: string;
  identity: StudentIdentity;
  name: string;
  avatarUrl: string | null;
  college: string | null;
  branch: string | null;
  studyYear: string | null;
};

export type StudentIdea = {
  id: string;
  visibility: 'public' | 'private';
  author: IdeaAuthor;
  title: string;
  tagline?: string;
  teamSizeNeeded?: number;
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
  createdAt: string;
  sparkCount: number | null;
  commentCount: number | null;
  collaboratorCount: number | null;
  isSparkedByViewer: boolean;
  isSavedByViewer: boolean;
  bookmarkAvailable: boolean;
  requestStatus: 'pending' | 'accepted' | 'rejected' | null;
};

export type IdeaComment = {
  id: string;
  ideaId: string;
  authorId: string;
  authorName: string;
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

export type IdeaLoadResult = {
  items: StudentIdea[];
  total: number;
  hasMore: boolean;
  interactionErrors: string[];
};

export type IdeaPaginationOptions = {
  offset?: number;
  limit?: number;
  search?: string;
  category?: string;
  authorId?: string;
  ideaIds?: string[];
};

export type NewStudentIdea = {
  title: string; description: string; tagline?: string; teamSizeNeeded?: number; category?: string; ideaType?: string; stage?: string;
  tags?: string[]; skillsNeeded?: string[]; collaborationOpen?: boolean; githubUrl?: string;
  youtubeUrl?: string; problemStatement?: string; proposedSolution?: string;
  targetAudience?: string; rolesNeeded?: string[]; links?: string[]; visibility?: 'public' | 'private';
};

export const toAppIdea = (idea: StudentIdea): Idea => ({
  id: idea.id,
  title: idea.title,
  tagline: idea.tagline?.trim() || (idea.ideaType ? `${idea.ideaType} · ${idea.category || 'Idea'}` : idea.category || ''),
  problemStatement: idea.problemStatement || idea.description,
  proposedSolution: idea.proposedSolution,
  targetAudience: idea.targetAudience,
  category: (idea.category || 'Other') as Idea['category'],
  ideaType: idea.ideaType || undefined,
  stage: (idea.stage || 'Concept') as Idea['stage'],
  visibility: idea.visibility === 'private' ? 'Private' : 'Public',
  requiredSkills: idea.skillsNeeded,
  rolesNeeded: idea.rolesNeeded as Idea['rolesNeeded'],
  roadmap: [],
  teamSizeNeeded: idea.teamSizeNeeded ?? Math.max(1, idea.collaboratorCount || 1),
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

// The direct table query keeps the author UUID in the Auth ID namespace.
const IDEA_FIELDS = 'id,author_id,title,description,problem_statement,proposed_solution,target_audience,roles_needed,links,category,idea_type,stage,tags,skills_needed,collaboration_open,visibility,created_at,github_url,youtube_url,payload';
const BASE_FIELDS = IDEA_FIELDS;
const authorIdOf = (row: any): string => typeof row?.author_id === 'string' ? row.author_id : '';

const normalizeStrings = (value: unknown): string[] => Array.isArray(value)
  ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
  : typeof value === 'string' ? value.split(/[\s,]+/).filter(Boolean) : [];

const countMap = (rows: any[] | null | undefined) => {
  const result = new Map<string, number>();
  for (const row of rows || []) result.set(row.idea_id, (result.get(row.idea_id) || 0) + 1);
  return result;
};

async function fetchAll(build: (from: number, to: number) => any) {
  const rows: any[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await build(from, from + 499);
    if (error) return { data: null as any[] | null, error };
    rows.push(...(data || []));
    if (!data || data.length < 500) return { data: rows, error: null };
  }
}

function report(feature: string, relation: string, error: { code?: string; message?: string; details?: string | null; hint?: string | null }) {
  if (__DEV__) console.warn('[Supabase query failed]', { feature, relation, code: error.code || 'unknown', message: error.message, details: error.details, hint: error.hint });
}

function throwQuery(feature: string, relation: string, error: { code?: string }) {
  report(feature, relation, error);
  throw error;
}

async function currentUserId(expected?: string) {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) return null;
  if (expected && expected !== user.id) throw new Error('The requested interaction user does not match the signed-in account.');
  return user.id;
}

export async function getSavedIdeaIds(userId?: string | null): Promise<string[]> {
  const current = await currentUserId(userId || undefined);
  return current ? studentIdeaBookmarksService.allSavedIds() : [];
}

async function readAuthors(authorIds: string[]) {
  const db = requireSupabase();
  const ids = [...new Set(authorIds.filter(Boolean))];
  if (!ids.length) return new Map<string, any>();
  const { data, error } = await db.from('profiles')
    .select('id:auth_user_id,first_name,middle_name,last_name,college,degree,branch,study_year,avatar_url,skills,interests,github_url,portfolio_url')
    .in('auth_user_id', ids);
  if (error) throwQuery('read student idea authors', 'profiles', error);
  const authors = new Map<string, any>((data || []).map((row: any) => [row.id, row]));
  const missing = ids.filter((id) => !authors.has(id));
  if (missing.length) throw new Error(`Could not read ${missing.length} student idea author profile(s) from profiles. Check SELECT grants and RLS.`);
  return authors;
}

function mapAuthor(id: string, row: any): IdeaAuthor {
  return {
    id,
    identity: { type: 'real', id },
    name: formatStudentName(row),
    avatarUrl: row?.avatar_url || null,
    college: row?.college || null,
    branch: row?.branch || null,
    studyYear: row?.study_year == null ? null : String(row.study_year),
  };
}

async function loadInteractionMaps(ideaIds: string[], userId: string | null) {
  const db = requireSupabase();
  const [
    liveSparksPrimary,
    liveCommentsPrimary,
    liveCollaboratorsPrimary,
    liveRequestsPrimary,
    savedResult,
  ] = await Promise.all([
    fetchAll((from, to) => db.from('idea_sparks').select('idea_id,user_id').in('idea_id', ideaIds).range(from, to)),
    fetchAll((from, to) => db.from('idea_comments').select('idea_id').in('idea_id', ideaIds).range(from, to)),
    fetchAll((from, to) => db.from('idea_collaborators').select('idea_id,user_id,joined_at').in('idea_id', ideaIds).range(from, to)),
    userId ? fetchAll((from, to) => db.from('idea_requests').select('idea_id,status,created_at').eq('user_id', userId).in('idea_id', ideaIds).order('created_at', { ascending: false }).range(from, to)) : Promise.resolve({ data: [], error: null }),
    studentIdeaBookmarksService.savedIds(ideaIds),
  ]);

  const liveSparks = liveSparksPrimary;
  const liveComments = liveCommentsPrimary;
  const liveCollaborators = liveCollaboratorsPrimary;
  const liveRequests = liveRequestsPrimary;

  const errors = new Set<string>();
  for (const [relation, result] of [
    ['idea_sparks', liveSparks], ['idea_comments', liveComments],
    ['idea_collaborators', liveCollaborators],
    ...(userId ? [['idea_requests', liveRequests]] as const : []),
  ] as const) {
    if (result.error) { report('read idea interactions', relation, result.error); errors.add(relation); }
  }
  const sparked = new Set((liveSparks.data || []).filter((row: any) => row.user_id === userId).map((row: any) => row.idea_id));
  const requestStatus = new Map<string, StudentIdea['requestStatus']>();
  for (const request of liveRequests.data || []) {
    if (!requestStatus.has(request.idea_id)) requestStatus.set(request.idea_id, request.status);
  }

  return {
    errors,
    liveSparks: liveSparks.error ? null : countMap(liveSparks.data),
    liveComments: liveComments.error ? null : countMap(liveComments.data),
    liveCollaborators: liveCollaborators.error ? null : countMap(liveCollaborators.data),
    sparked,
    saved: savedResult.ids,
    bookmarkAvailable: savedResult.available,
    requestStatus,
  };
}

function makeIdea(row: any, authors: Map<string, any>, stats: Awaited<ReturnType<typeof loadInteractionMaps>>): StudentIdea {
  const authorId = authorIdOf(row);
  const payload = row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload) ? row.payload : {};
  const storedTeamSize = Number(payload.teamSizeNeeded);
  const countFor = (viewVal: unknown, liveCount: number | null) => {
    const viewCount = viewVal != null && Number.isFinite(Number(viewVal)) ? Number(viewVal) : null;
    if (viewCount !== null) return viewCount;
    return liveCount;
  };

  return {
    id: String(row.id),
    visibility: row.visibility === 'private' ? 'private' : 'public',
    author: mapAuthor(authorId, authors.get(authorId)),
    title: String(row.title || ''),
    tagline: typeof payload.tagline === 'string' ? payload.tagline : undefined,
    teamSizeNeeded: Number.isInteger(storedTeamSize) && storedTeamSize >= 2 && storedTeamSize <= 6 ? storedTeamSize : undefined,
    description: String(row.description || ''),
    problemStatement: String(row.problem_statement || ''),
    proposedSolution: String(row.proposed_solution || ''),
    targetAudience: String(row.target_audience || ''),
    category: row.category || null,
    ideaType: row.idea_type || null,
    stage: row.stage || null,
    tags: normalizeStrings(row.tags),
    skillsNeeded: normalizeStrings(row.skills_needed),
    rolesNeeded: normalizeStrings(row.roles_needed),
    collaborationOpen: Boolean(row.collaboration_open),
    githubUrl: typeof row.github_url === 'string' ? row.github_url : null,
    youtubeUrl: typeof row.youtube_url === 'string' ? row.youtube_url : null,
    links: normalizeStrings(row.links),
    createdAt: row.created_at || new Date().toISOString(),
    sparkCount: countFor(row.spark_count, stats.liveSparks ? stats.liveSparks.get(row.id) || 0 : null),
    commentCount: countFor(row.comment_count, stats.liveComments ? stats.liveComments.get(row.id) || 0 : null),
    collaboratorCount: countFor(row.collaborator_count, stats.liveCollaborators ? stats.liveCollaborators.get(row.id) || 0 : null),
    isSparkedByViewer: stats.sparked.has(row.id),
    isSavedByViewer: stats.saved.has(row.id),
    bookmarkAvailable: stats.bookmarkAvailable,
    requestStatus: stats.requestStatus.get(row.id) || null,
  };
}

export async function getIdeas(options: IdeaPaginationOptions = {}): Promise<IdeaLoadResult> {
  const db = requireSupabase();
  const userId = await currentUserId();
  const offset = Math.max(0, options.offset || 0);
  const limit = Math.min(Math.max(options.limit || 8, 1), 100);

  let query = db.from('ideas').select(IDEA_FIELDS, { count: 'exact' }).order('created_at', { ascending: false });
  query = query.not('author_id', 'is', null);
  if (options.authorId !== userId) query = query.eq('visibility', 'public');
  if (options.authorId) query = query.eq('author_id', options.authorId);
  if (options.ideaIds) {
    if (!options.ideaIds.length) return { items: [], total: 0, hasMore: false, interactionErrors: [] };
    query = query.in('id', options.ideaIds);
  }
  if (options.category && options.category.toLowerCase() !== 'all') query = query.eq('category', options.category);
  if (options.search?.trim()) {
    const search = options.search.trim().replace(/[%,()]/g, ' ');
    query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
  }
  const { data, count, error } = await query.range(offset, offset + limit - 1);
  if (error) throwQuery('load Student Idea Hub', 'ideas', error);
  const rows = data || [];
  const total = count ?? rows.length;

  if (!rows.length) {
    return { items: [], total: 0, hasMore: false, interactionErrors: [] };
  }

  const authors = await readAuthors(rows.map(authorIdOf).filter(Boolean));
  const stats = await loadInteractionMaps(rows.map((row: any) => row.id), userId);

  const items = rows.map((row: any) => makeIdea(row, authors, stats));
  const hasMore = offset + items.length < total;

  return { items, total, hasMore, interactionErrors: [...stats.errors] };
}

export async function getIdeaById(id: string): Promise<StudentIdea | null> {
  const db = requireSupabase();
  const userId = await currentUserId();

  const { data, error } = await db.from('ideas').select(BASE_FIELDS).eq('id', id).not('author_id', 'is', null).maybeSingle();
  if (error) throwQuery('load student idea details', 'ideas', error);
  if (!data) return null;
  const authors = await readAuthors([authorIdOf(data)]);
  const stats = await loadInteractionMaps([data.id], userId);
  return makeIdea(data, authors, stats);
}

export async function createStudentIdea(input: NewStudentIdea): Promise<StudentIdea> {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to publish an idea.');
  const title = input.title.trim(); const description = input.description.trim();
  if (title.length < 5 || title.length > 180) throw new Error('Idea titles must be 5 to 180 characters.');
  if (description.length < 20 || description.length > 6000) throw new Error('Add an idea description of at least 20 characters.');
  if (input.teamSizeNeeded !== undefined && (!Number.isInteger(input.teamSizeNeeded) || input.teamSizeNeeded < 2 || input.teamSizeNeeded > 6)) {
    throw new Error('Team size must be between 2 and 6.');
  }
  const links = (input.links || []).map((value) => value.trim()).filter(Boolean);
  for (const value of links) { try { const url = new URL(value); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); } catch { throw new Error('Idea links must be valid HTTP or HTTPS URLs.'); } }
  const { data, error } = await db.from('ideas').insert({
    author_id: user.id, title, description,
    problem_statement: input.problemStatement?.trim() || '', proposed_solution: input.proposedSolution?.trim() || '',
    target_audience: input.targetAudience?.trim() || '', category: input.category || null,
    idea_type: input.ideaType || 'Software', stage: input.stage || 'Concept',
    tags: input.tags || [], skills_needed: input.skillsNeeded || [], roles_needed: input.rolesNeeded || [],
    collaboration_open: input.collaborationOpen ?? true, github_url: input.githubUrl || null,
    youtube_url: input.youtubeUrl || null, links, visibility: input.visibility || 'public',
    payload: {
      ...(input.tagline?.trim() ? { tagline: input.tagline.trim() } : {}),
      ...(input.teamSizeNeeded !== undefined ? { teamSizeNeeded: input.teamSizeNeeded } : {}),
    },
  }).select(IDEA_FIELDS).single();
  if (error) throw error;
  const authors = await readAuthors([user.id]);
  const stats = await loadInteractionMaps([data.id], user.id);
  return makeIdea(data, authors, stats);
}

export async function updateStudentIdea(id: string, input: NewStudentIdea): Promise<StudentIdea> {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to edit an idea.');
  const title = input.title.trim();
  const description = input.description.trim();
  if (title.length < 5 || title.length > 180) throw new Error('Idea titles must be 5 to 180 characters.');
  if (description.length < 20 || description.length > 6000) throw new Error('Add an idea description of at least 20 characters.');
  const links = (input.links || []).map((value) => value.trim()).filter(Boolean);
  for (const value of links) {
    try { const url = new URL(value); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); }
    catch { throw new Error('Idea links must be valid HTTP or HTTPS URLs.'); }
  }
  const { data, error } = await db.from('ideas').update({
    title, description,
    problem_statement: input.problemStatement?.trim() || '', proposed_solution: input.proposedSolution?.trim() || '',
    target_audience: input.targetAudience?.trim() || '', category: input.category || null,
    idea_type: input.ideaType || 'Software', stage: input.stage || 'Concept',
    tags: input.tags || [], skills_needed: input.skillsNeeded || [], roles_needed: input.rolesNeeded || [],
    collaboration_open: input.collaborationOpen ?? true, github_url: input.githubUrl || null,
    youtube_url: input.youtubeUrl || null, links, visibility: input.visibility || 'public',
  }).eq('id', id).eq('author_id', user.id).select(IDEA_FIELDS).maybeSingle();
  if (error) throwQuery('update student idea', 'ideas', error);
  if (!data) throw new Error('This idea could not be updated. You may not own it.');
  const authors = await readAuthors([user.id]);
  const stats = await loadInteractionMaps([data.id], user.id);
  return makeIdea(data, authors, stats);
}

export async function deleteStudentIdea(id: string): Promise<void> {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to delete an idea.');
  const { data, error } = await db.from('ideas').delete().eq('id', id).eq('author_id', user.id).select('id');
  if (error) throwQuery('delete student idea', 'ideas', error);
  if (!data?.length) throw new Error('This idea could not be deleted. You may not own it.');
}

export async function toggleIdeaSpark(id: string, userId?: string): Promise<boolean> {
  const authId = await currentUserId(userId);
  if (!authId) throw new Error('Sign in to Spark an idea.');
  const db = requireSupabase();

  const { data, error } = await db.from('idea_sparks').select('idea_id').eq('idea_id', id).eq('user_id', authId).maybeSingle();
  if (error) throwQuery('read Spark before toggle', 'idea_sparks', error);
  const result = data
    ? await db.from('idea_sparks').delete().eq('idea_id', id).eq('user_id', authId)
    : await db.from('idea_sparks').upsert({ idea_id: id, user_id: authId }, { onConflict: 'idea_id,user_id', ignoreDuplicates: true });
  if (result.error) throwQuery('persist student idea Spark', 'idea_sparks', result.error);
  return !data;
}

export async function toggleIdeaSave(id: string, userId?: string): Promise<boolean> {
  const authId = await currentUserId(userId);
  if (!authId) throw new Error('Sign in to save an idea.');
  return studentIdeaBookmarksService.toggle(id);
}

export async function getIdeaComments(id: string): Promise<IdeaComment[]> {
  const db = requireSupabase();
  const userId = await currentUserId();

  const { data, error } = await fetchAll((from, to) => db.from('idea_comments').select('id,idea_id,user_id,body,created_at').eq('idea_id', id).order('created_at', { ascending: true }).range(from, to));
  if (error) throwQuery('load idea comments', 'idea_comments', error);
  const ids = [...new Set((data || []).map((row: any) => row.user_id).filter(Boolean))];
  const profiles = ids.length ? await db.from('profiles').select('id:auth_user_id,first_name,middle_name,last_name,branch,avatar_url').in('auth_user_id', ids) : { data: [], error: null };
  if (profiles.error) throwQuery('resolve idea comment authors', 'profiles', profiles.error);
  const byId = new Map((profiles.data || []).map((row: any) => [row.id, row]));
  return (data || []).map((row: any) => {
    const profile: any = byId.get(row.user_id) || {};
    return { id: row.id, ideaId: row.idea_id, authorId: row.user_id, authorName: formatStudentName(profile), avatarUrl: profile.avatar_url || null, branch: profile.branch || null, createdAt: row.created_at, body: row.body, isMine: row.user_id === userId };
  });
}

export async function addIdeaComment(id: string, content: string): Promise<IdeaComment> {
  const authId = await currentUserId();
  if (!authId) throw new Error('Sign in to comment on an idea.');
  const db = requireSupabase();

  const insertRes = await db.from('idea_comments')
    .insert({ idea_id: id, user_id: authId, body: content.trim() })
    .select('id,idea_id,user_id,body,created_at')
    .single();
  if (insertRes.error) throwQuery('insert student idea comment', 'idea_comments', insertRes.error);
  const data = insertRes.data!;

  const { data: profile } = await db.from('profiles').select('first_name,middle_name,last_name,branch,avatar_url').eq('auth_user_id', authId).maybeSingle();

  return {
    id: data.id,
    ideaId: data.idea_id,
    authorId: authId,
    authorName: formatStudentName(profile),
    avatarUrl: profile?.avatar_url || null,
    branch: profile?.branch || null,
    createdAt: data.created_at,
    body: data.body,
    isMine: true,
  };
}

export async function deleteIdeaComment(commentId: string): Promise<void> {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to delete your comment.');
  const { data, error } = await db.from('idea_comments').delete().eq('id', commentId).eq('user_id', user.id).select('id');
  if (error) throwQuery('delete student idea comment', 'idea_comments', error);
  if (!data?.length) throw new Error('Comment could not be deleted. You may not own it.');
}

export async function requestIdeaCollaboration(id: string, message: string): Promise<any> {
  const userId = await currentUserId();
  if (!userId) throw new Error('Sign in to request collaboration.');
  const db = requireSupabase();

  const { data: existing, error: existingError } = await db.from('idea_requests').select('id,status').eq('idea_id', id).eq('user_id', userId).eq('status', 'pending').maybeSingle();
  if (existingError) throwQuery('check duplicate collaboration request', 'idea_requests', existingError);
  if (existing) throw new Error('You already have a pending request for this idea.');

  const insertRes = await db.from('idea_requests').insert({ idea_id: id, user_id: userId, message: message.trim(), status: 'pending' }).select('id,status,created_at').single();
  if (insertRes.error?.code === '23505') throw new Error('You already have a pending request for this idea.');
  if (insertRes.error) throwQuery('submit collaboration request', 'idea_requests', insertRes.error);

  return insertRes.data;
}

export async function getIdeaCollaborators(id: string): Promise<IdeaCollaborator[]> {
  const db = requireSupabase();
  const liveResult = await fetchAll((from, to) => db.from('idea_collaborators').select('idea_id,user_id,joined_at').eq('idea_id', id).range(from, to));
  if (liveResult.error) throwQuery('load accepted collaborators', 'idea_collaborators', liveResult.error);
  const liveIds = [...new Set((liveResult.data || []).map((row: any) => row.user_id).filter(Boolean))];
  const profiles = liveIds.length
    ? await db.from('profiles').select('id:auth_user_id,first_name,middle_name,last_name,branch,skills,avatar_url').in('auth_user_id', liveIds)
    : { data: [], error: null };
  if (profiles.error) throwQuery('resolve idea collaborators', 'profiles', profiles.error);
  const liveMap = new Map((profiles.data || []).map((row: any) => [row.id, row]));
  return (liveResult.data || []).map((row: any) => {
      const profile: any = liveMap.get(row.user_id) || {};
      return {
        id: row.user_id,
        name: formatStudentName(profile),
        avatarUrl: profile.avatar_url || null,
        branch: profile.branch || null,
        skills: normalizeStrings(profile.skills),
        role: null,
        joinedAt: row.joined_at || '',
      };
    });
}

