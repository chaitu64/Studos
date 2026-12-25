import { v2InteractionRepository } from './v2InteractionRepository';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2ProfileDirectoryRepository } from '../profile/v2ProfileDirectoryRepository';
import { requireSupabase } from '../../shared/supabase';

async function requireProblem(id: string) {
  const { data, error } = await v2ReadRepository.schema().from('contents').select('id').eq('id', id).eq('content_type', 'problem').eq('status', 'published').is('deleted_at', null).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Canonical V2 problem unavailable.');
}

export type ProblemSuggestion = { id: string; problemId: string; authorId: string; authorName: string; authorUsername: string | null; avatarUrl: string; body: string; createdAt: string; isOwn: boolean; canRemove?: boolean };
export type ProblemEngagement = { voteCount: number | null; hasUpvoted: boolean; isSaved: boolean; suggestionCount: number | null };

export const problemInteractionService = {
  async engagement(problemIds: string[]): Promise<Map<string, ProblemEngagement>> {
    const [counts, reactions, bookmarks] = await Promise.all([
      v2InteractionRepository.engagement(problemIds),
      v2InteractionRepository.reactionState(problemIds),
      v2InteractionRepository.bookmarkState(problemIds),
    ]);
    const byId = new Map(counts.map((row) => [row.content_id, row]));
    return new Map(problemIds.map((id) => [id, { voteCount: byId.get(id)?.reaction_count ?? null, suggestionCount: null, hasUpvoted: reactions.get(id) || false, isSaved: bookmarks.has(id) }]));
  },
  async toggleVote(problemId: string): Promise<boolean> {
    await requireProblem(problemId);
    const state = await v2InteractionRepository.reactionState([problemId]);
    return v2InteractionRepository.setReaction(problemId, !state.get(problemId));
  },
  async toggleSaved(problemId: string): Promise<boolean> {
    await requireProblem(problemId);
    const saved = await v2InteractionRepository.bookmarkState([problemId]);
    return v2InteractionRepository.setBookmark(problemId, !saved.has(problemId));
  },
  async savedRows(): Promise<{ problem_id: string; created_at: string }[]> {
    return (await v2InteractionRepository.savedContent(200)).filter((row) => row.kind === 'problem').map((row) => ({ problem_id: row.id, created_at: row.createdAt }));
  },
  async suggestions(problemId: string): Promise<ProblemSuggestion[]> {
    await requireProblem(problemId);
    const rows = await v2InteractionRepository.problemSolutions(problemId);
    const profiles = await v2ProfileDirectoryRepository.byAuthIds(rows.map((row) => row.author_id));
    const { data: { user } } = await requireSupabase().auth.getUser();
    return rows.map((row) => {
      const profile = profiles.get(row.author_id);
      return { id: row.id, problemId, authorId: row.author_id, authorName: [profile?.first_name, profile?.middle_name, profile?.last_name].filter(Boolean).join(' ') || 'STUDOS member', authorUsername: profile?.username || null, avatarUrl: profile?.avatar_url || '', body: row.body, createdAt: row.created_at, isOwn: row.author_id === user?.id };
    });
  },
  async addSuggestion(problemId: string, body: string): Promise<ProblemSuggestion> {
    await requireProblem(problemId);
    const id = await v2InteractionRepository.submitProblemSolution(problemId, body);
    const row = (await this.suggestions(problemId)).find((item) => item.id === id);
    if (!row) throw new Error('Submitted solution was not confirmed.');
    return row;
  },
  async deleteSuggestion(_id: string): Promise<void> {
    throw new Error('Removing a V2 problem solution has no approved RPC.');
  },
};
