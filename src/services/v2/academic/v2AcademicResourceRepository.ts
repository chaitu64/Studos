import type { Tables } from '../../../types/v2Database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { buildResourceSearchFilters } from './resourceSearch';

type Content = Tables<{ schema: 'studos_v2' }, 'contents'>;
type ResourceDetail = Tables<{ schema: 'studos_v2' }, 'resource_details'>;
type Attachment = Tables<{ schema: 'studos_v2' }, 'attachments'>;
type Institution = Tables<{ schema: 'studos_v2' }, 'institutions'>;

export type V2AcademicResourceRow = {
  content: Content;
  detail: ResourceDetail;
  attachments: Attachment[];
  institution: Pick<Institution, 'id' | 'name'> | null;
  bookmarked: boolean;
};

type V2AcademicResourceFilters = {
  id?: string;
  ids?: string[];
  ownerId?: string;
  search?: string;
  institutionId?: string;
  institution?: string;
  degree?: string;
  studyYear?: number;
  semester?: string;
  subject?: string;
  resourceType?: string;
  offset?: number;
  limit?: number;
};

type V2AcademicResourcePage = {
  rows: V2AcademicResourceRow[];
  total: number;
  hasMore: boolean;
  rawCount: number;
};

const CONTENT_COLUMNS = 'id,author_id,content_type,title,description,category_id,visibility,institution_id,status,created_at,published_at,deleted_at,updated_at';
const DETAIL_COLUMNS = 'content_id,content_type,degree,external_file_id,external_url,institution_id,legacy_college,resource_type,semester,study_year,subject,youtube_link,chatgpt_link';
const ATTACHMENT_COLUMNS = 'content_id,created_at,external_url,file_name,file_size,id,mime_type,position,storage_bucket,storage_path';

function text(value?: string) {
  return value?.normalize('NFKC').trim().replace(/\s+/g, ' ') || '';
}

function asDetail(value: ResourceDetail | ResourceDetail[] | null): ResourceDetail | null {
  return Array.isArray(value) ? value[0] || null : value;
}

function asContent(value: Content | Content[] | null): Content | null {
  return Array.isArray(value) ? value[0] || null : value;
}

export const v2AcademicResourceRepository = {
  async page(filters: V2AcademicResourceFilters = {}): Promise<V2AcademicResourcePage> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading academic resources.');

    const offset = Math.max(0, filters.offset || 0);
    const limit = Math.min(50, Math.max(1, filters.limit || 24));
    const v2 = v2ReadRepository.schema();
    let institutionIds: string[] | undefined;
    const institutionText = text(filters.institution);
    if (institutionText && !filters.institutionId) {
      const institutionQuery = (v2 as unknown as typeof db).from('institutions').select('id').ilike('name', `%${institutionText}%`).limit(100);
      const institutionResult = await institutionQuery;
      if (institutionResult.error) throw institutionResult.error;
      institutionIds = (institutionResult.data || []).map((row: Pick<Institution, 'id'>) => row.id);
      if (!institutionIds.length) return { rows: [], total: 0, hasMore: false, rawCount: 0 };
    }

    type ContentWithDetail = Content & { resource_details: ResourceDetail | ResourceDetail[] };
    let contentRows: ContentWithDetail[];
    let total: number;
    let rawCount: number;
    let hasMore: boolean;
    const searchText = text(filters.search);

    if (searchText) {
      const searchFilters = buildResourceSearchFilters(searchText);
      if (!searchFilters) return { rows: [], total: 0, hasMore: false, rawCount: 0 };
      const candidateLimit = offset + limit + 1;

      let contentQuery = v2.from('contents')
        .select(`${CONTENT_COLUMNS},resource_details!inner(${DETAIL_COLUMNS})`, { count: 'exact' })
        .eq('content_type', 'resource')
        .eq('status', 'published')
        .is('deleted_at', null)
        .or(searchFilters.content)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .range(0, candidateLimit - 1);
      let detailQuery = v2.from('resource_details')
        .select(`${DETAIL_COLUMNS},contents!inner(${CONTENT_COLUMNS})`, { count: 'exact' })
        .or(searchFilters.details)
        .eq('contents.content_type', 'resource')
        .eq('contents.status', 'published')
        .is('contents.deleted_at', null)
        .order('published_at', { ascending: false, nullsFirst: false, referencedTable: 'contents' })
        .order('id', { ascending: false, referencedTable: 'contents' })
        .range(0, candidateLimit - 1);

      if (filters.institutionId) {
        contentQuery = contentQuery.eq('institution_id', filters.institutionId);
        detailQuery = detailQuery.eq('contents.institution_id', filters.institutionId);
      } else if (institutionIds) {
        contentQuery = contentQuery.in('institution_id', institutionIds);
        detailQuery = detailQuery.in('contents.institution_id', institutionIds);
      }
      if (filters.degree?.trim()) {
        contentQuery = contentQuery.ilike('resource_details.degree', `%${text(filters.degree)}%`);
        detailQuery = detailQuery.ilike('degree', `%${text(filters.degree)}%`);
      }
      if (filters.subject?.trim()) {
        contentQuery = contentQuery.ilike('resource_details.subject', `%${text(filters.subject)}%`);
        detailQuery = detailQuery.ilike('subject', `%${text(filters.subject)}%`);
      }
      if (filters.semester?.trim()) {
        contentQuery = contentQuery.ilike('resource_details.semester', `%${text(filters.semester)}%`);
        detailQuery = detailQuery.ilike('semester', `%${text(filters.semester)}%`);
      }
      if (filters.studyYear != null) {
        contentQuery = contentQuery.eq('resource_details.study_year', filters.studyYear);
        detailQuery = detailQuery.eq('study_year', filters.studyYear);
      }
      if (filters.resourceType?.trim()) {
        contentQuery = contentQuery.ilike('resource_details.resource_type', `%${text(filters.resourceType)}%`);
        detailQuery = detailQuery.ilike('resource_type', `%${text(filters.resourceType)}%`);
      }
      if (filters.id) {
        contentQuery = contentQuery.eq('id', filters.id);
        detailQuery = detailQuery.eq('content_id', filters.id);
      }
      if (filters.ids?.length) {
        contentQuery = contentQuery.in('id', filters.ids);
        detailQuery = detailQuery.in('content_id', filters.ids);
      }
      if (filters.ownerId) {
        contentQuery = contentQuery.eq('author_id', filters.ownerId);
        detailQuery = detailQuery.eq('contents.author_id', filters.ownerId);
      }

      const [contentResult, detailResult] = await Promise.all([contentQuery, detailQuery]);
      if (contentResult.error) throw contentResult.error;
      if (detailResult.error) throw detailResult.error;
      const matches = new Map<string, ContentWithDetail>();
      for (const row of (contentResult.data || []) as unknown as ContentWithDetail[]) matches.set(row.id, row);
      for (const row of (detailResult.data || []) as unknown as (ResourceDetail & { contents: Content | Content[] | null })[]) {
        const content = asContent(row.contents);
        if (content && !matches.has(content.id)) matches.set(content.id, { ...content, resource_details: row });
      }
      const ordered = [...matches.values()].sort((left, right) => {
        const published = (right.published_at || '').localeCompare(left.published_at || '');
        return published || right.id.localeCompare(left.id);
      });
      const contentCount = contentResult.count || 0;
      const detailCount = detailResult.count || 0;
      const allMatchesLoaded = contentCount <= candidateLimit && detailCount <= candidateLimit;
      contentRows = ordered.slice(offset, offset + limit);
      total = allMatchesLoaded ? ordered.length : Math.max(contentCount, detailCount, offset + limit + 1);
      rawCount = contentRows.length;
      hasMore = allMatchesLoaded ? ordered.length > offset + limit : true;
    } else {
      let query = v2.from('contents')
        .select(`${CONTENT_COLUMNS},resource_details!inner(${DETAIL_COLUMNS})`, { count: 'exact' })
        .eq('content_type', 'resource')
        .eq('status', 'published')
        .is('deleted_at', null)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .range(offset, offset + limit - 1);
      if (filters.institutionId) query = query.eq('institution_id', filters.institutionId);
      else if (institutionIds) query = query.in('institution_id', institutionIds);
      if (filters.degree?.trim()) query = query.ilike('resource_details.degree', `%${text(filters.degree)}%`);
      if (filters.subject?.trim()) query = query.ilike('resource_details.subject', `%${text(filters.subject)}%`);
      if (filters.semester?.trim()) query = query.ilike('resource_details.semester', `%${text(filters.semester)}%`);
      if (filters.studyYear != null) query = query.eq('resource_details.study_year', filters.studyYear);
      if (filters.resourceType?.trim()) query = query.ilike('resource_details.resource_type', `%${text(filters.resourceType)}%`);
      if (filters.id) query = query.eq('id', filters.id);
      if (filters.ids?.length) query = query.in('id', filters.ids);
      if (filters.ownerId) query = query.eq('author_id', filters.ownerId);

      const result = await query;
      if (result.error) throw result.error;
      contentRows = (result.data || []) as unknown as ContentWithDetail[];
      total = result.count || 0;
      rawCount = contentRows.length;
      hasMore = offset + contentRows.length < total;
    }

    const contents = contentRows as Content[];
    const ids = contents.map((row) => row.id);
    if (!ids.length) return { rows: [], total, hasMore: false, rawCount };

    const [attachments, bookmarks, institutions] = await Promise.all([
      v2.from('attachments').select(ATTACHMENT_COLUMNS).in('content_id', ids).order('position', { ascending: true }),
      v2.from('bookmarks').select('content_id').eq('user_id', user.id).in('content_id', ids),
      (v2 as unknown as typeof db).from('institutions').select('id,name').in('id', [...new Set(contents.map((row) => row.institution_id).filter((id): id is string => Boolean(id))) ]),
    ]);
    for (const response of [attachments, bookmarks, institutions]) if (response.error) throw response.error;
    const details = new Map(contentRows.map((row) => [row.id, asDetail(row.resource_details)]));
    const attachmentsById = new Map<string, Attachment[]>();
    for (const row of (attachments.data || []) as Attachment[]) attachmentsById.set(row.content_id, [...(attachmentsById.get(row.content_id) || []), row]);
    const bookmarked = new Set((bookmarks.data || []).map((row) => row.content_id));
    const institutionMap = new Map((institutions.data || []).map((row: Pick<Institution, 'id' | 'name'>) => [row.id, row]));
    const rows = contents.flatMap((content) => {
      const detail = details.get(content.id);
      return detail ? [{ content, detail, attachments: attachmentsById.get(content.id) || [], institution: content.institution_id ? institutionMap.get(content.institution_id) || null : null, bookmarked: bookmarked.has(content.id) }] : [];
    });
    return { rows, total, rawCount, hasMore };
  },

  async get(id: string): Promise<V2AcademicResourceRow | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid V2 academic resource ID.');
    const page = await this.page({ id, offset: 0, limit: 1 });
    return page.rows[0] || null;
  },
};
