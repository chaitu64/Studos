import type { Tables } from '../../../../report/database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { V2_TOOLKIT_DATABASE_WRITES_APPROVED, assertV2ToolkitWritesBlocked } from './v2ToolkitFlags';

type ToolRow = Tables<{ schema: 'studos_v2' }, 'tools'>;
type CategoryRow = Tables<{ schema: 'studos_v2' }, 'tool_categories'>;
type OfferRow = Tables<{ schema: 'studos_v2' }, 'tool_offers'>;
type ReviewRow = Tables<{ schema: 'studos_v2' }, 'tool_reviews'>;
type BookmarkRow = Tables<{ schema: 'studos_v2' }, 'tool_bookmarks'>;

export type ToolkitCursor = { createdAt: string; id: string };
export type ToolkitBookmarkCursor = { createdAt: string; toolId: string };
export type ToolkitCategory = Pick<CategoryRow, 'id' | 'name' | 'slug'>;
export type ToolkitTool = Pick<ToolRow, 'id' | 'name' | 'slug' | 'description' | 'website_url' | 'logo_url' | 'pricing_model' | 'submitted_by' | 'verification_status' | 'created_at' | 'updated_at'> & {
  categories: ToolkitCategory[];
  activeOffers: ToolkitOffer[];
};
export type ToolkitOffer = Pick<OfferRow, 'id' | 'tool_id' | 'title' | 'description' | 'eligibility' | 'redemption_url' | 'expires_at' | 'last_verified_at' | 'verification_status'>;
export type ToolkitReview = Pick<ReviewRow, 'id' | 'tool_id' | 'author_id' | 'rating' | 'use_case' | 'review_text' | 'status' | 'created_at' | 'updated_at'>;
export type ToolkitToolPage = { items: ToolkitTool[]; nextCursor: ToolkitCursor | null; hasMore: boolean };
export type ToolkitReviewPage = { items: ToolkitReview[]; nextCursor: ToolkitCursor | null; hasMore: boolean };
export type ToolkitSavedPage = { items: ToolkitTool[]; nextCursor: ToolkitBookmarkCursor | null; hasMore: boolean };
export type ToolkitSearch = {
  search?: string;
  categoryId?: string | null;
  pricingModel?: string | null;
  freeOnly?: boolean;
  activeOfferOnly?: boolean;
  cursor?: ToolkitCursor | null;
  limit?: number;
};
export type ToolkitSubmission = Pick<ToolRow, 'id' | 'name' | 'slug' | 'description' | 'website_url' | 'pricing_model' | 'verification_status' | 'created_at' | 'updated_at'>;

const PAGE_SIZE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOOL_COLUMNS = 'id,name,slug,description,website_url,logo_url,pricing_model,submitted_by,verification_status,created_at,updated_at';

function boundedLimit(limit?: number) { return Math.max(1, Math.min(50, Math.floor(limit || PAGE_SIZE))); }
function canonicalId(id: string) { if (!UUID.test(id)) throw new Error('Invalid Toolkit ID.'); return id; }
function validateCursor(cursor?: ToolkitCursor | null) {
  if (cursor && (!UUID.test(cursor.id) || !Number.isFinite(Date.parse(cursor.createdAt)))) throw new Error('Invalid Toolkit page cursor.');
}
function validateBookmarkCursor(cursor?: ToolkitBookmarkCursor | null) {
  if (cursor && (!UUID.test(cursor.toolId) || !Number.isFinite(Date.parse(cursor.createdAt)))) throw new Error('Invalid saved-tool cursor.');
}
function normalizeTool(row: Pick<ToolRow, 'id' | 'name' | 'slug' | 'description' | 'website_url' | 'logo_url' | 'pricing_model' | 'submitted_by' | 'verification_status' | 'created_at' | 'updated_at'>): Omit<ToolkitTool, 'categories' | 'activeOffers'> {
  return { id: row.id, name: row.name, slug: row.slug, description: row.description, website_url: row.website_url, logo_url: row.logo_url,
    pricing_model: row.pricing_model, submitted_by: row.submitted_by, verification_status: row.verification_status, created_at: row.created_at, updated_at: row.updated_at };
}

function filterPattern(value: string) {
  // Search is sent through ilike() rather than interpolated into PostgREST .or().
  return `%${value.trim().replace(/[%_\\]/g, ' ').slice(0, 120)}%`;
}

async function toolRows(search: ToolkitSearch, searchColumn?: 'name' | 'description') {
  const v2 = v2ReadRepository.schema();
  let query = v2.from('tools').select(`${TOOL_COLUMNS},tool_category_links(category_id),tool_offers(id)`)
    .eq('verification_status', 'verified')
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(boundedLimit(search.limit) + 1);
  if (search.categoryId) {
    canonicalId(search.categoryId);
    query = query.eq('tool_category_links.category_id', search.categoryId).not('tool_category_links', 'is', null);
  }
  if (search.activeOfferOnly) query = query.eq('tool_offers.verification_status', 'verified').not('tool_offers', 'is', null);
  if (search.pricingModel) query = query.eq('pricing_model', search.pricingModel);
  if (search.freeOnly) query = query.ilike('pricing_model', '%free%');
  if (search.search?.trim() && searchColumn) query = query.ilike(searchColumn, filterPattern(search.search));
  if (search.cursor) {
    validateCursor(search.cursor);
    query = query.or(`created_at.lt.${search.cursor.createdAt},and(created_at.eq.${search.cursor.createdAt},id.lt.${search.cursor.id})`);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((row) => normalizeTool(row));
}

async function attachToolMetadata(tools: ReturnType<typeof normalizeTool>[]): Promise<ToolkitTool[]> {
  if (!tools.length) return [];
  const ids = [...new Set(tools.map((tool) => tool.id))];
  const v2 = v2ReadRepository.schema();
  const [links, offers] = await Promise.all([
    v2.from('tool_category_links').select('tool_id,category_id').in('tool_id', ids),
    v2.from('tool_offers').select('id,tool_id,title,description,eligibility,redemption_url,expires_at,last_verified_at,verification_status')
      .in('tool_id', ids).eq('verification_status', 'verified').order('expires_at', { ascending: true, nullsFirst: false }),
  ]);
  if (links.error) throw links.error;
  if (offers.error) throw offers.error;
  const categoryIds = [...new Set((links.data || []).map((link) => link.category_id))];
  const categories = categoryIds.length
    ? await v2.from('tool_categories').select('id,name,slug').in('id', categoryIds)
    : { data: [], error: null };
  if (categories.error) throw categories.error;
  const categoryById = new Map((categories.data || []).map((category) => [category.id, category]));
  const linksByTool = new Map<string, ToolkitCategory[]>();
  for (const link of links.data || []) {
    const category = categoryById.get(link.category_id);
    if (category) linksByTool.set(link.tool_id, [...(linksByTool.get(link.tool_id) || []), category]);
  }
  const offersByTool = new Map<string, ToolkitOffer[]>();
  for (const offer of offers.data || []) offersByTool.set(offer.tool_id, [...(offersByTool.get(offer.tool_id) || []), offer]);
  return tools.map((tool) => ({ ...tool, categories: linksByTool.get(tool.id) || [], activeOffers: offersByTool.get(tool.id) || [] }));
}

async function currentUserId() {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to use the Student Toolkit.');
  return user.id;
}

export const v2ToolkitRepository = {
  async categories(): Promise<ToolkitCategory[]> {
    await currentUserId();
    const { data, error } = await v2ReadRepository.schema().from('tool_categories').select('id,name,slug').order('name').limit(200);
    if (error) throw error;
    return data || [];
  },

  async tools(search: ToolkitSearch = {}): Promise<ToolkitToolPage> {
    await currentUserId();
    validateCursor(search.cursor);
    const pageSize = boundedLimit(search.limit);
    const term = search.search?.trim();
    const rawRows = term
      ? (await Promise.all([toolRows(search, 'name'), toolRows(search, 'description')])).flat()
      : await toolRows(search);
    const unique = [...new Map(rawRows.map((row) => [row.id, row])).values()]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
    const hasMore = unique.length > pageSize;
    const selected = unique.slice(0, pageSize);
    const items = await attachToolMetadata(selected);
    const last = selected[selected.length - 1];
    return { items, nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null, hasMore };
  },

  async tool(toolId: string): Promise<ToolkitTool | null> {
    canonicalId(toolId);
    await currentUserId();
    const { data, error } = await v2ReadRepository.schema().from('tools').select(TOOL_COLUMNS).eq('id', toolId).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const [tool] = await attachToolMetadata([normalizeTool(data)]);
    return tool || null;
  },

  async reviewPage(toolId: string, cursor: ToolkitCursor | null = null, limit = PAGE_SIZE): Promise<ToolkitReviewPage> {
    canonicalId(toolId); validateCursor(cursor); await currentUserId();
    const pageSize = boundedLimit(limit);
    let query = v2ReadRepository.schema().from('tool_reviews').select('id,tool_id,author_id,rating,use_case,review_text,status,created_at,updated_at')
      .eq('tool_id', toolId).eq('status', 'approved').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1);
    if (cursor) query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`);
    const { data, error } = await query;
    if (error) throw error;
    const rows = data || []; const hasMore = rows.length > pageSize; const items = rows.slice(0, pageSize); const last = items[items.length - 1];
    return { items, hasMore, nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null };
  },

  async myReview(toolId: string): Promise<ToolkitReview | null> {
    canonicalId(toolId); const userId = await currentUserId();
    const { data, error } = await v2ReadRepository.schema().from('tool_reviews').select('id,tool_id,author_id,rating,use_case,review_text,status,created_at,updated_at')
      .eq('tool_id', toolId).eq('author_id', userId).maybeSingle();
    if (error) throw error;
    return data;
  },

  async reviewSummaries(_toolIds: string[]): Promise<never> {
    throw new Error('Toolkit rating summaries are unavailable: the exported database has no authorized aggregate function.');
  },

  async bookmarkedToolIds(toolIds: string[]): Promise<string[]> {
    const userId = await currentUserId();
    const ids = [...new Set(toolIds.filter((id) => UUID.test(id)))].slice(0, 50);
    if (!ids.length) return [];
    const { data, error } = await v2ReadRepository.schema().from('tool_bookmarks').select('tool_id').eq('user_id', userId).in('tool_id', ids);
    if (error) throw error;
    return (data || []).map((row) => row.tool_id);
  },

  async savedTools(cursor: ToolkitBookmarkCursor | null = null, limit = PAGE_SIZE): Promise<ToolkitSavedPage> {
    const userId = await currentUserId(); validateBookmarkCursor(cursor);
    const pageSize = boundedLimit(limit);
    let query = v2ReadRepository.schema().from('tool_bookmarks').select('user_id,tool_id,created_at').eq('user_id', userId)
      .order('created_at', { ascending: false }).order('tool_id', { ascending: false }).limit(pageSize + 1);
    if (cursor) query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},tool_id.lt.${cursor.toolId})`);
    const { data, error } = await query;
    if (error) throw error;
    const rows = data || []; const hasMore = rows.length > pageSize; const selected = rows.slice(0, pageSize);
    const ids = selected.map((row: BookmarkRow) => row.tool_id);
    const tools = ids.length
      ? await v2ReadRepository.schema().from('tools').select(TOOL_COLUMNS).in('id', ids)
      : { data: [], error: null };
    if (tools.error) throw tools.error;
    const byId = new Map((tools.data || []).map((row) => [row.id, normalizeTool(row)]));
    const available = ids.flatMap((id) => { const tool = byId.get(id); return tool ? [tool] : []; });
    const items = await attachToolMetadata(available);
    const last = selected[selected.length - 1];
    return { items, hasMore, nextCursor: hasMore && last ? { createdAt: last.created_at, toolId: last.tool_id } : null };
  },

  async mySubmissions(): Promise<ToolkitSubmission[]> {
    const userId = await currentUserId();
    const { data, error } = await v2ReadRepository.schema().from('tools').select('id,name,slug,description,website_url,pricing_model,verification_status,created_at,updated_at')
      .eq('submitted_by', userId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50);
    if (error) throw error;
    return data || [];
  },

  async submitTool(_input: { name: string; slug: string; websiteUrl: string; description: string; pricingModel: string | null }): Promise<string> {
    if (!V2_TOOLKIT_DATABASE_WRITES_APPROVED) return assertV2ToolkitWritesBlocked();
    const { data, error } = await v2ReadRepository.schema().rpc('submit_tool', {
      p_name: _input.name, p_slug: _input.slug, p_url: _input.websiteUrl, p_description: _input.description, p_pricing: _input.pricingModel || undefined,
    });
    if (error) throw error;
    return data;
  },

  async submitReview(_input: { toolId: string; rating: number; useCase: string | null; review: string | null }): Promise<string> {
    if (!V2_TOOLKIT_DATABASE_WRITES_APPROVED) return assertV2ToolkitWritesBlocked();
    const { data, error } = await v2ReadRepository.schema().rpc('submit_tool_review', {
      p_tool_id: canonicalId(_input.toolId), p_rating: _input.rating, p_use_case: _input.useCase || undefined, p_review: _input.review || undefined,
    });
    if (error) throw error;
    return data;
  },

  async setBookmark(_toolId: string, _enabled: boolean): Promise<boolean> {
    if (!V2_TOOLKIT_DATABASE_WRITES_APPROVED) return assertV2ToolkitWritesBlocked();
    const { data, error } = await v2ReadRepository.schema().rpc('set_tool_bookmark', { p_tool_id: canonicalId(_toolId), p_enabled: _enabled });
    if (error) throw error;
    return data;
  },

  async report(_input: { targetType: 'tool' | 'tool_review'; targetId: string; reason: string; details: string | null }): Promise<string> {
    if (!V2_TOOLKIT_DATABASE_WRITES_APPROVED) return assertV2ToolkitWritesBlocked();
    const { data, error } = await v2ReadRepository.schema().rpc('submit_report', {
      p_target_type: _input.targetType, p_target_id: canonicalId(_input.targetId), p_reason: _input.reason, p_details: _input.details || undefined,
    });
    if (error) throw error;
    return data;
  },

  submitOffer(): never { throw new Error('Student offer submissions are unavailable: no V2 offer-submission function is exported.'); },
};
