import { Linking } from 'react-native';
import type { StudyResource, StudyResourceType, StudyResourceLinkType } from '../types/index';
import { normalizeDriveUrl } from './shared/storage/driveUrl';
import { normalizeResourceLinkUrl } from './studyResourceLinkValidation';
import { notifySavedContentChanged } from './shared/events/savedContentEvents';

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

type StudyResourceFilters = {
  search?: string; college?: string; degree?: string; studyYear?: number; semester?: string;
  subject?: string; category?: string; ownerId?: string; ids?: string[]; offset?: number; limit?: number;
};
type StudyResourcePage = { items: StudyResource[]; total: number; hasMore: boolean; rawCount?: number };

const SAFE_RESOURCE_ERROR = /(?:bearer\s+)[\w.-]+|[0-9a-f]{8}-[0-9a-f-]{27,}|https?:\/\/[^\s"']+/gi;

export function sanitizeResourceDatabaseError(error: any) {
  const sanitize = (value: unknown) => typeof value === 'string'
    ? value.replace(SAFE_RESOURCE_ERROR, (part) => part.toLowerCase().startsWith('http') ? '[URL]' : '[redacted]').replace(/[\r\n\t]+/g, ' ').slice(0, 300)
    : '';
  return { code: sanitize(error?.code), message: sanitize(error?.message), details: sanitize(error?.details), hint: sanitize(error?.hint) };
}

export async function getStudyResourceByDriveId(rawUrl: string, excludeResourceId?: string): Promise<StudyResource | null> {
  const { v2ReadRepository } = await import('./v2/core/v2ReadRepository');
  const fileId = normalizeDriveUrl(rawUrl).id;
  const { data, error } = await v2ReadRepository.schema().from('resource_details').select('content_id').eq('external_file_id', fileId).limit(2);
  if (error) throw error;
  const match = (data || []).find((row) => row.content_id !== excludeResourceId);
  return match ? fetchResource(match.content_id) : null;
}

export async function createStudyResource(input: ResourceInput): Promise<StudyResource> {
  void input;
  throw new Error('New academic resources must be submitted through the V2 resource form. V1 resource creation is disabled.');
}

export async function listStudyHubPdfPage(options: StudyResourceFilters = {}): Promise<StudyResourcePage> {
  if (options.ids?.length === 0) return { items: [], total: 0, hasMore: false, rawCount: 0 };
  const { v2AcademicResourceRepository } = await import('./v2/academic/v2AcademicResourceRepository');
  const { toV2AcademicResource } = await import('./v2/academic/v2AcademicResourceAdapter');
  const page = await v2AcademicResourceRepository.page({ offset: options.offset, limit: options.limit, search: options.search, institution: options.college, degree: options.degree, studyYear: options.studyYear, semester: options.semester, subject: options.subject, resourceType: options.category, ownerId: options.ownerId, ids: options.ids });
  return { items: page.rows.map(toV2AcademicResource), total: page.total, rawCount: page.rawCount, hasMore: page.hasMore };
}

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
  const { v2AcademicResourceRepository } = await import('./v2/academic/v2AcademicResourceRepository');
  const { toV2AcademicResource } = await import('./v2/academic/v2AcademicResourceAdapter');
  const { v2InteractionRepository } = await import('./v2/interactions/v2InteractionRepository');
  const saved = (await v2InteractionRepository.savedContent(200)).filter((row) => row.kind === 'resource');
  if (!saved.length) return [];
  const rows = [] as StudyResource[];
  for (let offset = 0; offset < saved.length; offset += 50) {
    const page = await v2AcademicResourceRepository.page({ ids: saved.slice(offset, offset + 50).map((row) => row.id), limit: 50 });
    rows.push(...page.rows.map(toV2AcademicResource));
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  return saved.flatMap((entry) => { const row = byId.get(entry.id); return row ? [{ ...row, isBookmarked: true }] : []; });
}

export async function fetchResource(id: string): Promise<StudyResource> {
  const { v2AcademicResourceRepository } = await import('./v2/academic/v2AcademicResourceRepository');
  const { toV2AcademicResource } = await import('./v2/academic/v2AcademicResourceAdapter');
  const page = await v2AcademicResourceRepository.page({ id, limit: 1 });
  if (!page.rows[0]) throw new Error('V2 resource unavailable.');
  return toV2AcademicResource(page.rows[0]);
}

export async function updateStudyResource(id: string, input: Partial<ResourceInput>): Promise<StudyResource> {
  void id; void input;
  throw new Error('V1 academic resource editing is disabled. V2 subtype editing is unavailable until its database contract is approved.');
}

export async function removeStudyResource(id: string, source: 'v2' | 'legacy' = 'v2') {
  if (source !== 'v2') throw new Error('V1 academic resource removal is disabled.');
  const { v2AcademicResourceWriteRepository } = await import('./v2/academic/v2AcademicResourceWriteRepository');
  await v2AcademicResourceWriteRepository.removeResource(id);
  notifySavedContentChanged({ kind: 'resource', id, saved: false });
  const { notifyStudyResourceChanged } = await import('./shared/events/studyResourceEvents');
  notifyStudyResourceChanged();
}

export const saveResource = async (id: string, saved: boolean, source: 'v2' | 'legacy' = 'v2') => {
  if (source !== 'v2') throw new Error('Saving historical V1 academic resources is disabled.');
  const { v2AcademicResourceWriteRepository } = await import('./v2/academic/v2AcademicResourceWriteRepository');
  await v2AcademicResourceWriteRepository.setBookmark(id, saved);
  notifySavedContentChanged({ kind: 'resource', id, saved });
};

export const reportBrokenResource = async (id: string, source: 'v2' | 'legacy' = 'v2') => {
  if (source !== 'v2') throw new Error('Reporting historical V1 resources is unavailable from this screen.');
  const { v2ReadRepository } = await import('./v2/core/v2ReadRepository');
  const { requireV2WriteAuthority } = await import('./v2/core/v2WriteAuthority');
  requireV2WriteAuthority('content');
  const { data, error } = await v2ReadRepository.schema().rpc('submit_report', {
    p_target_type: 'content', p_target_id: id, p_reason: 'broken_link', p_details: 'Study resource link is reported as unavailable.',
  });
  if (error) throw error;
  if (!data) throw new Error('The database did not confirm this report.');
};

export const openDriveResource = (url: string) => Linking.openURL(normalizeDriveUrl(url).url);
export const openExternalResource = (rawUrl: string) => {
  let url: URL;
  try { url = new URL(rawUrl.trim()); } catch { throw new Error('This document URL is invalid.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('This document does not have a safe HTTPS URL.');
  return Linking.openURL(url.toString());
};
export const openSupplementaryResource = (type: StudyResourceLinkType, url: string) => Linking.openURL(normalizeResourceLinkUrl(type, url));
