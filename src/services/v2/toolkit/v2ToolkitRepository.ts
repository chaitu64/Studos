import type { Database, Tables } from '../../../../report/database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { V2_TOOLKIT_DATABASE_WRITES_APPROVED, V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED, V2_TOOL_EDIT_DATABASE_WRITES_APPROVED, V2_TOOL_OFFER_DATABASE_WRITES_APPROVED, assertV2ToolkitWritesBlocked } from './v2ToolkitFlags';
import { ownerScopedOfferRead, toolkitMutationRpc, type OwnerScopedOfferRow } from './v2ToolkitMutationContract';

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
export type ToolkitOfferSubmission = ToolkitOffer & { submitted_by: string; tool_name: string | null };
export type ToolkitReview = Pick<ReviewRow, 'id' | 'tool_id' | 'author_id' | 'rating' | 'use_case' | 'review_text' | 'status' | 'created_at' | 'updated_at'>;
export type ToolkitReviewSummary = Database['studos_v2']['Functions']['get_tool_review_summaries']['Returns'][number];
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
export type ToolkitSubmission = Pick<ToolRow, 'id' | 'name' | 'slug' | 'description' | 'website_url' | 'logo_url' | 'pricing_model' | 'verification_status' | 'created_at' | 'updated_at'> & { submitted_by: string | null; category_id: string | null };

const PAGE_SIZE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOOL_COLUMNS = 'id,name,slug,description,website_url,logo_url,pricing_model,submitted_by,verification_status,created_at,updated_at';

function boundedLimit(limit?: number) { return Math.max(1, Math.min(50, Math.floor(limit || PAGE_SIZE))); }
function canonicalId(id: string) { if (!UUID.test(id)) throw new Error('Invalid Toolkit ID.'); return id; }
function returnedId(id: string | null, label: string) { if (!id) throw new Error(`${label} returned no record ID.`); return canonicalId(id); }
function normalizedTimestamp(value: string | null) {
  if (!value?.trim()) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) throw new Error('Enter a valid offer expiration date and time.');
  return new Date(timestamp).toISOString();
}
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

  async reviewSummaries(toolIds: string[]): Promise<ToolkitReviewSummary[]> {
    await currentUserId();
    const ids = [...new Set(toolIds.map(canonicalId))];
    if (!ids.length) return [];
    // The deployed aggregate RPC caps each request at 50 IDs. Batch instead of
    // truncating so directory summaries remain complete on larger result pages.
    const summaries: ToolkitReviewSummary[] = [];
    for (let offset = 0; offset < ids.length; offset += 50) {
      const { data, error } = await v2ReadRepository.schema().rpc('get_tool_review_summaries', {
        p_tool_ids: ids.slice(offset, offset + 50),
      });
      if (error) throw error;
      summaries.push(...(data || []));
    }
    return summaries;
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
    const { data, error } = await v2ReadRepository.schema().from('tools').select('id,name,slug,description,website_url,logo_url,pricing_model,verification_status,submitted_by,created_at,updated_at,tool_category_links(category_id)')
      .eq('submitted_by', userId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50);
    if (error) throw error;
    return (data || []).map((row) => ({ ...row, category_id: row.tool_category_links?.[0]?.category_id ?? null }));
  },

  async submitTool(input: { name: string; slug: string; websiteUrl: string; description: string; pricingModel: string | null; logoUrl: string | null; categoryId: string }): Promise<ToolkitSubmission> {
    if (!V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED) throw new Error('Tool submission is disabled until authenticated V2 persistence and ownership tests pass.');
    const userId = await currentUserId();
    const normalized = {
      name: input.name.trim(), slug: input.slug.trim(), websiteUrl: input.websiteUrl.trim(),
      description: input.description.trim(), pricingModel: input.pricingModel?.trim() || null,
      logoUrl: input.logoUrl?.trim() || null, categoryId: canonicalId(input.categoryId),
    };
    if (!normalized.name || normalized.name.length > 150 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized.slug) || normalized.slug.length > 150 ||
      !/^https:\/\/[^\s]+$/i.test(normalized.websiteUrl) || normalized.websiteUrl.length > 2048 || normalized.description.length > 5000 || (normalized.pricingModel?.length || 0) > 100 ||
      (normalized.logoUrl !== null && (!/^https:\/\/[^\s]+$/i.test(normalized.logoUrl) || normalized.logoUrl.length > 2048))) {
      throw new Error('Tool fields must include a valid name, slug, HTTPS website, description, pricing model, optional HTTPS logo, and category.');
    }
    const { data: category, error: categoryError } = await v2ReadRepository.schema().from('tool_categories').select('id').eq('id', normalized.categoryId).maybeSingle();
    if (categoryError) throw categoryError;
    if (!category) throw new Error('Choose a Toolkit category that is available in V2.');
    const findOwnedSlug = () => v2ReadRepository.schema().from('tools')
      .select('id,name,slug,description,website_url,logo_url,pricing_model,verification_status,submitted_by,created_at,updated_at,tool_category_links(category_id)')
      .eq('slug', normalized.slug).eq('submitted_by', userId).maybeSingle();
    const matchesRequest = (row: ToolkitSubmission | null) => Boolean(row && row.name === normalized.name && row.slug === normalized.slug &&
      row.description === normalized.description && row.website_url === normalized.websiteUrl && row.logo_url === normalized.logoUrl &&
      (row.pricing_model || null) === normalized.pricingModel && row.category_id === normalized.categoryId);
    const { data: prior, error: priorError } = await findOwnedSlug();
    if (priorError) throw priorError;
    // Makes a retry after a lost RPC response idempotent for this user's slug.
    if (prior) {
      const priorSubmission: ToolkitSubmission = { ...prior, category_id: prior.tool_category_links?.[0]?.category_id ?? null };
      if (matchesRequest(priorSubmission)) return priorSubmission;
      throw new Error('This account already has a tool submission with that slug. Use a different slug.');
    }
    const { data, error } = await toolkitMutationRpc().rpc('submit_tool_with_details', {
      p_name: normalized.name, p_slug: normalized.slug, p_url: normalized.websiteUrl,
      p_description: normalized.description, p_pricing: normalized.pricingModel,
      p_logo_url: normalized.logoUrl, p_category_id: normalized.categoryId,
    });
    if (error) {
      if (error.code === '23505') {
        const { data: raced, error: retryError } = await findOwnedSlug();
        if (retryError) throw retryError;
        if (raced) {
          const racedSubmission: ToolkitSubmission = { ...raced, category_id: raced.tool_category_links?.[0]?.category_id ?? null };
          if (matchesRequest(racedSubmission)) return racedSubmission;
        }
      }
      throw error;
    }
    const newToolId = returnedId(data, 'Tool submission');
    const { data: submitted, error: readError } = await v2ReadRepository.schema().from('tools')
      .select('id,name,slug,description,website_url,logo_url,pricing_model,verification_status,submitted_by,created_at,updated_at,tool_category_links(category_id)')
      .eq('id', newToolId).eq('submitted_by', userId).maybeSingle();
    if (readError) throw readError;
    if (!submitted || submitted.id !== newToolId || submitted.submitted_by !== userId) {
      throw new Error('The RPC returned a tool ID, but an owner-scoped V2 read could not confirm its persistence. Check your submissions before retrying.');
    }
    const result = { ...submitted, category_id: submitted.tool_category_links?.[0]?.category_id ?? null };
    if (!matchesRequest(result)) throw new Error('V2 returned the tool, but its saved fields do not match the submitted values. Refresh your submissions before retrying.');
    return result;
  },

  async updateTool(input: { toolId: string; name: string; websiteUrl: string; description: string; pricingModel: string | null; logoUrl: string | null; categoryId: string }): Promise<ToolkitSubmission> {
    if (!V2_TOOL_EDIT_DATABASE_WRITES_APPROVED) throw new Error('Tool editing remains disabled until authenticated ownership and cross-account tests pass.');
    const userId = await currentUserId();
    const toolId = canonicalId(input.toolId);
    const name = input.name.trim(); const websiteUrl = input.websiteUrl.trim(); const description = input.description.trim();
    const pricingModel = input.pricingModel?.trim() || null; const logoUrl = input.logoUrl?.trim() || null; const categoryId = canonicalId(input.categoryId);
    if (!name || name.length > 150 || !/^https:\/\/[^\s]+$/i.test(websiteUrl) || websiteUrl.length > 2048 || description.length > 5000 ||
      (pricingModel?.length || 0) > 100 || (logoUrl !== null && (!/^https:\/\/[^\s]+$/i.test(logoUrl) || logoUrl.length > 2048))) throw new Error('Tool fields are invalid.');
    const { data: before, error: beforeError } = await v2ReadRepository.schema().from('tools').select('id,submitted_by').eq('id', toolId).maybeSingle();
    if (beforeError) throw beforeError;
    if (!before || before.submitted_by !== userId) throw new Error('This tool is not available for editing by the signed-in account.');
    const { data: category, error: categoryError } = await v2ReadRepository.schema().from('tool_categories').select('id').eq('id', categoryId).maybeSingle();
    if (categoryError) throw categoryError;
    if (!category) throw new Error('Choose an available V2 category.');
    const { data, error } = await toolkitMutationRpc().rpc('update_submitted_tool', { p_tool_id: toolId, p_name: name, p_url: websiteUrl, p_description: description, p_pricing: pricingModel, p_logo_url: logoUrl, p_category_id: categoryId });
    if (error) throw error;
    if (returnedId(data, 'Tool update') !== toolId) throw new Error('The update RPC returned an unexpected tool ID.');
    const { data: saved, error: readError } = await v2ReadRepository.schema().from('tools').select('id,name,slug,description,website_url,logo_url,pricing_model,verification_status,submitted_by,created_at,updated_at,tool_category_links(category_id)').eq('id', toolId).eq('submitted_by', userId).maybeSingle();
    if (readError) throw readError;
    if (!saved) throw new Error('The updated tool could not be confirmed by an owner-scoped read.');
    const result = { ...saved, category_id: saved.tool_category_links?.[0]?.category_id ?? null };
    if (result.name !== name || result.website_url !== websiteUrl || result.description !== description || (result.pricing_model || null) !== pricingModel || result.logo_url !== logoUrl || result.category_id !== categoryId) throw new Error('The saved tool values did not match the submitted update.');
    return result;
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

  async submitOffer(input: { toolId: string; title: string; description: string | null; eligibility: string | null; redemptionUrl: string | null; expiresAt: string | null }): Promise<ToolkitOffer> {
    if (!V2_TOOL_OFFER_DATABASE_WRITES_APPROVED) throw new Error('Offer submission remains disabled until authenticated ownership and cross-account tests pass.');
    const toolId = canonicalId(input.toolId); await currentUserId();
    const title = input.title.trim(); const description = input.description?.trim() || null; const eligibility = input.eligibility?.trim() || null; const redemptionUrl = input.redemptionUrl?.trim() || null;
    const expiresAt = normalizedTimestamp(input.expiresAt);
    if (!title || title.length > 200 || (description?.length || 0) > 5000 || (eligibility?.length || 0) > 2000 || (redemptionUrl !== null && (!/^https:\/\/[^\s]+$/i.test(redemptionUrl) || redemptionUrl.length > 2048))) throw new Error('Offer details are invalid. Use a title and safe HTTPS redemption URL.');
    const priorOffers = await this.mySubmittedOffers(toolId);
    const prior = priorOffers.find((offer) => offer.title === title && (offer.description || null) === description && (offer.eligibility || null) === eligibility && (offer.redemption_url || null) === redemptionUrl && (offer.expires_at ? new Date(offer.expires_at).toISOString() : null) === expiresAt);
    if (prior) return prior;
    const { data, error } = await toolkitMutationRpc().rpc('submit_tool_offer', { p_tool_id: toolId, p_title: title, p_description: description, p_eligibility: eligibility, p_redemption_url: redemptionUrl, p_expires_at: expiresAt });
    if (error) throw error;
    const offerId = returnedId(data, 'Offer submission');
    const saved = await this.readOffer(offerId, { toolId, title, description, eligibility, redemptionUrl, expiresAt });
    return saved;
  },

  async mySubmittedOffers(toolId?: string): Promise<ToolkitOfferSubmission[]> {
    const userId = await currentUserId();
    let query = ownerScopedOfferRead().from('tool_offers')
      .select('id,tool_id,title,description,eligibility,redemption_url,expires_at,last_verified_at,verification_status,submitted_by')
      .eq('submitted_by', userId);
    if (toolId) query = query.eq('tool_id', canonicalId(toolId));
    const { data, error } = await query.order('id', { ascending: false }).limit(100);
    if (error) throw error;
    const rows: OwnerScopedOfferRow[] = data || [];
    if (!rows.length) return [];
    const toolIds = [...new Set(rows.map((row) => row.tool_id))];
    const { data: tools, error: toolError } = await v2ReadRepository.schema().from('tools').select('id,name').in('id', toolIds);
    if (toolError) throw toolError;
    const names = new Map((tools || []).map((row) => [row.id, row.name]));
    return rows.map((row) => ({ ...row, tool_name: names.get(row.tool_id) || null }));
  },

  async updateOffer(input: { offerId: string; title: string; description: string | null; eligibility: string | null; redemptionUrl: string | null; expiresAt: string | null }): Promise<ToolkitOffer> {
    if (!V2_TOOL_OFFER_DATABASE_WRITES_APPROVED) throw new Error('Offer editing remains disabled until authenticated ownership and cross-account tests pass.');
    const offerId = canonicalId(input.offerId); await currentUserId();
    const title = input.title.trim(); const description = input.description?.trim() || null; const eligibility = input.eligibility?.trim() || null; const redemptionUrl = input.redemptionUrl?.trim() || null;
    const expiresAt = normalizedTimestamp(input.expiresAt);
    if (!title || title.length > 200 || (description?.length || 0) > 5000 || (eligibility?.length || 0) > 2000 || (redemptionUrl !== null && (!/^https:\/\/[^\s]+$/i.test(redemptionUrl) || redemptionUrl.length > 2048))) throw new Error('Offer details are invalid. Use a title and safe HTTPS redemption URL.');
    const { data, error } = await toolkitMutationRpc().rpc('update_submitted_tool_offer', { p_offer_id: offerId, p_title: title, p_description: description, p_eligibility: eligibility, p_redemption_url: redemptionUrl, p_expires_at: expiresAt });
    if (error) throw error;
    if (returnedId(data, 'Offer update') !== offerId) throw new Error('The update RPC returned an unexpected offer ID.');
    const saved = await this.readOffer(offerId, { title, description, eligibility, redemptionUrl, expiresAt });
    return saved;
  },

  async readOffer(offerId: string, expected?: { toolId?: string; title?: string; description?: string | null; eligibility?: string | null; redemptionUrl?: string | null; expiresAt?: string | null }): Promise<ToolkitOffer> {
    canonicalId(offerId); const userId = await currentUserId();
    const { data, error } = await ownerScopedOfferRead().from('tool_offers')
      .select('id,tool_id,title,description,eligibility,redemption_url,expires_at,last_verified_at,verification_status,submitted_by')
      .eq('submitted_by', userId).eq('id', offerId).limit(1);
    if (error) throw error;
    const saved = data?.[0];
    if (!saved || saved.submitted_by !== userId) throw new Error('The offer RPC returned an ID, but an owner-scoped V2 read could not confirm the saved offer.');
    if ((expected?.toolId && saved.tool_id !== expected.toolId) || (expected?.title !== undefined && saved.title !== expected.title) ||
      (expected?.description !== undefined && (saved.description || null) !== expected.description) || (expected?.eligibility !== undefined && (saved.eligibility || null) !== expected.eligibility) ||
      (expected?.redemptionUrl !== undefined && (saved.redemption_url || null) !== expected.redemptionUrl) || (expected?.expiresAt !== undefined && (saved.expires_at ? new Date(saved.expires_at).toISOString() : null) !== expected.expiresAt)) {
      throw new Error('The saved offer values did not match the submitted values. Refresh Toolkit before retrying.');
    }
    return saved;
  },
};
