import { postService } from './postService';
import { V2ContentDraft } from './v2/content/v2ContentWriteRepository';
import { v2FeedRepository } from './v2/content/v2FeedRepository';
import { v2InteractionRepository } from './v2/interactions/v2InteractionRepository';

const v2PollDraft = new V2ContentDraft();

type CommunityPollOption = { id: string; text: string; votes: number };
export type CommunityPoll = {
  id: string; author_id: string; title: string; description: string; external_url: string | null;
  tags: string[];
  visibility?: 'public' | 'private';
  closes_at: string | null; created_at: string; closed: boolean; has_voted: boolean;
  resultsRestricted?: boolean;
  options: CommunityPollOption[];
};

export const pollService = {
  async get(id: string): Promise<CommunityPoll> {
    const item = await v2FeedRepository.detail(id);
    if (!item || item.content.content_type !== 'poll' || !item.poll) throw new Error('Poll unavailable.');
    const vote = item.poll.poll_mode === 'native' ? await v2InteractionRepository.currentPollVote(id) : null;
    const counts = new Map((item.pollResults || []).map((result) => [result.option_id, result.vote_count]));
    return {
      id, author_id: item.content.author_id, title: item.content.title,
      description: item.content.description || '', external_url: item.poll.external_url,
      tags: item.tags, visibility: item.content.visibility === 'private' ? 'private' : 'public',
      closes_at: item.poll.closes_at, created_at: item.content.created_at,
      closed: Boolean(item.poll.closes_at && Date.parse(item.poll.closes_at) <= Date.now()),
      has_voted: Boolean(vote),
      resultsRestricted: Boolean(item.pollResultError),
      options: item.pollOptions.map((option) => ({ id: option.id, text: option.option_text, votes: counts.get(option.id) ?? 0 })),
    };
  },

  async create(input: { title: string; description: string; options: string[]; tags?: string[]; externalUrl?: string; closesAt?: string | null; visibility?: 'public' | 'private' }) {
    const pollId = await v2PollDraft.submit({ kind: 'poll', title: input.title.trim(), description: input.description.trim() || input.title.trim(), visibility: input.visibility || 'public', tags: input.tags, options: input.externalUrl ? [] : input.options,
      details: { poll_mode: input.externalUrl ? 'external' : 'native', external_url: input.externalUrl || null, closes_at: input.closesAt || null, results_visibility: 'always' } });
    return { pollId, post: await postService.getById(pollId) };
  },

  async vote(pollId: string, optionId: string) {
    const poll = await this.get(pollId);
    if (poll.closed) throw new Error('This poll has closed.');
    if (!poll.options.some((option) => option.id === optionId)) throw new Error('Invalid poll option.');
    await v2InteractionRepository.castPollVote(pollId, optionId);
    return this.get(pollId);
  },
};
