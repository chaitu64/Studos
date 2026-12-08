import { requireSupabase } from './supabase';
import type { StudentService, StudentSpotlight } from './homeDiscoveryData';
import { notifySavedContentChanged } from './savedContentEvents';
import { formatInstitutionName } from '../utils/institutionDisplay';
import { formatStudentName } from '../utils/studentName';
const ownerId = (row: any): string => typeof row?.provider_id === 'string' ? row.provider_id : '';

async function readActiveServices(options: { providerId?: string; ids?: string[]; limit?: number; offset?: number; activeOnly?: boolean } = {}) {
  const db = requireSupabase();
  let query = db.from('services')
    .select('id,provider_id,title,description,category,price_from,is_active,visibility,created_at')
    .order('created_at', { ascending: false });
  const { data: { user } } = await db.auth.getUser();
  if (!options.providerId || options.providerId !== user?.id) query = query.eq('visibility', 'public');
  if (options.activeOnly !== false) query = query.eq('is_active', true);
  if (options.providerId) query = query.eq('provider_id', options.providerId);
  if (options.ids) query = query.in('id', options.ids);
  if (options.limit) {
    const offset = Math.max(0, options.offset || 0);
    query = query.range(offset, offset + options.limit - 1);
  }
  return query;
}

function logLookupFailure(relation: string, error: any) {
  if (__DEV__) console.warn('[Supabase query failed]', {
    feature: 'resolve student service providers', relation,
    code: error?.code || 'unknown', message: error?.message,
    details: error?.details, hint: error?.hint,
  });
}

async function mapActiveServices(rows: any[], options: { providerId?: string; ids?: string[]; limit?: number; offset?: number } = {}): Promise<StudentService[]> {
  const db = requireSupabase();
  const idFilter = options.ids ? new Set(options.ids) : null;
  const services = rows.filter((row) => (!options.providerId || ownerId(row) === options.providerId) && (!idFilter || idFilter.has(row.id)));
  const providerIds = [...new Set(services.map(ownerId).filter(Boolean))];
  const authProfiles = providerIds.length
    ? await db.from('profiles').select('id:auth_user_id,first_name,middle_name,last_name,college,branch,degree,study_year,avatar_url,skills,interests,bio').in('auth_user_id', providerIds)
    : { data: [], error: null };
  if (authProfiles.error) logLookupFailure('profiles', authProfiles.error);

  // provider_id is an Auth UUID; resolve only canonical authenticated profiles.
  const byId = new Map<string, { row: any; kind: 'real' }>();
  for (const profile of authProfiles.data || []) byId.set(profile.id, { row: profile, kind: 'real' });

  return services.flatMap((row) => {
    const providerId = ownerId(row);
    if (!providerId || !row.title) return [];
    const resolved = byId.get(providerId);
    const profile = resolved?.row;
    const identity = resolved ? { type: resolved.kind, id: providerId } as const : undefined;
    const provider: StudentSpotlight = {
      id: providerId, identity, isDemo: false,
      name: profile ? formatStudentName(profile) : 'STUDOS member',
      avatar: profile?.avatar_url || '',
      college: profile ? formatInstitutionName(profile.college) : '', degree: profile?.degree || '', branch: profile?.branch || '', studyYear: profile?.study_year == null ? '' : String(profile.study_year),
      branchYear: profile ? [formatInstitutionName(profile.college), profile.degree, profile.branch, profile.study_year ? `Year ${profile.study_year}` : ''].filter(Boolean).join(' · ') : '',
      role: profile?.branch || profile?.degree || 'Student', intro: profile?.bio || '',
      skills: Array.isArray(profile?.skills) ? profile.skills : [],
      currentWork: Array.isArray(profile?.interests) ? profile.interests.join(' · ') : '',
    };
    return [{ id: row.id, title: row.title, description: row.description || '', visibility: row.visibility === 'private' ? 'private' : 'public', provider,
      category: row.category || '', skills: [], availability: '',
      startingPrice: row.price_from == null ? undefined : Number(row.price_from), createdAt: row.created_at || undefined, isActive: row.is_active === true, isSavedByViewer: false }];
  });
}

async function list(options: { providerId?: string; ids?: string[]; limit?: number; offset?: number; includeInactive?: boolean } = {}): Promise<StudentService[]> {
  if (options.ids?.length === 0) return [];
  const { data, error } = await readActiveServices({ ...options, activeOnly: !options.includeInactive });
  if (error) {
    if (__DEV__) console.warn('[Supabase query failed]', { feature: 'Student services', relation: 'services', code: error.code || 'unknown', message: error.message, details: error.details, hint: error.hint });
    throw error;
  }
  if (__DEV__ && data?.length === 0) console.info('[Student services] Query succeeded with no rows for authenticated discovery.', { relation: 'services', activeOnly: true, ownerFilter: Boolean(options.providerId) });
  const services = await mapActiveServices(data || [], options);
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user || !services.length) return services;
  const saved = await db.from('service_saves').select('service_id').eq('user_id', user.id).in('service_id', services.map((service) => service.id));
  if (saved.error) throw saved.error;
  const savedIds = new Set((saved.data || []).map((row: any) => row.service_id));
  return services.map((service) => ({ ...service, isSavedByViewer: savedIds.has(service.id) }));
}

export const studentServicesService = {
  async savedRows(): Promise<{ service_id: string; created_at: string }[]> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view saved services.');
    const { data, error } = await db.from('service_saves').select('service_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async savedState(serviceId: string): Promise<boolean> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) return false;
    const { data, error } = await db.from('service_saves').select('service_id').eq('user_id', user.id).eq('service_id', serviceId).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },
  async toggleSaved(serviceId: string): Promise<boolean> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to save services.');
    const existing = await db.from('service_saves').select('service_id').eq('user_id', user.id).eq('service_id', serviceId).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) {
      const { error } = await db.from('service_saves').delete().eq('user_id', user.id).eq('service_id', serviceId);
      if (error) throw error;
      notifySavedContentChanged({ kind: 'service', id: serviceId, saved: false });
      return false;
    }
    const { error } = await db.from('service_saves').upsert({ user_id: user.id, service_id: serviceId }, { onConflict: 'user_id,service_id', ignoreDuplicates: true });
    if (error) throw error;
    notifySavedContentChanged({ kind: 'service', id: serviceId, saved: true });
    return true;
  },
  async getById(id: string): Promise<StudentService | null> {
    const { data, error } = await requireSupabase().from('services')
      .select('id,provider_id,title,description,category,price_from,is_active,visibility,created_at').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return (await mapActiveServices([data]))[0] || null;
  },
  async create(input: { title: string; description: string; category: string; priceFrom?: number | null; visibility?: 'public' | 'private' }): Promise<StudentService> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to publish a service.');
    const title = input.title.trim();
    const description = input.description.trim();
    const category = input.category.trim();
    if (title.length < 3 || title.length > 120) throw new Error('Service titles must be 3 to 120 characters.');
    if (description.length < 10 || description.length > 2000) throw new Error('Service descriptions must be 10 to 2000 characters.');
    if (!category) throw new Error('Choose a service category.');
    if (input.priceFrom != null && (!Number.isFinite(input.priceFrom) || input.priceFrom < 0)) throw new Error('Enter a valid non-negative starting price.');
    const { data, error } = await db.from('services').insert({
      provider_id: user.id, title, description, category,
      price_from: input.priceFrom ?? null, is_active: true, visibility: input.visibility || 'public',
    }).select('id,provider_id,title,description,category,price_from,is_active,visibility,created_at').single();
    if (error) {
      if (__DEV__) console.warn('[Supabase write failed]', { feature: 'student services', operation: 'create', relation: 'services', code: error.code || 'unknown', message: error.message });
      throw error;
    }
    if (!data?.id) throw new Error('The service was submitted but no saved ID was returned. Refresh before retrying.');
    try {
      const [service] = await mapActiveServices([data]);
      if (service) return service;
    } catch (mappingError) {
      if (__DEV__) console.warn('[Supabase follow-up read failed]', { feature: 'student services', operation: 'create', relation: 'services', message: mappingError instanceof Error ? mappingError.message : 'unknown' });
    }
    return { id: data.id, title: data.title, description: data.description || '', visibility: data.visibility === 'private' ? 'private' : 'public', provider: { id: user.id, identity: { type: 'real', id: user.id }, isDemo: false, name: 'STUDOS member', avatar: '', branchYear: '', role: '', intro: '', skills: [], currentWork: '' }, category: data.category || '', skills: [], availability: '', startingPrice: data.price_from == null ? undefined : Number(data.price_from), createdAt: data.created_at, isActive: data.is_active === true };
  },
  async update(id: string, patch: { title: string; description: string; category: string; priceFrom?: number | null; isActive: boolean; visibility?: 'public' | 'private' }): Promise<StudentService> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to edit a service.');
    const title = patch.title.trim();
    const description = patch.description.trim();
    const category = patch.category.trim();
    if (title.length < 3 || title.length > 120 || description.length < 10 || description.length > 2000 || !category) throw new Error('Enter a valid title, description and category.');
    if (patch.priceFrom != null && (!Number.isFinite(patch.priceFrom) || patch.priceFrom < 0)) throw new Error('Enter a valid non-negative starting price.');
    const { data, error } = await db.from('services').update({ title, description, category, price_from: patch.priceFrom ?? null, is_active: patch.isActive, visibility: patch.visibility || 'public' })
      .eq('id', id).eq('provider_id', user.id).select('id,provider_id,title,description,category,price_from,is_active,visibility,created_at').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('This service could not be updated. You may not own it.');
    const [service] = await mapActiveServices([data]);
    return service || { id: data.id, title: data.title, description: data.description || '', provider: { id: user.id, identity: { type: 'real', id: user.id }, isDemo: false, name: 'STUDOS member', avatar: '', branchYear: '', role: 'Student', intro: '', skills: [], currentWork: '' }, category: data.category || '', skills: [], availability: '', startingPrice: data.price_from == null ? undefined : Number(data.price_from), createdAt: data.created_at, isActive: data.is_active === true };
  },
  async remove(id: string): Promise<void> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to delete a service.');
    const { data, error } = await db.from('services').delete().eq('id', id).eq('provider_id', user.id).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('This service could not be deleted. You may not own it.');
  },
  async listHomeServices(): Promise<StudentService[]> {
    try {
      const { data, error } = await readActiveServices({ limit: 4 });
      if (error) throw error;
      return mapActiveServices(data || [], { limit: 4 });
    } catch (error: any) {
      if (__DEV__) console.warn('[Supabase query failed]', { feature: 'Home services', relation: 'services', code: error?.code || 'unknown', message: error?.message, details: error?.details, hint: error?.hint });
      throw error;
    }
  },
  async listDiscoverable(): Promise<StudentService[]> { return list(); },
  list,
};
