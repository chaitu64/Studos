import { requireSupabase } from './supabase';
import { formatStudentName } from '../utils/studentName';
import { notifySavedContentChanged } from './savedContentEvents';

export type ProblemSuggestion = { id: string; problemId: string; authorId: string; authorName: string; avatarUrl: string; body: string; createdAt: string; isOwn: boolean };
export type ProblemEngagement = { voteCount: number; hasUpvoted: boolean; isSaved: boolean; suggestionCount: number };

function missingMigration(error: any) {
  return error?.code === '42P01' || error?.code === '42883' || error?.code === 'PGRST202';
}
function interactionError(error: any): Error {
  if (error?.code === 'PGRST205') {
    return new Error("Problem interactions are unavailable in the Supabase API schema cache (PGRST205). Run `NOTIFY pgrst, 'reload schema';` in the SQL Editor. If the error remains, verify migration 027 was applied to the same project used by the app.");
  }
  if (missingMigration(error)) return new Error('Problem interactions require database migration 027_problem_interactions.sql. Ask your project administrator to apply the reviewed migration.');
  return error instanceof Error ? error : new Error('The problem action could not be saved.');
}

export const problemInteractionService = {
  async engagement(problemIds: string[]): Promise<Map<string, ProblemEngagement>> {
    if (!problemIds.length) return new Map();
    const { data, error } = await requireSupabase().rpc('get_problem_engagement', { target_problem_ids: problemIds });
    if (error) {
      if (missingMigration(error)) return new Map();
      throw error;
    }
    return new Map((data || []).map((row: any) => [row.problem_id, {
      voteCount: Number(row.vote_count || 0), hasUpvoted: row.has_upvoted === true,
      isSaved: row.is_saved === true, suggestionCount: Number(row.suggestion_count || 0),
    }]));
  },

  async toggleVote(problemId: string): Promise<boolean> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to upvote a problem.');
    const existing = await db.from('problem_votes').select('problem_id').eq('problem_id', problemId).eq('user_id', user.id).maybeSingle();
    if (existing.error) throw interactionError(existing.error);
    if (existing.data) {
      const { error } = await db.from('problem_votes').delete().eq('problem_id', problemId).eq('user_id', user.id);
      if (error) throw interactionError(error);
      return false;
    }
    const { error } = await db.from('problem_votes').upsert({ problem_id: problemId, user_id: user.id }, { onConflict: 'problem_id,user_id', ignoreDuplicates: true });
    if (error) throw interactionError(error);
    return true;
  },

  async toggleSaved(problemId: string): Promise<boolean> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to save a problem.');
    const existing = await db.from('problem_saves').select('problem_id').eq('problem_id', problemId).eq('user_id', user.id).maybeSingle();
    if (existing.error) throw interactionError(existing.error);
    if (existing.data) {
      const { error } = await db.from('problem_saves').delete().eq('problem_id', problemId).eq('user_id', user.id);
      if (error) throw interactionError(error);
      notifySavedContentChanged({ kind: 'problem', id: problemId, saved: false });
      return false;
    }
    const { error } = await db.from('problem_saves').upsert({ problem_id: problemId, user_id: user.id }, { onConflict: 'problem_id,user_id', ignoreDuplicates: true });
    if (error) throw interactionError(error);
    notifySavedContentChanged({ kind: 'problem', id: problemId, saved: true });
    return true;
  },

  async savedRows(): Promise<{ problem_id: string; created_at: string }[]> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view saved problems.');
    const { data, error } = await db.from('problem_saves').select('problem_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false });
    if (error) throw interactionError(error);
    return data || [];
  },

  async suggestions(problemId: string): Promise<ProblemSuggestion[]> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    const { data, error } = await db.from('problem_suggestions').select('id,problem_id,author_id,body,created_at').eq('problem_id', problemId).order('created_at', { ascending: true });
    if (error) throw interactionError(error);
    const ids = [...new Set((data || []).map((row: any) => row.author_id))];
    const profiles = ids.length ? await db.from('profiles').select('auth_user_id,first_name,middle_name,last_name,avatar_url').in('auth_user_id', ids) : { data: [], error: null };
    if (profiles.error) throw profiles.error;
    const byUser = new Map((profiles.data || []).map((row: any) => [row.auth_user_id, row]));
    return (data || []).map((row: any) => {
      const profile = byUser.get(row.author_id);
      return { id: row.id, problemId: row.problem_id, authorId: row.author_id, authorName: formatStudentName(profile), avatarUrl: profile?.avatar_url || '', body: row.body, createdAt: row.created_at, isOwn: row.author_id === user?.id };
    });
  },

  async addSuggestion(problemId: string, body: string): Promise<ProblemSuggestion> {
    const text = body.trim();
    if (text.length < 2 || text.length > 4000) throw new Error('Suggestions must be between 2 and 4,000 characters.');
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to suggest a solution.');
    const { data, error } = await db.from('problem_suggestions').insert({ problem_id: problemId, author_id: user.id, body: text }).select('id,problem_id,author_id,body,created_at').single();
    if (error) throw interactionError(error);
    const { data: profile, error: profileError } = await db.from('profiles').select('first_name,middle_name,last_name,avatar_url').eq('auth_user_id', user.id).maybeSingle();
    if (profileError) throw profileError;
    return { id: data.id, problemId: data.problem_id, authorId: data.author_id, authorName: formatStudentName(profile), avatarUrl: profile?.avatar_url || '', body: data.body, createdAt: data.created_at, isOwn: true };
  },

  async deleteSuggestion(id: string): Promise<void> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to remove your suggestion.');
    const { data, error } = await db.from('problem_suggestions').delete().eq('id', id).eq('author_id', user.id).select('id');
    if (error) throw interactionError(error);
    if (!data?.length) throw new Error('Suggestion not removed. You may not own it.');
  },
};
