import type { Tables } from '../../../../report/database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { requireV2WriteAuthority } from '../core/v2WriteAuthority';

type Content = Tables<{ schema: 'studos_v2' }, 'contents'>;
type ContentKind = Content['content_type'];
export type V2Comment = Tables<{ schema: 'studos_v2' }, 'comments'>;
export type V2PollOption = Tables<{ schema: 'studos_v2' }, 'poll_options'>;
export type V2PollResult = { option_id: string; option_text: string; position: number; vote_count: number };
export type V2ProblemSolution = Tables<{ schema: 'studos_v2' }, 'problem_solutions'>;
export type V2SavedContent = { id: string; createdAt: string; authorId: string; kind: ContentKind; title: string; description: string; visibility: Content['visibility'] };
export type V2ReactionLabel = 'like' | 'spark' | 'upvote';
export type V2Engagement = { content_id: string; reaction_count: number; comment_count: number; reaction_breakdown: unknown };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(value: string, label = 'V2 content ID') {
  if (!uuid.test(value)) throw new Error(`Invalid ${label}.`);
}
function assertWritesEnabled() {
  requireV2WriteAuthority('interaction');
}
async function authenticatedUser() {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to use V2 interactions.');
  return user;
}
function chunk<T>(values: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < values.length; i += size) result.push(values.slice(i, i + size));
  return result;
}

export const v2InteractionRepository = {
  async engagement(contentIds: string[]): Promise<V2Engagement[]> {
    const ids = [...new Set(contentIds)];
    ids.forEach((value) => id(value));
    await authenticatedUser();
    const rows: V2Engagement[] = [];
    for (const batch of chunk(ids, 20)) {
      const { data, error } = await v2ReadRepository.schema().rpc('get_content_engagement', { p_content_ids: batch });
      if (error) throw error;
      rows.push(...(data || []));
    }
    return rows;
  },
  /** Existing set_reaction signature has no reaction type argument. */
  async setReaction(contentId: string, enabled: boolean) {
    id(contentId); assertWritesEnabled(); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('set_reaction', { p_content_id: contentId, p_enabled: enabled });
    if (error) throw error;
    return Boolean(data);
  },
  async setBookmark(contentId: string, enabled: boolean) {
    id(contentId); assertWritesEnabled(); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('set_bookmark', { p_content_id: contentId, p_enabled: enabled });
    if (error) throw error;
    return Boolean(data);
  },
  async reactionState(contentIds: string[]) {
    await authenticatedUser();
    const result = new Map<string, boolean>();
    for (const batch of chunk([...new Set(contentIds)], 200)) {
      batch.forEach((value) => id(value));
      if (!batch.length) continue;
      const { data: { user } } = await requireSupabase().auth.getUser();
      if (!user) throw new Error('Sign in to read V2 reactions.');
      const { data, error } = await v2ReadRepository.schema().from('reactions').select('content_id').eq('user_id', user.id).in('content_id', batch);
      if (error) throw error;
      for (const row of data || []) result.set(row.content_id, true);
    }
    return result;
  },
  async bookmarkState(contentIds: string[]) {
    await authenticatedUser();
    const result = new Set<string>();
    const { data: { user } } = await requireSupabase().auth.getUser();
    if (!user) throw new Error('Sign in to read V2 bookmarks.');
    for (const batch of chunk([...new Set(contentIds)], 200)) {
      batch.forEach((value) => id(value));
      if (!batch.length) continue;
      const { data, error } = await v2ReadRepository.schema().from('bookmarks').select('content_id').eq('user_id', user.id).in('content_id', batch);
      if (error) throw error;
      for (const row of data || []) result.add(row.content_id);
    }
    return result;
  },
  async savedContent(limit = 100): Promise<V2SavedContent[]> {
    const user = await authenticatedUser();
    const v2 = v2ReadRepository.schema();
    const { data: bookmarks, error: bookmarkError } = await v2.from('bookmarks').select('content_id,created_at').eq('user_id', user.id)
      .order('created_at', { ascending: false }).order('content_id', { ascending: false }).limit(Math.min(200, Math.max(1, limit)));
    if (bookmarkError) throw bookmarkError;
    if (!bookmarks?.length) return [];
    const { data: contents, error: contentError } = await v2.from('contents').select('id,author_id,content_type,title,description,visibility')
      .in('id', bookmarks.map((row) => row.content_id)).is('deleted_at', null);
    if (contentError) throw contentError;
    const byId = new Map((contents || []).map((row) => [row.id, row]));
    return bookmarks.flatMap((bookmark) => {
      const content = byId.get(bookmark.content_id);
      return content ? [{ id: content.id, createdAt: bookmark.created_at, authorId: content.author_id, kind: content.content_type, title: content.title, description: content.description, visibility: content.visibility }] : [];
    });
  },
  async comments(contentId: string, options: { parentId?: string | null; before?: { createdAt: string; id: string }; limit?: number } = {}) {
    id(contentId);
    let query = v2ReadRepository.schema().from('comments').select('*').eq('content_id', contentId).eq('status', 'active')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(Math.min(100, Math.max(1, options.limit || 30)));
    query = options.parentId ? query.eq('parent_comment_id', options.parentId) : query.is('parent_comment_id', null);
    if (options.before) {
      id(options.before.id, 'comment cursor ID');
      const at = new Date(options.before.createdAt);
      if (!Number.isFinite(at.getTime())) throw new Error('Invalid comment cursor.');
      query = query.or(`created_at.lt.${at.toISOString()},and(created_at.eq.${at.toISOString()},id.lt.${options.before.id})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data || []) as V2Comment[];
  },
  async comment(idValue: string) {
    id(idValue, 'comment ID');
    const { data, error } = await v2ReadRepository.schema().from('comments').select('*').eq('id', idValue).eq('status', 'active').maybeSingle();
    if (error) throw error;
    return data as V2Comment | null;
  },
  async currentCommentReactions(commentIds: string[]) {
    const user = await authenticatedUser();
    const result = new Map<string, string>();
    for (const batch of chunk([...new Set(commentIds)], 100)) {
      batch.forEach((value) => id(value, 'comment ID'));
      if (!batch.length) continue;
      const { data, error } = await v2ReadRepository.schema().from('comment_reactions').select('comment_id,reaction_type').eq('user_id', user.id).in('comment_id', batch);
      if (error) throw error;
      for (const row of data || []) result.set(row.comment_id, row.reaction_type);
    }
    return result;
  },
  async createComment(contentId: string, body: string, parentId?: string | null) {
    id(contentId); if (parentId) id(parentId, 'parent comment ID'); assertWritesEnabled(); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('create_comment', { p_id: contentId, p_body: body, ...(parentId ? { p_parent: parentId } : {}) });
    if (error) throw error; return data;
  },
  async editComment(commentId: string, body: string) {
    id(commentId, 'comment ID'); assertWritesEnabled(); await authenticatedUser();
    const owned = await this.comment(commentId);
    const { data: { user } } = await requireSupabase().auth.getUser();
    if (!owned || owned.author_id !== user?.id) throw new Error('You can edit only your own active comment.');
    const { data, error } = await v2ReadRepository.schema().rpc('edit_comment', { p_id: commentId, p_body: body });
    if (error) throw error; return data;
  },
  async removeComment(commentId: string) {
    id(commentId, 'comment ID'); assertWritesEnabled(); await authenticatedUser();
    const owned = await this.comment(commentId);
    const { data: { user } } = await requireSupabase().auth.getUser();
    if (!owned || owned.author_id !== user?.id) throw new Error('You can remove only your own active comment.');
    const { data, error } = await v2ReadRepository.schema().rpc('remove_comment', { p_id: commentId });
    if (error) throw error; return data;
  },
  async setCommentReaction(commentId: string, enabled: boolean, type?: string) {
    id(commentId, 'comment ID'); assertWritesEnabled(); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('set_comment_reaction', { p_id: commentId, p_enabled: enabled, ...(type ? { p_type: type } : {}) });
    if (error) throw error; return Boolean(data);
  },
  async pollOptions(pollId: string) {
    id(pollId, 'poll ID'); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().from('poll_options').select('id,poll_id,option_text,position').eq('poll_id', pollId).order('position');
    if (error) throw error; return (data || []) as V2PollOption[];
  },
  async currentPollVote(pollId: string) {
    id(pollId, 'poll ID'); const user = await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().from('poll_votes').select('option_id').eq('poll_id', pollId).eq('user_id', user.id).maybeSingle();
    if (error) throw error; return data?.option_id || null;
  },
  async castPollVote(pollId: string, optionId: string) {
    id(pollId, 'poll ID'); id(optionId, 'poll option ID'); assertWritesEnabled(); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('cast_poll_vote', { p_poll_id: pollId, p_option_id: optionId });
    if (error) throw error; return data;
  },
  async pollResults(pollId: string): Promise<V2PollResult[]> {
    id(pollId, 'poll ID'); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('get_poll_results', { p_poll_id: pollId });
    if (error) throw error; return (data || []) as V2PollResult[];
  },
  async problemSolutions(problemId: string) {
    id(problemId, 'problem ID'); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().from('problem_solutions').select('*').eq('problem_id', problemId).eq('status', 'active').order('created_at', { ascending: true }).order('id', { ascending: true });
    if (error) throw error; return (data || []) as V2ProblemSolution[];
  },
  async submitProblemSolution(problemId: string, body: string, title?: string) {
    id(problemId, 'problem ID'); assertWritesEnabled(); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('submit_problem_solution', { p_problem_id: problemId, p_body: body, ...(title ? { p_title: title } : {}) });
    if (error) throw error; return data;
  },
  async acceptProblemSolution(problemId: string, solutionId: string) {
    id(problemId, 'problem ID'); id(solutionId, 'solution ID'); assertWritesEnabled(); await authenticatedUser();
    const { data, error } = await v2ReadRepository.schema().rpc('accept_problem_solution', { p_problem_id: problemId, p_solution_id: solutionId });
    if (error) throw error; return data;
  },
  /** For display mapping only: set_reaction supports one server-defined reaction. */
  reactionLabel(kind: ContentKind): V2ReactionLabel | null {
    if (kind === 'story' || kind === 'achievement') return 'like';
    if (kind === 'idea') return 'spark';
    if (kind === 'problem') return 'upvote';
    if (kind === 'resource') return 'upvote';
    if (kind === 'project' || kind === 'help_request' || kind === 'service' || kind === 'poll' || kind === 'team_opening') return 'like';
    return null;
  },
};
