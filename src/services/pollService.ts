import { requireSupabase } from './supabase';
import { postService } from './postService';

type CommunityPollOption = { id: string; text: string; votes: number };
export type CommunityPoll = {
  id: string; author_id: string; title: string; description: string; external_url: string | null;
  tags: string[];
  visibility?: 'public' | 'private';
  closes_at: string | null; created_at: string; closed: boolean; has_voted: boolean;
  options: CommunityPollOption[];
};

export const pollService = {
  async get(id: string): Promise<CommunityPoll> {
    const { data, error } = await requireSupabase().rpc('get_community_poll', { target_poll_id: id });
    if (error) throw error;
    return { ...data, tags: Array.isArray(data.tags) ? data.tags : [] } as CommunityPoll;
  },

  async create(input: { title: string; description: string; options: string[]; tags?: string[]; externalUrl?: string; closesAt?: string | null; visibility?: 'public' | 'private' }) {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to publish a poll.');
    const tags = (input.tags || []).reduce<string[]>((current, tag) => {
      const value = tag.trim().replace(/^#/, '').trim();
      if (value && !current.some((existing) => existing.toLocaleLowerCase() === value.toLocaleLowerCase())) current.push(value);
      return current;
    }, []);
    const { data: pollId, error } = await db.rpc('create_community_poll', {
      poll_title: input.title.trim(), poll_description: input.description.trim(),
      option_values: input.options.map((option) => option.trim()).filter(Boolean),
      poll_external_url: input.externalUrl?.trim() || null, poll_closes_at: input.closesAt || null,
      poll_visibility: input.visibility || 'public',
      poll_tags: tags,
    });
    if (error) throw error;
    try {
      const post = await postService.create({
        title: input.title.trim(), content: input.description.trim() || input.title.trim(), type: 'poll',
        visibility: input.visibility || 'public',
        category: 'Poll', tags: ['poll', ...tags], metadata: { pollId }, links: input.externalUrl ? [input.externalUrl] : [],
      });
      return { pollId, post };
    } catch (cause) {
      // The post write may have committed before its response failed. Never delete
      // the poll here: an existing feed post could otherwise point to a missing poll.
      const { data: existing } = await db.from('posts').select('id').eq('author_id', user.id).contains('metadata', { pollId }).limit(1).maybeSingle();
      if (existing?.id) {
        try { return { pollId, post: await postService.getById(existing.id) }; }
        catch { /* The row exists; surface a cautious error rather than creating another poll. */ }
      }
      if (__DEV__) console.warn('[Supabase poll publication incomplete]', { feature: 'community polls', operation: 'create feed post', relation: 'posts', pollId, message: cause instanceof Error ? cause.message : 'unknown' });
      throw new Error('Poll publishing could not be confirmed. Refresh the feed before trying again.');
    }
  },

  async vote(pollId: string, optionId: string) {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to vote.');
    const poll = await this.get(pollId);
    if (poll.closed) throw new Error('This poll has closed.');
    if (poll.has_voted) throw new Error('You have already voted in this poll.');
    const { error } = await db.from('poll_votes').insert({ poll_id: pollId, option_id: optionId, user_id: user.id });
    if (error?.code === '23505') throw new Error('You have already voted in this poll.');
    if (error) throw error;
    return this.get(pollId);
  },
};
