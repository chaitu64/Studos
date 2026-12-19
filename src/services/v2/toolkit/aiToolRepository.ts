import { requireSupabase } from '../../shared/supabase';
import { validateToolInput, validateToolReview } from '../../../features/toolkit/validation';
import { assertToolkitCapability } from './toolkitCapabilities';
import type { AiTool, AiToolInput, AiToolSubmission, DirectoryPage, OwnToolReview, ReviewPage, StudentDiscount, ToolDetailData, ToolReview, ToolReviewSummary, ToolkitSort } from '../../../features/toolkit/models';

type DbError = { message: string; code?: string };
type DbResult<T> = { data: T | null; error: DbError | null; count?: number | null };
type Query<T = unknown> = PromiseLike<DbResult<T[]>> & {
  select: (columns: string, options?: { count?: 'exact' }) => Query<unknown>;
  eq: (column: string, value: string | number | boolean) => Query<unknown>;
  in: (column: string, values: string[]) => Query<unknown>;
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => Query<unknown>;
  range: (from: number, to: number) => Query<unknown>;
  or: (filters: string) => Query<unknown>;
  maybeSingle: () => Promise<DbResult<unknown>>;
  single: () => Promise<DbResult<unknown>>;
};
type V2Schema = { from: (table: string) => Query; rpc: (name: string, args: Record<string, unknown>) => Promise<DbResult<unknown>> };
type V2Client = { schema: (name: string) => V2Schema };
const v2 = () => (requireSupabase() as unknown as V2Client).schema('studos_v2');
const PAGE_SIZE = 20;
const TOOL_FIELDS = 'id,slug,name,description,use_cases,website_url,pricing_model,pricing_details,helpful_count,helped_by_me';

async function currentUserId() {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to use Toolkit.');
  return user.id;
}

async function reviewSummaries(ids: string[]): Promise<ToolReviewSummary[]> {
  const summaries: ToolReviewSummary[] = [];
  for (let index = 0; index < ids.length; index += 50) {
    const { data, error } = await v2().rpc('get_tool_review_summaries', { p_tool_ids: ids.slice(index, index + 50) });
    if (error) throw error;
    summaries.push(...((data || []) as ToolReviewSummary[]));
  }
  return summaries;
}

async function bookmarksFor(userId: string, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const { data, error } = await v2().from('tool_bookmarks').select('tool_id').eq('user_id', userId).in('tool_id', ids);
  if (error) throw error;
  return new Set(((data || []) as { tool_id: string }[]).map((row) => row.tool_id));
}

function searchFilter(value: string) {
  return value.trim().replace(/[^a-z\d\s-]/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
}

function optionalSubmissionArgs(input: AiToolInput) {
  const args: Record<string, unknown> = {};
  if (input.useCases?.trim()) args.p_use_cases = input.useCases.trim();
  if (input.pricing?.trim()) args.p_pricing = input.pricing.trim();
  if (input.pricingDetails?.trim()) args.p_pricing_details = input.pricingDetails.trim();
  return args;
}

export const aiToolRepository = {
  async list(search: string, offset: number, sort: ToolkitSort): Promise<DirectoryPage> {
    const userId = await currentUserId();
    const term = searchFilter(search);
    let query = v2().from('tool_directory').select(TOOL_FIELDS, { count: 'exact' });
    if (term) query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%,use_cases.ilike.%${term}%`);
    query = sort === 'helpful'
      ? query.order('helpful_count', { ascending: false }).order('name', { ascending: true })
      : query.order('name', { ascending: true });
    const { data, error, count } = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const tools = (data || []) as AiTool[];
    const ids = tools.map((tool) => tool.id);
    const [summaries, bookmarks] = await Promise.all([reviewSummaries(ids), bookmarksFor(userId, ids)]);
    const summaryMap = new Map(summaries.map((summary) => [summary.tool_id, summary]));
    return {
      items: tools.map((tool) => ({ ...tool, bookmarked: bookmarks.has(tool.id), review_count: Number(summaryMap.get(tool.id)?.review_count || 0) })),
      total: count ?? tools.length,
      hasMore: offset + tools.length < (count ?? offset + tools.length),
    };
  },

  async detail(toolId: string): Promise<ToolDetailData> {
    const userId = await currentUserId();
    const { data, error } = await v2().from('tool_directory').select(TOOL_FIELDS).eq('id', toolId).single();
    if (error) throw error;
    const tool = data as AiTool;
    const [summaries, bookmarks] = await Promise.all([reviewSummaries([toolId]), bookmarksFor(userId, [toolId])]);
    const summary = summaries.find((item) => item.tool_id === toolId) || { tool_id: toolId, review_count: 0, average_rating: null, rating_breakdown: {} };
    return { tool: { ...tool, bookmarked: bookmarks.has(toolId), review_count: summary.review_count }, summary, bookmarked: bookmarks.has(toolId) };
  },

  async reviews(toolId: string, offset = 0): Promise<ReviewPage> {
    await currentUserId();
    const { data, error } = await v2().from('tool_review_feed').select('id,tool_id,rating,review_text,use_case,created_at,updated_at,author_name,author_avatar_url,is_mine')
      .eq('tool_id', toolId).order('created_at', { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data || []) as Partial<ToolReview>[];
    const items = rows.flatMap((row): ToolReview[] => {
      const reviewText = row.review_text?.trim();
      if (!row.id || !row.tool_id || !row.created_at || !reviewText || !row.rating) return [];
      return [{ id: row.id, tool_id: row.tool_id, rating: row.rating, review_text: reviewText, use_case: row.use_case?.trim() || null,
        created_at: row.created_at, updated_at: row.updated_at || row.created_at, author_name: row.author_name?.trim() || (row.is_mine ? 'You' : 'Student'),
        author_avatar_url: row.author_avatar_url || null, is_mine: Boolean(row.is_mine) }];
    });
    return { items, hasMore: rows.length === PAGE_SIZE };
  },

  async myReview(toolId: string): Promise<OwnToolReview | null> {
    const userId = await currentUserId();
    const { data, error } = await v2().from('tool_reviews').select('id,tool_id,author_id,rating,review_text,use_case,status,created_at,updated_at')
      .eq('tool_id', toolId).eq('author_id', userId).maybeSingle();
    if (error) throw error;
    return data as OwnToolReview | null;
  },

  async helpful(toolId: string, enabled: boolean) {
    assertToolkitCapability('helpfulVotes');
    await currentUserId();
    const { error } = await v2().rpc('set_tool_helpful', { p_tool_id: toolId, p_enabled: enabled });
    if (error) throw error;
    return this.detail(toolId);
  },

  async bookmark(toolId: string, enabled: boolean) {
    assertToolkitCapability('bookmarks');
    await currentUserId();
    const { data, error } = await v2().rpc('set_tool_bookmark', { p_tool_id: toolId, p_enabled: enabled });
    if (error) throw error;
    if (data !== enabled) throw new Error('The bookmark change was not confirmed.');
    return enabled;
  },

  async saved(): Promise<AiTool[]> {
    const userId = await currentUserId();
    const { data, error } = await v2().from('tool_bookmarks').select('tool_id').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    const ids = ((data || []) as { tool_id: string }[]).map((item) => item.tool_id);
    if (!ids.length) return [];
    const { data: rows, error: toolError } = await v2().from('tool_directory').select(TOOL_FIELDS).in('id', ids);
    if (toolError) throw toolError;
    const tools = (rows || []) as AiTool[];
    const [summaries, bookmarks] = await Promise.all([reviewSummaries(ids), bookmarksFor(userId, ids)]);
    const summaryMap = new Map(summaries.map((summary) => [summary.tool_id, summary]));
    return tools.map((tool) => ({ ...tool, bookmarked: bookmarks.has(tool.id), review_count: summaryMap.get(tool.id)?.review_count || 0 }));
  },

  async submitReview(toolId: string, rating: number, useCase: string, review: string) {
    assertToolkitCapability('reviews');
    const values = validateToolReview(rating, review, useCase);
    await currentUserId();
    const { data, error } = await v2().rpc('submit_tool_review', { p_tool_id: toolId, p_rating: rating, p_use_case: values.useCase, p_review: values.review });
    if (error) throw error;
    const saved = await this.myReview(toolId);
    if (!saved || saved.id !== data) throw new Error('The review could not be confirmed after saving. Refresh before retrying.');
    return saved;
  },

  async withdrawReview(toolId: string) {
    assertToolkitCapability('reviews');
    await currentUserId();
    const { data, error } = await v2().rpc('withdraw_tool_review', { p_tool_id: toolId });
    if (error) throw error;
    if (data !== true) throw new Error('The review withdrawal was not confirmed.');
  },

  async report(targetType: 'tool' | 'tool_review', targetId: string, reason: string, details: string) {
    assertToolkitCapability('reports');
    const cleanReason = reason.trim();
    if (!cleanReason) throw new Error('Choose a reason for the report.');
    await currentUserId();
    const { data, error } = await v2().rpc('submit_report', { p_target_type: targetType, p_target_id: targetId, p_reason: cleanReason, p_details: details.trim() || null });
    if (error) throw error;
    if (typeof data !== 'string' || !data) throw new Error('The report could not be confirmed.');
  },

  async submit(input: AiToolInput) {
    assertToolkitCapability('submissions');
    const valid = validateToolInput(input);
    await currentUserId();
    const { data, error } = await v2().rpc('submit_ai_tool', { p_name: valid.name, p_url: valid.websiteUrl, p_description: valid.description, ...optionalSubmissionArgs(input) });
    if (error) throw error;
    const id = data as string;
    const rows = await this.mine();
    const saved = rows.find((row) => row.id === id);
    if (!saved) throw new Error('The submission was not visible in your account after saving. Check My submissions before retrying.');
    return saved;
  },

  async update(id: string, input: AiToolInput) {
    assertToolkitCapability('submissionEdits');
    const valid = validateToolInput(input);
    const userId = await currentUserId();
    const { data: before, error: readError } = await v2().from('tools').select('id,submitted_by,use_cases,pricing_model,pricing_details').eq('id', id).eq('submitted_by', userId).single();
    if (readError) throw readError;
    const existing = before as { id: string; submitted_by: string; use_cases: string | null; pricing_model: string | null; pricing_details: string | null };
    const args = optionalSubmissionArgs({
      ...input,
      useCases: input.useCases?.trim() ? input.useCases : existing.use_cases || undefined,
      pricing: input.pricing?.trim() ? input.pricing : existing.pricing_model || undefined,
      pricingDetails: input.pricingDetails?.trim() ? input.pricingDetails : existing.pricing_details || undefined,
    });
    const { data, error } = await v2().rpc('update_ai_tool', { p_tool_id: id, p_name: valid.name, p_url: valid.websiteUrl, p_description: valid.description, ...args });
    if (error) throw error;
    if (data !== id) throw new Error('The tool update was not confirmed.');
    const rows = await this.mine();
    const saved = rows.find((row) => row.id === id);
    if (!saved) throw new Error('The updated submission is not visible to your account.');
    return saved;
  },

  async mine(): Promise<AiToolSubmission[]> {
    const userId = await currentUserId();
    const { data, error } = await v2().from('tools').select('id,slug,name,description,website_url,use_cases,pricing_model,pricing_details,verification_status')
      .eq('submitted_by', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as AiToolSubmission[];
  },

  async studentDiscounts(): Promise<StudentDiscount[]> {
    await currentUserId();
    const { data, error } = await v2().from('tool_offers').select('id,tool_id,title,description,eligibility,redemption_url,expires_at')
      .eq('verification_status', 'verified').or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('expires_at', { ascending: true, nullsFirst: false });
    if (error) throw error;
    const offers = (data || []) as { id: string; tool_id: string; title: string; description: string | null; eligibility: string | null; redemption_url: string | null; expires_at: string | null }[];
    const ids = [...new Set(offers.map((row) => row.tool_id))];
    if (!ids.length) return [];
    const { data: tools, error: toolsError } = await v2().from('tools').select('id,name,website_url,logo_url').in('id', ids);
    if (toolsError) throw toolsError;
    const providers = new Map(((tools || []) as { id: string; name: string; website_url: string; logo_url: string | null }[]).map((row) => [row.id, row]));
    return offers.flatMap((row) => { const provider = providers.get(row.tool_id); return provider ? [{ id: row.id, toolId: row.tool_id, toolName: provider.name, providerWebsiteUrl: provider.website_url, providerLogoUrl: provider.logo_url, title: row.title, description: row.description, eligibility: row.eligibility, redemptionUrl: row.redemption_url, expiresAt: row.expires_at }] : []; });
  },
};
