import type { Tables } from '../../../types/v2Database.generated';
import { requireSupabase } from '../../shared/supabase';
import { notifySavedContentChanged } from '../../shared/events/savedContentEvents';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { requireV2WriteAuthority } from '../core/v2WriteAuthority';
import { v2ContentWriteRepository, V2ContentDraft } from '../content/v2ContentWriteRepository';
import type { StudentService, StudentSpotlight } from '../../homeDiscoveryData';
import { buildV2ServicePayload } from './v2ServicePayload.mjs';
import { resolveV2ServiceCategoryById } from './v2ServiceCategory.mjs';

type Content = Tables<{ schema: 'studos_v2' }, 'contents'>;
type Detail = Tables<{ schema: 'studos_v2' }, 'service_details'>;
type Profile = Tables<{ schema: 'studos_v2' }, 'profiles'>;
type Category = Tables<{ schema: 'studos_v2' }, 'categories'>;
type ServiceContent = Content & { service_details: Detail | Detail[] };
export type V2ServiceCategory = Pick<Category, 'id' | 'name' | 'slug' | 'parent_id'>;

const CONTENT_COLUMNS = 'id,author_id,content_type,title,description,category_id,visibility,institution_id,status,created_at,published_at,deleted_at,updated_at';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pendingDrafts = new Map<string, { draft: V2ContentDraft; publishedId?: string; snapshot: string }>();
const serviceSchema = () => v2ReadRepository.schema() as unknown as { from: (table: string) => any };

function details(row: ServiceContent): Detail | null {
  return Array.isArray(row.service_details) ? row.service_details[0] || null : row.service_details;
}

async function mapServices(rows: ServiceContent[]): Promise<StudentService[]> {
  if (!rows.length) return [];
  const db = requireSupabase();
  const authorIds = [...new Set(rows.map((row) => row.author_id))];
  const categoryIds = [...new Set(rows.map((row) => row.category_id).filter((id): id is string => Boolean(id)))];
  const [profileResult, categoryResult, bookmarkResult] = await Promise.all([
    v2ReadRepository.schema().from('profiles').select('auth_user_id,username,first_name,middle_name,last_name,college,branch,degree,study_year,avatar_url,bio').in('auth_user_id', authorIds),
    categoryIds.length ? v2ReadRepository.schema().from('categories').select('id,name,slug,parent_id').in('id', categoryIds) : Promise.resolve({ data: [], error: null }),
    db.auth.getUser(),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (categoryResult.error) throw categoryResult.error;
  if (bookmarkResult.error) throw bookmarkResult.error;
  const userId = bookmarkResult.data.user?.id;
  const bookmarkQuery = userId
    ? await v2ReadRepository.schema().from('bookmarks').select('content_id').eq('user_id', userId).in('content_id', rows.map((row) => row.id))
    : { data: [], error: null };
  if (bookmarkQuery.error) throw bookmarkQuery.error;
  const evidenceByService = new Map<string, NonNullable<StudentService['portfolioEvidence']>>();
  try {
    const links = await serviceSchema().from('service_portfolio_evidence').select('id,service_content_id,evidence_content_id,sort_order').in('service_content_id', rows.map((row) => row.id)).order('sort_order');
    if (links.error) throw links.error;
    const evidenceIds: string[] = [...new Set<string>((links.data || []).map((link: any) => String(link.evidence_content_id)))];
    if (evidenceIds.length) {
      const evidenceRows = await v2ReadRepository.schema().from('contents').select('id,title,description,content_type,author_id').in('id', evidenceIds).in('content_type', ['project', 'achievement']).eq('status', 'published').is('deleted_at', null);
      if (evidenceRows.error) throw evidenceRows.error;
      const [projects, achievements] = await Promise.all([
        v2ReadRepository.schema().from('project_details').select('content_id,github_url,demo_url').in('content_id', evidenceIds),
        v2ReadRepository.schema().from('achievement_details').select('content_id,credential_url').in('content_id', evidenceIds),
      ]);
      if (projects.error) throw projects.error;
      if (achievements.error) throw achievements.error;
      const linksByContentId = new Map<string, string[]>();
      for (const project of projects.data || []) linksByContentId.set(project.content_id, [project.github_url, project.demo_url].filter((url): url is string => Boolean(url)));
      for (const achievement of achievements.data || []) if (achievement.credential_url) linksByContentId.set(achievement.content_id, [achievement.credential_url]);
      for (const link of links.data || []) {
        const content = evidenceRows.data?.find((candidate: any) => candidate.id === (link as any).evidence_content_id);
        const service = rows.find((candidate) => candidate.id === (link as any).service_content_id);
        if (!content || !service || content.author_id !== service.author_id) continue;
        const bucket = evidenceByService.get(service.id) || [];
        bucket.push({ id: content.id, title: content.title, description: content.description || '', contentType: content.content_type as 'project' | 'achievement', authorId: content.author_id, links: linksByContentId.get(content.id) || [] });
        evidenceByService.set(service.id, bucket);
      }
    }
  } catch (cause) {
    // Portfolio links are optional. Keep valid service listings visible if this
    // separately authorized evidence lookup is unavailable.
    if (__DEV__) console.warn('[V2 services] Optional portfolio evidence could not be loaded', { code: (cause as any)?.code, message: cause instanceof Error ? cause.message : 'Request failed', details: (cause as any)?.details, hint: (cause as any)?.hint });
  }
  const profiles = new Map((profileResult.data || []).map((profile: Pick<Profile, 'auth_user_id' | 'first_name' | 'middle_name' | 'last_name' | 'username' | 'college' | 'branch' | 'degree' | 'study_year' | 'avatar_url' | 'bio'>) => [profile.auth_user_id, profile]));
  const categories = new Map((categoryResult.data || []).map((category: Pick<Category, 'id' | 'name' | 'slug' | 'parent_id'>) => [category.id, category]));
  const saved = new Set((bookmarkQuery.data || []).map((item) => item.content_id));
  return rows.flatMap((row) => {
    const detail = details(row);
    if (!detail) return [];
    const profile = profiles.get(row.author_id);
    const provider: StudentSpotlight = {
      id: row.author_id,
      identity: { type: 'real', id: row.author_id },
      isDemo: false,
      name: [profile?.first_name, profile?.middle_name, profile?.last_name].filter(Boolean).join(' ') || 'STUDOS member',
      username: profile?.username || null,
      avatar: profile?.avatar_url || '',
      college: profile?.college || '', degree: profile?.degree || '', branch: profile?.branch || '',
      studyYear: profile?.study_year == null ? '' : String(profile.study_year),
      branchYear: [profile?.college, profile?.degree, profile?.branch, profile?.study_year ? `Year ${profile.study_year}` : ''].filter(Boolean).join(' · '),
      role: profile?.branch || profile?.degree || 'Student', intro: profile?.bio || '', skills: [], currentWork: '',
    };
    const category = row.category_id ? categories.get(row.category_id) : undefined;
    return [{
      id: row.id, source: 'v2' as const, title: row.title, description: row.description || '', provider,
      skills: detail.skills || [],
      availability: detail.is_available ? 'Available' : 'Unavailable', deliveryMode: detail.delivery_mode, pricingType: detail.pricing_type,
      currency: detail.currency || 'INR',
      deliveryDaysMin: detail.delivery_days_min,
      deliveryDaysMax: detail.delivery_days_max,
      revisionsIncluded: detail.revisions_included,
      deliverables: detail.deliverables,
      exclusions: detail.exclusions,
      portfolioEvidence: evidenceByService.get(row.id) || [],
      category: category?.name || category?.slug || '', categoryId: row.category_id || undefined,
      startingPrice: detail.price_amount == null ? undefined : Number(detail.price_amount),
      createdAt: row.published_at || row.created_at, isActive: detail.is_available,
      isSavedByViewer: saved.has(row.id), visibility: row.visibility === 'private' ? 'private' as const : row.visibility === 'institution' ? 'institution' as const : 'public' as const,
    }];
  });
}

async function queryServices(options: { id?: string; authorId?: string; offset?: number; limit?: number; publicOnly?: boolean } = {}) {
  const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in before reading student services.');
  const offset = Math.max(0, options.offset || 0);
  const limit = Math.min(50, Math.max(1, options.limit || 24));
  let query = v2ReadRepository.schema().from('contents')
    // Do not embed service_portfolio_evidence here: it has two foreign keys to
    // contents, so PostgREST can report an ambiguous relationship. Evidence is
    // loaded independently by serviceEvidence().
    .select(`${CONTENT_COLUMNS},service_details!inner(*)`)
    .eq('content_type', 'service').eq('status', 'published').is('deleted_at', null)
    .order('published_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false });
  if (options.id) query = query.eq('id', options.id);
  if (options.authorId) query = query.eq('author_id', options.authorId);
  if (options.publicOnly) query = query.eq('visibility', 'public').eq('service_details.is_available', true);
  query = query.range(offset, offset + limit - 1);
  const { data, error } = await query;
  if (error) {
    if (__DEV__) console.error('[V2 services] Discovery query failed', { operation: 'list services', code: error.code, message: error.message, details: error.details, hint: error.hint });
    throw error;
  }
  return mapServices((data || []) as unknown as ServiceContent[]);
}

export type V2ServiceInput = {
  title: string;
  description: string;
  categoryId: string;
  priceFrom?: number | null;
  pricingType?: 'free' | 'fixed' | 'hourly' | 'negotiable';
  visibility?: 'public' | 'private' | 'institution';
  deliveryMode?: string;
  currency?: string;
  isAvailable?: boolean;
  deliveryDaysMin?: number | null;
  deliveryDaysMax?: number | null;
  revisionsIncluded?: number | null;
  deliverables?: string | null;
  exclusions?: string | null;
  skills?: string[];
  evidenceIds?: string[];
  mediaAssets?: import('expo-image-picker').ImagePickerAsset[];
};

type V2ServiceEvidenceOption = { id: string; title: string; contentType: 'project' | 'achievement'; createdAt: string };
export type V2ServiceRequest = {
  id: string; serviceContentId: string; requesterId: string; message: string; status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: string; respondedAt: string | null; serviceTitle: string; serviceId: string; counterparty: StudentSpotlight;
};

export const v2StudentServicesRepository = {
  async ownedEvidenceOptions(): Promise<V2ServiceEvidenceOption[]> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to choose portfolio work.');
    const { data, error } = await v2ReadRepository.schema().from('contents')
      .select('id,title,content_type,created_at').eq('author_id', user.id)
      .in('content_type', ['project', 'achievement']).eq('status', 'published')
      .eq('visibility', 'public').is('deleted_at', null).order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    return (data || []).map((row) => ({ id: row.id, title: row.title, contentType: row.content_type as 'project' | 'achievement', createdAt: row.created_at }));
  },
  async setPortfolioEvidence(serviceId: string, evidenceIds: string[]) {
    requireV2WriteAuthority('service');
    if (!UUID.test(serviceId) || evidenceIds.some((id) => !UUID.test(id))) throw new Error('Invalid service or portfolio item ID.');
    const { data, error } = await v2ReadRepository.schema().rpc('set_service_portfolio_evidence', { p_service_content_id: serviceId, p_evidence_ids: evidenceIds });
    if (error) throw error;
    return data;
  },
  async listRequests(direction: 'sent' | 'received'): Promise<V2ServiceRequest[]> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view service requests.');
    const schema = serviceSchema();
    let requestQuery = schema.from('service_interest_requests').select('id,service_content_id,requester_id,message,status,created_at,responded_at').order('created_at', { ascending: false }).limit(200);
    if (direction === 'sent') requestQuery = requestQuery.eq('requester_id', user.id);
    else {
      const mine = await v2ReadRepository.schema().from('contents').select('id').eq('author_id', user.id).eq('content_type', 'service').is('deleted_at', null).limit(200);
      if (mine.error) throw mine.error;
      const ids = (mine.data || []).map((row) => row.id);
      if (!ids.length) return [];
      requestQuery = requestQuery.in('service_content_id', ids);
    }
    const { data, error } = await requestQuery;
    if (error) throw error;
    const requests = data || [];
    if (!requests.length) return [];
    const services = new Map<string, StudentService>();
    const serviceIds: string[] = [...new Set<string>(requests.map((request: any) => String(request.service_content_id)))];
    await Promise.all(serviceIds.map(async (id) => {
      const service = await this.getServiceById(id);
      if (service) services.set(id, service);
    }));
    const counterpartIds = [...new Set<string>(requests.map((request: any) => (direction === 'sent' ? services.get(request.service_content_id)?.provider.id : request.requester_id) as string | undefined).filter((id: string | undefined): id is string => Boolean(id)))];
    const { data: profiles, error: profileError } = counterpartIds.length
      ? await v2ReadRepository.schema().from('profiles').select('auth_user_id,username,first_name,middle_name,last_name,college,branch,degree,study_year,avatar_url,bio').in('auth_user_id', counterpartIds)
      : { data: [], error: null };
    if (profileError) throw profileError;
    const profileById = new Map((profiles || []).map((profile: any) => [profile.auth_user_id, profile]));
    return requests.flatMap((request: any) => {
      const service = services.get(request.service_content_id);
      const otherId = direction === 'sent' ? service?.provider.id : request.requester_id;
      if (!service || !otherId) return [];
      const profile = profileById.get(otherId);
      const counterparty: StudentSpotlight = {
        id: otherId, identity: { type: 'real', id: otherId }, isDemo: false,
        name: [profile?.first_name, profile?.middle_name, profile?.last_name].filter(Boolean).join(' ') || 'STUDOS member',
        username: profile?.username || null,
        avatar: profile?.avatar_url || '', college: profile?.college || '', degree: profile?.degree || '', branch: profile?.branch || '',
        studyYear: profile?.study_year == null ? '' : String(profile.study_year), branchYear: [profile?.college, profile?.degree, profile?.branch].filter(Boolean).join(' · '),
        role: profile?.branch || profile?.degree || 'Student', intro: profile?.bio || '', skills: [], currentWork: '',
      };
      return [{ id: request.id, serviceContentId: request.service_content_id, requesterId: request.requester_id, message: request.message, status: request.status as V2ServiceRequest['status'], createdAt: request.created_at, respondedAt: request.responded_at, serviceTitle: service.title, serviceId: service.id, counterparty }];
    });
  },
  async transitionRequest(requestId: string, status: 'accepted' | 'declined' | 'cancelled') {
    requireV2WriteAuthority('service');
    if (!UUID.test(requestId)) throw new Error('Invalid service request ID.');
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to respond to this request.');
    const schema = serviceSchema();
    const current = await schema.from('service_interest_requests').select('id,service_content_id,requester_id,status').eq('id', requestId).maybeSingle();
    if (current.error) throw current.error;
    if (!current.data || current.data.status !== 'pending') throw new Error('This request is no longer pending. Refresh the request list.');
    const service = await this.getServiceById(current.data.service_content_id);
    const isRequester = current.data.requester_id === user.id;
    if (status === 'cancelled' ? !isRequester : !service || service.provider.id !== user.id) throw new Error('Your account cannot make this request transition.');
    const result = await schema.from('service_interest_requests').update({ status, responded_at: new Date().toISOString() }).eq('id', requestId).eq('status', 'pending').select('id,status,responded_at').maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('The request changed before this action completed. Refresh and try again.');
    return result.data;
  },
  async openAcceptedConversation(requestId: string) {
    if (!UUID.test(requestId)) throw new Error('Invalid service request ID.');
    const { data, error } = await v2ReadRepository.schema().rpc('open_accepted_service_conversation', { p_request_id: requestId });
    if (error) throw error;
    if (typeof data !== 'string' || !UUID.test(data)) throw new Error('The database did not return a valid conversation ID.');
    return data;
  },
  async listServiceCategories(preserveExistingId?: string): Promise<V2ServiceCategory[]> {
    const { data: root, error: rootError } = await v2ReadRepository.schema().from('categories').select('id').eq('slug', 'student-services').maybeSingle();
    if (rootError) throw rootError;
    let categories: V2ServiceCategory[] = [];
    if (root) {
      const { data, error } = await v2ReadRepository.schema().from('categories')
        .select('id,name,slug,parent_id').eq('parent_id', root.id).order('name', { ascending: true }).limit(100);
      if (error) throw error;
      categories = (data || []) as V2ServiceCategory[];
    }
    // Also recognize an already-provisioned service namespace when its optional
    // parent has not been created. The fixed prefix is an explicit classification,
    // not a fuzzy match against academic or general content categories.
    if (!categories.length) {
      const { data, error } = await v2ReadRepository.schema().from('categories')
        .select('id,name,slug,parent_id').like('slug', 'service-%').order('name', { ascending: true }).limit(100);
      if (error) throw error;
      categories = (data || []) as V2ServiceCategory[];
    }
    // Preserve a pre-existing service relationship while editing, even when it
    // predates the dedicated service taxonomy. Existing IDs are never rewritten.
    if (preserveExistingId && !categories.some((category) => category.id === preserveExistingId)) {
      const { data, error } = await v2ReadRepository.schema().from('categories')
        .select('id,name,slug,parent_id').eq('id', preserveExistingId).maybeSingle();
      if (error) throw error;
      if (data) categories.push(data as V2ServiceCategory);
    }
    return categories;
  },
  async listServices(options: { offset?: number; limit?: number; authorId?: string } = {}) {
    return queryServices({ ...options, publicOnly: true });
  },
  async pendingInterestServiceIds(): Promise<string[]> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to check your service requests.');
    const result = await serviceSchema().from('service_interest_requests')
      .select('service_content_id').eq('requester_id', user.id).eq('status', 'pending').limit(500);
    if (result.error) throw result.error;
    const rows = (result.data || []) as { service_content_id: string }[];
    return [...new Set(rows.map((row) => row.service_content_id))];
  },
  async listMyServices(authorId?: string) {
    const { data: { user }, error } = await requireSupabase().auth.getUser();
    if (error) throw error;
    if (!user) throw new Error('Sign in to view your services.');
    if (authorId && authorId !== user.id) throw new Error('You can only load your own private service list.');
    return queryServices({ authorId: user.id, limit: 50 });
  },
  async getServiceById(id: string) {
    if (!UUID.test(id)) throw new Error('Invalid V2 service ID.');
    const rows = await queryServices({ id, limit: 1 });
    return rows[0] || null;
  },
  async createInterestRequest(serviceId: string, message: string) {
    const text = message.trim();
    if (!text) throw new Error('Write a message before sending your request.');
    const service = await this.getServiceById(serviceId);
    if (!service) throw new Error('This service is unavailable.');
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to contact this provider.');
    if (user.id === service.provider.id) throw new Error('You cannot request your own service.');
    const v2 = v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>;
    const existing = await v2.from('service_interest_requests').select('id,status').eq('service_content_id', serviceId).eq('requester_id', user.id).eq('status', 'pending').maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) throw new Error('You already have a pending request for this service.');
    const result = await v2.from('service_interest_requests').insert({ service_content_id: serviceId, requester_id: user.id, message: text, status: 'pending' }).select('id,status,created_at').single();
    if (result.error?.code === '23505') throw new Error('You already have a pending request for this service.');
    if (result.error) throw result.error;
    return result.data;
  },
  async serviceEvidence(serviceId: string) {
    const v2 = v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>;
    const evidence = await v2.from('service_portfolio_evidence').select('evidence_content_id,sort_order').eq('service_content_id', serviceId).order('sort_order');
    if (evidence.error) throw evidence.error;
    const ids = (evidence.data || []).map((row: any) => row.evidence_content_id);
    if (!ids.length) return [];
    const rows = await v2.from('contents').select('id,title,description,content_type,author_id,visibility,status').in('id', ids).in('content_type', ['project','achievement']).eq('status','published').is('deleted_at',null);
    if (rows.error) throw rows.error;
    return (evidence.data || []).flatMap((link: any) => { const row = rows.data?.find((content: any) => content.id === link.evidence_content_id); return row ? [row] : []; });
  },
  async getSavedServiceRows(): Promise<{ service_id: string; created_at: string }[]> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view saved services.');
    const { data, error } = await v2ReadRepository.schema().from('bookmarks').select('content_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    const ids = (data || []).map((row) => row.content_id);
    if (!ids.length) return [];
    const { data: content, error: contentError } = await v2ReadRepository.schema().from('contents').select('id').in('id', ids).eq('content_type', 'service').is('deleted_at', null);
    if (contentError) throw contentError;
    const visible = new Set((content || []).map((row) => row.id));
    return (data || []).filter((row) => visible.has(row.content_id)).map((row) => ({ service_id: row.content_id, created_at: row.created_at }));
  },
  async getSavedServices() {
    const saved = await this.getSavedServiceRows();
    const ids = saved.map((row) => row.service_id);
    if (!ids.length) return [];
    const result = await v2ReadRepository.schema().from('contents')
      .select(`${CONTENT_COLUMNS},service_details!inner(content_id,content_type,currency,delivery_mode,is_available,price_amount,pricing_type)`)
      .eq('content_type', 'service').eq('status', 'published').is('deleted_at', null).in('id', ids);
    if (result.error) throw result.error;
    return mapServices((result.data || []) as unknown as ServiceContent[]);
  },
  async createService(input: V2ServiceInput) {
    requireV2WriteAuthority('service');
    const category = resolveV2ServiceCategoryById(await this.listServiceCategories(), input.categoryId);
    if (!category) throw new Error('Choose a service category from the current V2 directory. If no options are listed, the service category seed needs review.');
    const payload = buildV2ServicePayload({ ...input, category: category.slug });
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to publish a service.');
    const draftKey = user.id;
    const snapshot = JSON.stringify({ ...payload, categoryId: category.id });
    let state = pendingDrafts.get(draftKey);
    if (state && state.snapshot !== snapshot) throw new Error('A service submission is already pending for this account. Retry the same details or wait for its status before starting another.');
    if (!state) { state = { draft: new V2ContentDraft(), snapshot }; pendingDrafts.set(draftKey, state); }
    if (state.publishedId) {
      const alreadyPublished = await this.getServiceById(state.publishedId);
      if (alreadyPublished) { pendingDrafts.delete(draftKey); return alreadyPublished; }
      throw new Error('The service was published, but the server could not return its detail. Retry to verify this same service; do not submit it as a new service.');
    }
    try {
      const id = await state.draft.submit({
        kind: 'service', title: payload.title, description: payload.description,
        visibility: payload.visibility, categoryId: category.id, details: payload.details, mediaAssets: input.mediaAssets,
      }, 'service', undefined, input.evidenceIds?.length ? async (serviceId) => { await this.setPortfolioEvidence(serviceId, input.evidenceIds || []); } : undefined);
      state.publishedId = id;
      const saved = await this.getServiceById(id);
      if (!saved) throw new Error('Service publication was confirmed, but its V2 detail could not be reloaded. Refresh before retrying.');
      if (saved.provider.id !== user.id) throw new Error('The V2 service response did not confirm ownership by the signed-in account.');
      pendingDrafts.delete(draftKey);
      return saved;
    } catch (cause) {
      // create_content is transactional. If it failed before returning a draft
      // ID, permit the student to correct the form and submit again. Retain an
      // established draft after later failures so the same content is resumed.
      if (!state.draft.hasDraft && !state.publishedId) pendingDrafts.delete(draftKey);
      throw cause;
    }
  },
  async updateService(id: string, patch: V2ServiceInput) {
    requireV2WriteAuthority('service');
    if (!UUID.test(id)) throw new Error('Invalid V2 service ID.');
    const current = await this.getServiceById(id);
    if (!current) throw new Error('This V2 service is unavailable or you do not have access.');
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user || current.provider.id !== user.id) throw new Error('You can only edit a service owned by your account.');
    const category = resolveV2ServiceCategoryById(await this.listServiceCategories(current.categoryId), patch.categoryId);
    if (!category) throw new Error('Choose a service category from the current V2 directory. If no options are listed, the service category seed needs review.');
    const payload = buildV2ServicePayload({ ...patch, category: category.slug });
    const result = await v2ReadRepository.schema().rpc('edit_service', {
      p_id: id, p_title: payload.title, p_description: payload.description,
      p_category_id: category.id, p_details: payload.details,
    });
    if (result.error) throw result.error;
    if (patch.evidenceIds) await this.setPortfolioEvidence(id, patch.evidenceIds);
    if (result.data !== id) throw new Error('The database did not confirm this V2 service update.');
    const updated = await this.getServiceById(id);
    if (!updated) throw new Error('V2 updated the service, but the confirmed detail could not be reloaded.');
    return updated;
  },
  async removeService(id: string) {
    requireV2WriteAuthority('service');
    if (!UUID.test(id)) throw new Error('Invalid V2 service ID.');
    const current = await this.getServiceById(id);
    if (!current) throw new Error('This V2 service is unavailable or you do not have access.');
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user || current.provider.id !== user.id) throw new Error('You can only remove a service owned by your account.');
    const removedId = await v2ContentWriteRepository.removeContent(id, 'service');
    if (removedId !== id) throw new Error('The database did not confirm removing this V2 service.');
    if (await this.getServiceById(id)) throw new Error('The V2 service still appears after the removal request. Refresh before retrying.');
  },
  async saveService(id: string) {
    requireV2WriteAuthority('interaction');
    if (!UUID.test(id)) throw new Error('Invalid V2 service ID.');
    const { data, error } = await v2ReadRepository.schema().rpc('set_bookmark', { p_content_id: id, p_enabled: true });
    if (error) throw error;
    if (data !== true) throw new Error('The database did not confirm saving this service.');
    notifySavedContentChanged({ kind: 'service', id, saved: true });
    return true;
  },
  async unsaveService(id: string) {
    requireV2WriteAuthority('interaction');
    if (!UUID.test(id)) throw new Error('Invalid V2 service ID.');
    const { data, error } = await v2ReadRepository.schema().rpc('set_bookmark', { p_content_id: id, p_enabled: false });
    if (error) throw error;
    if (data !== false) throw new Error('The database did not confirm removing this saved service.');
    notifySavedContentChanged({ kind: 'service', id, saved: false });
    return false;
  },
};
