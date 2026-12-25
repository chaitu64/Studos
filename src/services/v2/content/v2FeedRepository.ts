import type { Tables } from '../../../types/v2Database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2InteractionRepository } from '../interactions/v2InteractionRepository';
import { v2ProfileDirectoryRepository } from '../profile/v2ProfileDirectoryRepository';
import { resolveContentPhoto } from './contentMediaService';
import { preserveRecommendationOrder } from './recommendationOrdering';

type Content = Tables<{ schema: 'studos_v2' }, 'contents'>;
type Kind = Content['content_type'];
type Project = Tables<{ schema: 'studos_v2' }, 'project_details'>;
type Idea = Tables<{ schema: 'studos_v2' }, 'idea_details'>;
type Poll = Tables<{ schema: 'studos_v2' }, 'poll_details'>;
type Option = Tables<{ schema: 'studos_v2' }, 'poll_options'>;
type Attachment = Tables<{ schema: 'studos_v2' }, 'attachments'>;
type Help = Tables<{ schema: 'studos_v2' }, 'help_request_details'>;
type Problem = Tables<{ schema: 'studos_v2' }, 'problem_details'>;
type Service = Tables<{ schema: 'studos_v2' }, 'service_details'>;
type TeamOpening = Tables<{ schema: 'studos_v2' }, 'team_opening_details'>;
type Achievement = Tables<{ schema: 'studos_v2' }, 'achievement_details'>;

export type V2FeedCursor = { publishedAt: string; id: string };
export type V2FeedItem = {
  content: Content;
  author: { id: string; name: string; username: string | null; avatar: string; college: string; branch: string };
  project?: Project;
  idea?: Idea;
  poll?: Poll;
  help?: Help;
  problem?: Problem;
  service?: Service;
  teamOpening?: TeamOpening;
  achievement?: Achievement;
  pollOptions: Option[];
  pollResults?: { option_id: string; vote_count: number }[];
  pollResultError?: string;
  tags: string[];
  skills: string[];
  links: string[];
  attachments: Attachment[];
  bookmark: boolean;
  reaction: boolean;
  // No safe batched aggregate is exported. Do not show zero as a real count.
  reactionCount: number | null;
  commentCount: number | null;
  recommendationReason?: string | null;
};
type V2FeedPage = { items: V2FeedItem[]; nextCursor: V2FeedCursor | null; hasMore: boolean };

const CONTENT_COLUMNS = 'id,author_id,content_type,title,description,category_id,visibility,institution_id,status,created_at,published_at,deleted_at';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOME_KINDS: Kind[] = ['story', 'achievement', 'project', 'poll', 'idea', 'help_request', 'problem', 'service'];
const recommendationCache = new Map<string, { expiresAt: number; value: { items: V2FeedItem[]; hasMore: boolean; nextOffset: number } }>();
let recommendationCacheUserId: string | null = null;

function cursorFilter(cursor: V2FeedCursor) {
  if (!uuid.test(cursor.id) || !Number.isFinite(Date.parse(cursor.publishedAt))) throw new Error('Invalid V2 feed cursor.');
  const at = new Date(cursor.publishedAt).toISOString();
  return `published_at.lt.${at},and(published_at.eq.${at},id.lt.${cursor.id})`;
}

async function feedExclusions(userId: string) {
  const v2 = v2ReadRepository.schema();
  const [mutes, hidden, blocked] = await Promise.all([
    v2.from('user_mutes').select('muted_id').eq('user_id', userId),
    v2.from('hidden_contents').select('content_id').eq('user_id', userId),
    v2.rpc('list_my_blocked_accounts'),
  ]);
  if (mutes.error) throw mutes.error;
  if (hidden.error) throw hidden.error;
  if (blocked.error) throw blocked.error;
  return {
    authors: [...new Set([...(mutes.data || []).map(row => row.muted_id), ...(blocked.data || []).map(row => row.blocked_id)])],
    content: [...new Set((hidden.data || []).map(row => row.content_id))],
  };
}

function excludeFromFeed<T extends { not: (column: string, operator: string, value: string) => T }>(query: T, exclusions: { authors: string[]; content: string[] }) {
  if (exclusions.authors.length) query = query.not('author_id', 'in', `(${exclusions.authors.join(',')})`);
  if (exclusions.content.length) query = query.not('id', 'in', `(${exclusions.content.join(',')})`);
  return query;
}

function byContent<T extends { content_id: string }>(rows: T[]) {
  return new Map(rows.map((row) => [row.content_id, row]));
}

async function enrich(contents: Content[], userId: string): Promise<V2FeedItem[]> {
  if (!contents.length) return [];
  const v2 = v2ReadRepository.schema();
  const ids = contents.map((row) => row.id);
  const [profiles, projects, ideas, polls, helps, problems, services, teamOpenings, achievements, options, attachments, tags, skills, links, bookmarks, reactions, engagement] = await Promise.all([
    // Public content must remain readable when the profile directory is
    // incomplete or restricted by RLS. Author metadata is supplementary.
    v2ProfileDirectoryRepository.byAuthIds([...new Set(contents.map((row) => row.author_id))]),
    v2.from('project_details').select('*').in('content_id', ids),
    v2.from('idea_details').select('*').in('content_id', ids),
    v2.from('poll_details').select('*').in('content_id', ids),
    v2.from('help_request_details').select('*').in('content_id', ids),
    v2.from('problem_details').select('*').in('content_id', ids),
    v2.from('service_details').select('*').in('content_id', ids),
    v2.from('team_opening_details').select('*').in('content_id', ids),
    v2.from('achievement_details').select('*').in('content_id', ids),
    v2.from('poll_options').select('id,poll_id,option_text,position').in('poll_id', ids),
    v2.from('attachments').select('id,content_id,external_url,file_name,mime_type,position,storage_bucket,storage_path,created_at,file_size').in('content_id', ids),
    v2.from('content_tags').select('content_id,tag_id').in('content_id', ids),
    v2.from('content_skills').select('content_id,skill_id').in('content_id', ids),
    v2.from('content_links').select('content_id,url,position').in('content_id', ids),
    v2.from('bookmarks').select('content_id').eq('user_id', userId).in('content_id', ids),
    v2.from('reactions').select('content_id').eq('user_id', userId).in('content_id', ids),
    v2InteractionRepository.engagement(ids),
  ]);
  const results = { projects, ideas, polls, helps, problems, services, teamOpenings, achievements, options, attachments, tags, skills, links, bookmarks, reactions };
  for (const [name, result] of Object.entries(results)) if (result.error) throw new Error(`V2 ${name} read failed: ${result.error.message}`);
  const tagIds = [...new Set((tags.data || []).map((row) => row.tag_id))];
  const skillIds = [...new Set((skills.data || []).map((row) => row.skill_id))];
  const [tagNames, skillNames] = await Promise.all([
    tagIds.length ? v2.from('tags').select('id,name').in('id', tagIds) : Promise.resolve({ data: [], error: null }),
    skillIds.length ? v2.from('skills').select('id,name').in('id', skillIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (tagNames.error) throw tagNames.error;
  if (skillNames.error) throw skillNames.error;
  const profileMap = profiles;
  const projectsById = byContent(projects.data || []);
  const ideasById = byContent(ideas.data || []);
  const pollsById = byContent(polls.data || []);
  const helpsById = byContent(helps.data || []);
  const problemsById = byContent(problems.data || []);
  const servicesById = byContent(services.data || []);
  const openingsById = byContent(teamOpenings.data || []);
  const achievementsById = byContent(achievements.data || []);
  const tagMap = new Map((tagNames.data || []).map((row) => [row.id, row.name]));
  const skillMap = new Map((skillNames.data || []).map((row) => [row.id, row.name]));
  const engagementMap = new Map(engagement.map((row) => [row.content_id, row]));
  const resolvedAttachments = new Map<string, string>();
  await Promise.all((attachments.data || []).filter((row) => row.storage_path && row.mime_type?.startsWith('image/')).map(async (row) => {
    const url = await resolveContentPhoto(row.storage_path!, row.storage_bucket || undefined);
    if (url) resolvedAttachments.set(row.id, url);
  }));
  return contents.map((content) => {
    const profile = profileMap.get(content.author_id);
    const name = profile
      ? [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ').trim() || 'StudOS member'
      : 'StudOS member';
    return {
      content,
      author: { id: content.author_id, name, username: profile?.username || null, avatar: profile?.avatar_url || '', college: profile?.college || '', branch: profile?.branch || '' },
      project: projectsById.get(content.id), idea: ideasById.get(content.id), poll: pollsById.get(content.id),
      help: helpsById.get(content.id), problem: problemsById.get(content.id), service: servicesById.get(content.id), teamOpening: openingsById.get(content.id), achievement: achievementsById.get(content.id),
      pollOptions: (options.data || []).filter((row) => row.poll_id === content.id).sort((a, b) => a.position - b.position),
      attachments: (attachments.data || []).filter((row) => row.content_id === content.id).sort((a, b) => a.position - b.position).map((row) => ({ ...row, external_url: row.external_url || (resolvedAttachments.get(row.id) || null) })),
      tags: (tags.data || []).filter((row) => row.content_id === content.id).map((row) => tagMap.get(row.tag_id)).filter((value): value is string => Boolean(value)),
      skills: (skills.data || []).filter((row) => row.content_id === content.id).map((row) => skillMap.get(row.skill_id)).filter((value): value is string => Boolean(value)),
      links: (links.data || []).filter((row) => row.content_id === content.id).sort((a, b) => a.position - b.position).map((row) => row.url),
      bookmark: (bookmarks.data || []).some((row) => row.content_id === content.id),
      reaction: (reactions.data || []).some((row) => row.content_id === content.id),
      reactionCount: engagementMap.get(content.id)?.reaction_count ?? null,
      commentCount: engagementMap.get(content.id)?.comment_count ?? null,
    };
  });
}

export const v2FeedRepository = {
  invalidateRecommendations(userId?: string) {
    if (!userId) { recommendationCache.clear(); return; }
    for (const key of recommendationCache.keys()) if (key.startsWith(`${userId}:`)) recommendationCache.delete(key);
  },
  async followingPage(options: { offset?: number; limit?: number } = {}): Promise<{ items: V2FeedItem[]; hasMore: boolean }> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading followed posts.');
    const limit = Math.min(20, Math.max(1, options.limit || 20));
    const offset = Math.max(0, options.offset || 0);
    const v2 = v2ReadRepository.schema();
    const { data: follows, error: followsError } = await v2.from('follows').select('following_id').eq('follower_id', user.id);
    if (followsError) throw followsError;
    const authors = [...new Set((follows || []).map((row) => row.following_id))];
    if (!authors.length) return { items: [], hasMore: false };
    const exclusions = await feedExclusions(user.id);
    let query = v2.from('contents').select(CONTENT_COLUMNS).eq('status', 'published').eq('visibility', 'public').is('deleted_at', null)
      .in('author_id', authors).in('content_type', HOME_KINDS)
      .order('published_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + limit);
    query = excludeFromFeed(query, exclusions);
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data || []) as Content[];
    return { items: await enrich(rows.slice(0, limit), user.id), hasMore: rows.length > limit };
  },
  /** Fetch recommendation IDs first, then batch-load complete visible content. The RPC order is authoritative. */
  async recommended(options: { surface: 'home' | 'connect' | 'study'; kind?: string | null; offset?: number; limit?: number; refresh?: boolean } ): Promise<{ items: V2FeedItem[]; hasMore: boolean; nextOffset: number }> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before loading recommendations.');
    if (recommendationCacheUserId !== user.id) { recommendationCache.clear(); recommendationCacheUserId = user.id; }
    const offset = Math.max(0, options.offset || 0);
    const limit = Math.min(20, Math.max(1, options.limit || 20));
    const cacheKey = `${user.id}:${options.surface}:${options.kind || '*'}:${offset}:${limit}`;
    const cached = recommendationCache.get(cacheKey);
    if (!options.refresh && cached && cached.expiresAt > Date.now()) return cached.value;
    const { data, error } = await v2ReadRepository.schema().rpc('recommend_contents_v1', {
      p_surface: options.surface, p_kind: options.kind || null, p_limit: limit, p_offset: offset, p_personalized: true,
    });
    if (error) throw error;
    const unique = new Map<string, { content_id: string; reason: string | null }>();
    for (const row of (data || []) as { content_id: string; content_type: string; rank_score: number; reason: string | null }[]) {
      if (row.content_id && !unique.has(row.content_id)) unique.set(row.content_id, { content_id: row.content_id, reason: row.reason });
    }
    const recommendations = [...unique.values()];
    const loaded = await this.byIds(recommendations.map((row) => row.content_id));
    const visible = new Map(loaded.map((item) => [item.content.id, item]));
    const ordered = preserveRecommendationOrder(recommendations.map((row) => row.content_id), [...visible.values()], (item) => item.content.id);
    const reasons = new Map(recommendations.map((row) => [row.content_id, row.reason]));
    const items = ordered.map((item) => ({ ...item, recommendationReason: reasons.get(item.content.id) || null }));
    const result = { items, hasMore: (data || []).length >= limit, nextOffset: offset + limit };
    recommendationCache.set(cacheKey, { expiresAt: Date.now() + 30_000, value: result });
    return result;
  },
  async page(options: { cursor?: V2FeedCursor | null; kind?: Kind; authorId?: string; limit?: number } = {}): Promise<V2FeedPage> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading the V2 feed.');
    const exclusions = await feedExclusions(user.id);
    const limit = Math.min(20, Math.max(1, options.limit || 20));
    let query = v2ReadRepository.schema().from('contents').select(CONTENT_COLUMNS)
      .eq('status', 'published').eq('visibility', 'public').is('deleted_at', null).in('content_type', options.kind === 'team_opening' ? ['team_opening'] : HOME_KINDS)
      .order('published_at', { ascending: false }).order('id', { ascending: false }).limit(limit + 1);
    query = excludeFromFeed(query, exclusions);
    if (options.kind) query = query.eq('content_type', options.kind);
    if (options.authorId) query = query.eq('author_id', options.authorId);
    if (options.cursor) query = query.or(cursorFilter(options.cursor));
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data || []) as Content[];
    const visible = rows.slice(0, limit);
    const last = visible[visible.length - 1];
    return { items: await enrich(visible, user.id), hasMore: rows.length > limit,
      nextCursor: last?.published_at ? { publishedAt: last.published_at, id: last.id } : null };
  },
  async byIds(ids: string[]): Promise<V2FeedItem[]> {
    if (!ids.length) return [];
    ids.forEach((value) => { if (!uuid.test(value)) throw new Error('Invalid V2 content ID.'); });
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading V2 content.');
    const exclusions = await feedExclusions(user.id);
    let query = v2ReadRepository.schema().from('contents').select(CONTENT_COLUMNS)
      .in('id', ids.slice(0, 100)).eq('status', 'published').eq('visibility', 'public').is('deleted_at', null);
    query = excludeFromFeed(query, exclusions);
    const { data, error } = await query;
    if (error) throw error;
    return enrich((data || []) as Content[], user.id);
  },
  async detail(id: string): Promise<V2FeedItem | null> {
    if (!uuid.test(id)) throw new Error('Invalid V2 content ID.');
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading V2 content.');
    const exclusions = await feedExclusions(user.id);
    let query = v2ReadRepository.schema().from('contents').select(CONTENT_COLUMNS)
      .eq('id', id).eq('status', 'published').eq('visibility', 'public').is('deleted_at', null);
    query = excludeFromFeed(query, exclusions);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const item = (await enrich([data as Content], user.id))[0];
    if (item.content.content_type === 'poll' && item.poll?.poll_mode === 'native') {
      const result = await v2ReadRepository.schema().rpc('get_poll_results', { p_poll_id: id });
      if (result.error) item.pollResultError = result.error.message;
      else item.pollResults = result.data || [];
    }
    return item;
  },
};
