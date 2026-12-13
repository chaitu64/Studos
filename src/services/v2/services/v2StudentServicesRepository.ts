import type { Tables } from '../../../../report/database.generated';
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
type Profile = Tables<'profiles'>;
type Category = Tables<{ schema: 'studos_v2' }, 'categories'>;
type ServiceContent = Content & { service_details: Detail | Detail[] };
export type V2ServiceCategory = Pick<Category, 'id' | 'name' | 'slug' | 'parent_id'>;

const CONTENT_COLUMNS = 'id,author_id,content_type,title,description,category_id,visibility,institution_id,status,created_at,published_at,deleted_at,updated_at';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pendingDrafts = new Map<string, { draft: V2ContentDraft; publishedId?: string; snapshot: string }>();

function details(row: ServiceContent): Detail | null {
  return Array.isArray(row.service_details) ? row.service_details[0] || null : row.service_details;
}

async function mapServices(rows: ServiceContent[]): Promise<StudentService[]> {
  if (!rows.length) return [];
  const db = requireSupabase();
  const authorIds = [...new Set(rows.map((row) => row.author_id))];
  const categoryIds = [...new Set(rows.map((row) => row.category_id).filter((id): id is string => Boolean(id)))];
  const [profileResult, categoryResult, bookmarkResult] = await Promise.all([
    v2ReadRepository.schema().from('profiles').select('auth_user_id,first_name,middle_name,last_name,college,branch,degree,study_year,avatar_url,bio').in('auth_user_id', authorIds),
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
  const profiles = new Map((profileResult.data || []).map((profile: Pick<Profile, 'auth_user_id' | 'first_name' | 'middle_name' | 'last_name' | 'college' | 'branch' | 'degree' | 'study_year' | 'avatar_url' | 'bio'>) => [profile.auth_user_id, profile]));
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
      avatar: profile?.avatar_url || '',
      college: profile?.college || '', degree: profile?.degree || '', branch: profile?.branch || '',
      studyYear: profile?.study_year == null ? '' : String(profile.study_year),
      branchYear: [profile?.college, profile?.degree, profile?.branch, profile?.study_year ? `Year ${profile.study_year}` : ''].filter(Boolean).join(' · '),
      role: profile?.branch || profile?.degree || 'Student', intro: profile?.bio || '', skills: [], currentWork: '',
    };
    const category = row.category_id ? categories.get(row.category_id) : undefined;
    return [{
      id: row.id, source: 'v2' as const, title: row.title, description: row.description || '', provider,
      skills: [], availability: detail.is_available ? 'Available' : 'Unavailable', deliveryMode: detail.delivery_mode, pricingType: detail.pricing_type, category: category?.name || category?.slug || '', categoryId: row.category_id || undefined,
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
    .select(`${CONTENT_COLUMNS},service_details!inner(content_id,content_type,currency,delivery_mode,is_available,price_amount,pricing_type)`)
    .eq('content_type', 'service').eq('status', 'published').is('deleted_at', null)
    .order('published_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false });
  if (options.id) query = query.eq('id', options.id);
  if (options.authorId) query = query.eq('author_id', options.authorId);
  if (options.publicOnly) query = query.eq('visibility', 'public');
  query = query.range(offset, offset + limit - 1);
  const { data, error } = await query;
  if (error) throw error;
  return mapServices((data || []) as unknown as ServiceContent[]);
}

export type V2ServiceInput = {
  title: string;
  description: string;
  categoryId: string;
  priceFrom: number;
  pricingType?: 'free' | 'fixed' | 'hourly';
  visibility?: 'public' | 'private' | 'institution';
  deliveryMode?: string;
};

export const v2StudentServicesRepository = {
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
        visibility: payload.visibility, categoryId: category.id, details: payload.details,
      }, 'service');
      state.publishedId = id;
      const saved = await this.getServiceById(id);
      if (!saved) throw new Error('Service publication was confirmed, but its V2 detail could not be reloaded. Refresh before retrying.');
      if (saved.provider.id !== user.id) throw new Error('The V2 service response did not confirm ownership by the signed-in account.');
      pendingDrafts.delete(draftKey);
      return saved;
    } catch (cause) { throw cause; }
  },
  async updateService(id: string, patch: V2ServiceInput) {
    requireV2WriteAuthority('service');
    if (!UUID.test(id)) throw new Error('Invalid V2 service ID.');
    const current = await this.getServiceById(id);
    if (!current) throw new Error('This V2 service is unavailable or you do not have access.');
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user || current.provider.id !== user.id) throw new Error('You can only edit a service owned by your account.');
    if (patch.priceFrom !== current.startingPrice || (patch.pricingType || (patch.priceFrom === 0 ? 'free' : 'fixed')) !== current.pricingType || (patch.visibility || 'public') !== (current.visibility || 'public') || (patch.deliveryMode && patch.deliveryMode !== current.deliveryMode)) {
      throw new Error('V2 currently has no approved service-details update RPC for price, availability, delivery mode, or visibility. Those fields were not changed.');
    }
    const category = resolveV2ServiceCategoryById(await this.listServiceCategories(current.categoryId), patch.categoryId);
    if (!category) throw new Error('Choose a service category from the current V2 directory. If no options are listed, the service category seed needs review.');
    const result = await v2ContentWriteRepository.editContent(id, patch.title, patch.description, category.id, 'service');
    if (result !== id) throw new Error('The database did not confirm this V2 service update.');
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
