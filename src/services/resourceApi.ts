import { Linking } from 'react-native';
import type { StudyResource, StudyResourceType, StudyResourceLinkType } from '../types';
import { requireSupabase } from './supabase';
import { normalizeDriveUrl } from './driveUrl';
import { normalizeResourceLinkUrl } from './studyResourceLinkValidation';
import { notifySavedContentChanged } from './savedContentEvents';
import { notifyStudyResourceChanged } from './studyResourceEvents';
import { buildStudyHubPdfQuery, dedupeStudyPdfs, StudyHubPdfRow, toStudyHubPdfResource } from './studyHubPdf';
import { formatStudentName } from '../utils/studentName';

export type ResourceInput = {
  title: string;
  category: StudyResourceType;
  subject: string;
  college?: string | null;
  degree?: string | null;
  study_year?: string | number | null;
  semester?: string | null;
  drive_url: string;
  youtube_link?: string | null;
  chatgpt_link?: string | null;
  visibility?: 'public' | 'private';
};

export type StudyResourceFilters = {
  search?: string; college?: string; degree?: string; studyYear?: number; semester?: string;
  subject?: string; category?: string; ownerId?: string; ids?: string[]; offset?: number; limit?: number;
};
export type StudyResourcePage = { items: StudyResource[]; total: number; hasMore: boolean; rawCount?: number };

const RESOURCE_COLUMNS = 'id,user_id,title,category,subject,college,degree,study_year,semester,drive_url,drive_file_id,youtube_link,chatgpt_link,visibility,created_at';
const SAFE_RESOURCE_ERROR = /(?:bearer\s+)[\w.-]+|[0-9a-f]{8}-[0-9a-f-]{27,}|https?:\/\/[^\s"']+/gi;

export function sanitizeResourceDatabaseError(error: any) {
  const sanitize = (value: unknown) => typeof value === 'string'
    ? value.replace(SAFE_RESOURCE_ERROR, (part) => part.toLowerCase().startsWith('http') ? '[URL]' : '[redacted]').replace(/[\r\n\t]+/g, ' ').slice(0, 300)
    : '';
  return { code: sanitize(error?.code), message: sanitize(error?.message), details: sanitize(error?.details), hint: sanitize(error?.hint) };
}

function throwResourceDatabaseError(operation: string, error: any): never {
  const safe = sanitizeResourceDatabaseError(error);
  console.error('[Study Hub database error]', { operation, ...safe });
  const message = safe.code === '23505'
    ? 'This Google Drive file is already listed in Study Hub.'
    : [safe.message || 'The database request failed.', safe.code && `(${safe.code})`].filter(Boolean).join(' ');
  throw Object.assign(new Error(message), { code: safe.code, details: safe.details, hint: safe.hint });
}

function cleanText(value?: string | null) { return value?.trim() || null; }
function normalizedStudyYear(value?: string | number | null): number | null {
  if (value == null || String(value).trim() === '') return null;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) throw new Error('Study year must be a whole number.');
  const year = Number(text);
  if (!Number.isSafeInteger(year) || year < 1 || year > 20) throw new Error('Study year must be between 1 and 20.');
  return year;
}
function validatedPayload(input: ResourceInput, userId: string) {
  const title = input.title.trim().replace(/\s+/g, ' ');
  const subject = input.subject.trim().replace(/\s+/g, ' ');
  if (!title || title.length > 200) throw new Error('PDF title must be 1 to 200 characters.');
  if (!subject || subject.length > 160) throw new Error('Subject must be 1 to 160 characters.');
  if (!input.category) throw new Error('Choose a PDF category.');
  const drive = normalizeDriveUrl(input.drive_url);
  if (drive.kind !== 'file') throw new Error('Use a Google Drive PDF file link, not a folder link.');
  const youtube = cleanText(input.youtube_link) ? normalizeResourceLinkUrl('youtube', input.youtube_link!) : null;
  const chatgpt = cleanText(input.chatgpt_link) ? normalizeResourceLinkUrl('chatgpt', input.chatgpt_link!) : null;
  return {
    user_id: userId,
    title,
    category: input.category,
    subject,
    college: cleanText(input.college),
    degree: cleanText(input.degree),
    study_year: normalizedStudyYear(input.study_year),
    semester: cleanText(input.semester),
    drive_url: drive.url,
    drive_file_id: drive.id,
    youtube_link: youtube,
    chatgpt_link: chatgpt,
    visibility: input.visibility || 'public',
  };
}

function mapResource(row: StudyHubPdfRow): StudyResource { return toStudyHubPdfResource(row); }

async function mapResourcesWithAuthors(rows: StudyHubPdfRow[]): Promise<StudyResource[]> {
  const resources = rows.map(mapResource);
  if (!resources.length) return resources;
  const db = requireSupabase();
  const ownerIds = [...new Set(resources.map((row) => row.uploader.id).filter(Boolean))];
  const { data, error } = await db.from('profiles')
    .select('auth_user_id,first_name,middle_name,last_name,avatar_url,college,branch')
    .in('auth_user_id', ownerIds);
  if (error) throw error;
  const profiles = new Map((data || []).map((row: any) => [row.auth_user_id, row]));
  resources.forEach((resource) => {
    const profile: any = profiles.get(resource.uploader.id);
    if (!profile) return;
    resource.uploader = {
      ...resource.uploader,
      name: formatStudentName(profile),
      avatar: profile.avatar_url || '',
      college: resource.uploader.college || profile.college || undefined,
      role: profile.branch || undefined,
    };
  });
  return resources;
}

export async function findStudyResourceByDriveId(rawUrl: string, excludeResourceId?: string): Promise<boolean> {
  const { id } = normalizeDriveUrl(rawUrl);
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to check this Drive file.');
  let query = db.from('study_resources').select('id').eq('drive_file_id', id).limit(1);
  if (excludeResourceId) query = query.neq('id', excludeResourceId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function getStudyResourceByDriveId(rawUrl: string, excludeResourceId?: string): Promise<StudyResource | null> {
  const { id } = normalizeDriveUrl(rawUrl);
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to check this Drive file.');
  let query = db.from('study_resources').select(RESOURCE_COLUMNS).eq('drive_file_id', id).limit(1);
  if (excludeResourceId) query = query.neq('id', excludeResourceId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? mapResource(data as StudyHubPdfRow) : null;
}

export async function createStudyResource(input: ResourceInput): Promise<StudyResource> {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to share a resource.');
  const payload = validatedPayload(input, user.id);
  const { data, error } = await db.from('study_resources').insert(payload).select(RESOURCE_COLUMNS).single();
  if (error) throwResourceDatabaseError('insert study_resources', error);
  if (!data) throw new Error('Supabase did not confirm the saved PDF. Please refresh before retrying.');
  return mapResource(data as StudyHubPdfRow);
}

export async function listStudyHubPdfPage(options: StudyResourceFilters = {}): Promise<StudyResourcePage> {
  const db = requireSupabase();
  if (options.ids?.length === 0) return { items: [], total: 0, hasMore: false };
  const { data, error, count } = await buildStudyHubPdfQuery(db, options);
  if (error) throw error;
  const rows = dedupeStudyPdfs((data || []) as StudyHubPdfRow[]);
  const resources = await mapResourcesWithAuthors(rows as StudyHubPdfRow[]);
  const { data: { user } } = await db.auth.getUser();
  if (user && resources.length) {
    const { data: saves, error: saveError } = await db.from('saved_resources').select('resource_id').eq('user_id', user.id).in('resource_id', resources.map((resource) => resource.id));
    if (saveError) throw saveError;
    const savedIds = new Set((saves || []).map((save: any) => save.resource_id));
    resources.forEach((resource) => { resource.isBookmarked = savedIds.has(resource.id); });
  }
  const total = count ?? rows.length;
  return { items: resources, total, rawCount: data?.length || 0, hasMore: (options.offset || 0) + (data?.length || 0) < total };
}

export const listStudyResourcePage = listStudyHubPdfPage;
export async function listStudyResources(options: StudyResourceFilters = {}) { return (await listStudyHubPdfPage({ ...options, limit: options.limit || 40 })).items; }

export async function listAllStudyResources(options: StudyResourceFilters = {}): Promise<StudyResource[]> {
  const pageSize = Math.min(Math.max(options.limit || 50, 1), 50);
  const resources: StudyResource[] = [];
  const seenIds = new Set<string>();
  let offset = options.offset || 0;
  let hasMore = true;
  while (hasMore) {
    const page = await listStudyHubPdfPage({ ...options, offset, limit: pageSize });
    page.items.forEach((resource) => {
      if (!seenIds.has(resource.id)) { seenIds.add(resource.id); resources.push(resource); }
    });
    const consumed = page.rawCount ?? page.items.length;
    if (consumed <= 0) break;
    offset += consumed;
    hasMore = page.hasMore;
  }
  return resources;
}

export async function listSavedResources(): Promise<StudyResource[]> {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to view saved resources.');
  const { data: saves, error } = await db.from('saved_resources').select('resource_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false });
  if (error) throw error;
  if (!saves?.length) return [];
  const ids = saves.map((save: any) => save.resource_id);
  const rows = await db.from('study_resources').select(RESOURCE_COLUMNS).in('id', ids);
  if (rows.error) throw rows.error;
  const saveDate = new Map(saves.map((save: any) => [save.resource_id, save.created_at]));
  const byId = new Map((rows.data || []).map((row: any) => [row.id, row]));
  const orderedRows = ids.map((id) => byId.get(id)).filter(Boolean) as StudyHubPdfRow[];
  const mapped = await mapResourcesWithAuthors(orderedRows);
  const ordered = mapped.map((resource) => ({ ...resource, savedAt: saveDate.get(resource.id), isBookmarked: true }));
  return ordered;
}

export async function fetchResource(id: string): Promise<StudyResource> {
  const db = requireSupabase();
  const { data, error } = await db.from('study_resources').select(RESOURCE_COLUMNS).eq('id', id).single();
  if (error) throw error;
  const resource = mapResource(data as StudyHubPdfRow);
  resource.isBookmarked = await isResourceSaved(id);
  const { data: profile, error: profileError } = await db.from('profiles')
    .select('first_name,middle_name,last_name,avatar_url,college,branch')
    .eq('auth_user_id', resource.uploader.id).maybeSingle();
  if (!profileError && profile) {
    resource.uploader = {
      ...resource.uploader,
      name: [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ').trim() || resource.uploader.name,
      avatar: profile.avatar_url || resource.uploader.avatar,
      college: resource.uploader.college || profile.college || undefined,
      role: profile.branch || resource.uploader.role,
    };
  }
  return resource;
}

export async function updateStudyResource(id: string, input: Partial<ResourceInput>): Promise<StudyResource> {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to edit this resource.');
  const { data: existing, error: readError } = await db.from('study_resources').select(RESOURCE_COLUMNS).eq('id', id).eq('user_id', user.id).maybeSingle();
  if (readError) throw readError;
  if (!existing) throw new Error('This PDF could not be edited. You may not own it.');
  const merged = { ...existing, ...input, user_id: user.id } as ResourceInput & { user_id: string; drive_file_id: string };
  const payload = validatedPayload(merged, user.id);
  const { data, error } = await db.from('study_resources').update(payload).eq('id', id).eq('user_id', user.id).select(RESOURCE_COLUMNS).maybeSingle();
  if (error) throwResourceDatabaseError('update study_resources', error);
  if (!data) throw new Error('Supabase did not confirm the PDF update. You may not own this resource.');
  return mapResource(data as StudyHubPdfRow);
}

export async function removeStudyResource(id: string) {
  const db = requireSupabase(); const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to delete this resource.');
  const { data, error } = await db.from('study_resources').delete().eq('id', id).eq('user_id', user.id).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This PDF could not be deleted. You may not own it.');
  notifySavedContentChanged({ kind: 'resource', id, saved: false });
  notifyStudyResourceChanged();
}

export const saveResource = async (id: string, saved: boolean) => {
  const db = requireSupabase(); const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in required.');
  const result = saved
    ? await db.from('saved_resources').upsert({ user_id: user.id, resource_id: id }, { onConflict: 'user_id,resource_id', ignoreDuplicates: true })
    : await db.from('saved_resources').delete().eq('user_id', user.id).eq('resource_id', id);
  if (result.error) throw result.error;
  notifySavedContentChanged({ kind: 'resource', id, saved });
};

export const isResourceSaved = async (id: string) => {
  const db = requireSupabase(); const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) return false;
  const { data, error } = await db.from('saved_resources').select('resource_id').eq('user_id', user.id).eq('resource_id', id).maybeSingle();
  if (error) throw error;
  return Boolean(data);
};

export const reportBrokenResource = async (id: string) => {
  const db = requireSupabase(); const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in required.');
  const { error } = await db.from('resource_reports').insert({ resource_id: id, reporter_id: user.id, reason: 'broken_link' });
  if (error?.code === '23505') return;
  if (error) throw error;
};

export const openDriveResource = (url: string) => Linking.openURL(normalizeDriveUrl(url).url);
export const openSupplementaryResource = (type: StudyResourceLinkType, url: string) => Linking.openURL(normalizeResourceLinkUrl(type, url));
