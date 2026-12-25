import type { Tables } from '../../../types/v2Database.generated';
import { formatStudentName } from '../../../utils/studentName';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2ProfileDirectoryRepository } from '../profile/v2ProfileDirectoryRepository';
import { resolveContentPhoto } from '../content/contentMediaService';
import type { StudentIdea } from '../../ideasService';

type Content = Tables<{ schema: 'studos_v2' }, 'contents'>;
type IdeaDetail = Tables<{ schema: 'studos_v2' }, 'idea_details'>;
type RequestStatus = Tables<{ schema: 'studos_v2' }, 'collaboration_requests'>['status'];
type IdeaCursor = { publishedAt: string; id: string };
type IdeaPage = { items: StudentIdea[]; total: number; hasMore: boolean; nextCursor: IdeaCursor | null; interactionErrors: string[] };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validHttpUrl = (value: string | null) => {
  if (!value) return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
};
const visibleString = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value : null;

/** Read-only Idea Hub boundary. RLS remains authoritative for visibility and profiles. */
export const v2IdeaHubRepository = {
  async savedIds(): Promise<string[]> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    if (!user) return [];
    const { data, error } = await v2ReadRepository.schema().from('bookmarks').select('content_id').eq('user_id', user.id);
    if (error) throw error;
    return [...new Set((data || []).map((row) => row.content_id))];
  },
  async savedRows(): Promise<{ idea_id: string; created_at: string }[]> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view saved V2 ideas.');
    const rows: { idea_id: string; created_at: string }[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await v2ReadRepository.schema().from('bookmarks').select('content_id,created_at')
        .eq('user_id', user.id).order('created_at', { ascending: false }).range(from, from + 499);
      if (error) throw error;
      rows.push(...(data || []).map((row) => ({ idea_id: row.content_id, created_at: row.created_at })));
      if (!data || data.length < 500) return rows;
    }
  },
  async page(options: { offset?: number; limit?: number; search?: string; category?: string; skill?: string; collaborationOpen?: boolean; institutionId?: string; authorId?: string; excludeAuthorId?: string; visibility?: 'public'; ideaIds?: string[]; cursor?: IdeaCursor | null } = {}): Promise<IdeaPage> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading the V2 Idea Hub.');
    const offset = Math.max(0, Math.floor(options.offset || 0));
    const limit = Math.min(100, Math.max(1, Math.floor(options.limit || 8)));
    if (options.cursor && (!uuidPattern.test(options.cursor.id) || !Number.isFinite(Date.parse(options.cursor.publishedAt)))) throw new Error('Invalid V2 Idea Hub cursor.');
    const v2 = v2ReadRepository.schema();

    let categoryId: string | undefined;
    if (options.category && options.category.toLowerCase() !== 'all') {
      const categoryResult = await v2.from('categories').select('id').ilike('name', options.category).limit(1).maybeSingle();
      if (categoryResult.error) throw categoryResult.error;
      if (!categoryResult.data) return { items: [], total: 0, hasMore: false, nextCursor: null, interactionErrors: [] };
      categoryId = categoryResult.data.id;
    }
    let skillId: string | undefined;
    if (options.skill?.trim()) {
      const skillResult = await v2.from('skills').select('id').ilike('name', options.skill.trim()).limit(1).maybeSingle();
      if (skillResult.error) throw skillResult.error;
      if (!skillResult.data) return { items: [], total: 0, hasMore: false, nextCursor: null, interactionErrors: [] };
      skillId = skillResult.data.id;
    }
    let skillContentIds: string[] | undefined;
    if (skillId) {
      const matches = await v2.from('content_skills').select('content_id').eq('skill_id', skillId).eq('relationship_type', 'required');
      if (matches.error) throw matches.error;
      skillContentIds = [...new Set((matches.data || []).map((row) => row.content_id))];
      if (!skillContentIds.length) return { items: [], total: 0, hasMore: false, nextCursor: null, interactionErrors: [] };
    }

    const select = 'id,author_id,content_type,title,description,category_id,visibility,institution_id,status,created_at,published_at,deleted_at';
    let query = v2.from('contents').select(select, { count: 'exact' }).eq('content_type', 'idea').eq('status', 'published').is('deleted_at', null)
      .order('published_at', { ascending: false }).order('id', { ascending: false });
    if (categoryId) query = query.eq('category_id', categoryId);
    if (options.institutionId) query = query.eq('institution_id', options.institutionId);
    if (options.authorId) query = query.eq('author_id', options.authorId);
    if (options.excludeAuthorId) query = query.neq('author_id', options.excludeAuthorId);
    if (options.visibility) query = query.eq('visibility', options.visibility);
    if (options.ideaIds) {
      if (!options.ideaIds.length) return { items: [], total: 0, hasMore: false, nextCursor: null, interactionErrors: [] };
      query = query.in('id', options.ideaIds);
    }
    if (skillContentIds) query = query.in('id', skillContentIds);
    if (options.collaborationOpen !== undefined) {
      const collaboration = await v2.from('idea_details').select('content_id').eq('collaboration_open', options.collaborationOpen);
      if (collaboration.error) throw collaboration.error;
      const matchingIds = [...new Set((collaboration.data || []).map((row) => row.content_id))];
      if (!matchingIds.length) return { items: [], total: 0, hasMore: false, nextCursor: null, interactionErrors: [] };
      query = query.in('id', matchingIds);
    }
    if (options.search?.trim()) {
      const term = options.search.trim().replace(/[%,()]/g, ' ');
      query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
    }
    if (options.cursor) {
      const at = new Date(options.cursor.publishedAt).toISOString();
      query = query.or(`published_at.lt.${at},and(published_at.eq.${at},id.lt.${options.cursor.id})`);
    }
    const pageStart = options.cursor ? 0 : offset;
    const { data, count, error } = await query.range(pageStart, pageStart + limit - (options.cursor ? 0 : 1));
    if (error) throw error;
    const fetched = (data || []) as unknown as Content[];
    const hasCursorMore = Boolean(options.cursor && fetched.length > limit);
    const contents = options.cursor ? fetched.slice(0, limit) : fetched;
    if (!contents.length) return { items: [], total: count || 0, hasMore: false, nextCursor: null, interactionErrors: [] };
    const ids = contents.map((row) => row.id);
    const authorIds = [...new Set(contents.map((row) => row.author_id))];
    const [profiles, details, categoryRows, skillRows, tagRows, links, attachments, reactions, bookmarks, requests, collaborators] = await Promise.all([
      // Profile visibility is supplementary to public idea visibility. If
      // the directory itself is denied by the active profile permissions,
      // continue with anonymous author metadata for the published ideas.
      v2ProfileDirectoryRepository.byAuthOrProfileIds(authorIds),
      v2.from('idea_details').select('*').in('content_id', ids),
      contents.some((row) => row.category_id) ? v2.from('categories').select('id,name').in('id', [...new Set(contents.map((row) => row.category_id).filter((value): value is string => Boolean(value)))]) : Promise.resolve({ data: [], error: null }),
      v2.from('content_skills').select('content_id,skill_id,relationship_type').in('content_id', ids),
      v2.from('content_tags').select('content_id,tag_id').in('content_id', ids),
      v2.from('content_links').select('content_id,url,link_type,position').in('content_id', ids).order('position'),
      v2.from('attachments').select('content_id,external_url,storage_bucket,storage_path,mime_type,position').in('content_id', ids).order('position'),
      v2.from('reactions').select('content_id').eq('user_id', user.id).eq('content_type', 'idea').in('content_id', ids),
      v2.from('bookmarks').select('content_id').eq('user_id', user.id).in('content_id', ids),
      v2.from('collaboration_requests').select('content_id,status,created_at').eq('applicant_id', user.id).in('content_id', ids).order('created_at', { ascending: false }),
      v2.from('content_collaborators').select('content_id,user_id,role,joined_at').eq('user_id', user.id).in('content_id', ids),
    ]);
    const named = { details, categories: categoryRows, skills: skillRows, tags: tagRows, links, attachments, reactions, bookmarks, requests, collaborators };
    for (const [name, result] of Object.entries(named)) if (result.error) throw new Error(`V2 Idea Hub ${name} read failed: ${result.error.message}`);

    const skillIds = [...new Set((skillRows.data || []).map((row) => row.skill_id))];
    const tagIds = [...new Set((tagRows.data || []).map((row) => row.tag_id))];
    const [skillNames, tagNames] = await Promise.all([
      skillIds.length ? v2.from('skills').select('id,name').in('id', skillIds) : Promise.resolve({ data: [], error: null }),
      tagIds.length ? v2.from('tags').select('id,name').in('id', tagIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (skillNames.error) throw skillNames.error;
    if (tagNames.error) throw tagNames.error;
    const attachmentUrls = new Map<string, string>();
    await Promise.all((attachments.data || []).filter((row) => row.storage_path && row.mime_type?.startsWith('image/')).map(async (row) => {
      const url = await resolveContentPhoto(row.storage_path!, row.storage_bucket || undefined);
      if (url) attachmentUrls.set(`${row.content_id}:${row.position}`, url);
    }));
    const profilesById = profiles;
    const detailsById = new Map((details.data || []).map((row) => [row.content_id, row as IdeaDetail]));
    const categoriesById = new Map((categoryRows.data || []).map((row) => [row.id, row.name]));
    const skillsById = new Map((skillNames.data || []).map((row) => [row.id, row.name]));
    const tagsById = new Map((tagNames.data || []).map((row) => [row.id, row.name]));
    const sparked = new Set((reactions.data || []).map((row) => row.content_id));
    const saved = new Set((bookmarks.data || []).map((row) => row.content_id));
    const requestByContent = new Map<string, RequestStatus>();
    for (const row of requests.data || []) if (!requestByContent.has(row.content_id)) requestByContent.set(row.content_id, row.status);
    const names = (rows: { content_id: string; skill_id?: string; tag_id?: string }[], field: 'skill_id' | 'tag_id', map: Map<string, string>, contentId: string) => rows.filter((row) => row.content_id === contentId).map((row) => map.get(row[field] || '')).filter((value): value is string => Boolean(value));
    const items: StudentIdea[] = contents.map((content) => {
      const raw = profilesById.get(content.author_id);
      const detail = detailsById.get(content.id);
      const latestStatus = requestByContent.get(content.id);
      const knownStatus: StudentIdea['requestStatus'] = latestStatus === 'pending' || latestStatus === 'accepted' || latestStatus === 'rejected' || latestStatus === 'withdrawn' ? latestStatus : null;
      const relatedSkills = (skillRows.data || []).filter((row) => row.content_id === content.id);
      const requiredSkills = relatedSkills.filter((row) => row.relationship_type === 'required').map((row) => skillsById.get(row.skill_id)).filter((value): value is string => Boolean(value));
      const externalLinks = (links.data || []).filter((row) => row.content_id === content.id).map((row) => row.url).filter(validHttpUrl);
      const safeAttachments = (attachments.data || []).filter((row) => row.content_id === content.id).map((row) => row.external_url || attachmentUrls.get(`${row.content_id}:${row.position}`) || null).filter((url): url is string => validHttpUrl(url));
      // Public content visibility is independent from profile-directory
      // visibility. A profile may be hidden by RLS while the published idea
      // remains readable, so do not fail the whole page for one missing row.
      const authorName = raw ? formatStudentName(raw) : 'StudOS member';
      return {
        id: content.id, source: 'v2' as const, isOwn: content.author_id === user.id, visibility: content.visibility === 'private' ? 'private' : 'public',
        author: { id: raw?.auth_user_id || content.author_id, identity: { type: 'real', id: raw?.auth_user_id || content.author_id }, name: authorName, username: raw?.username || null, avatarUrl: raw ? visibleString(raw.avatar_url) : null, college: raw ? visibleString(raw.college) : null, branch: raw ? visibleString(raw.branch) : null, studyYear: raw?.study_year == null ? null : String(raw.study_year) },
        title: content.title, description: content.description, problemStatement: detail?.problem_statement || '', proposedSolution: detail?.proposed_solution || '', targetAudience: detail?.target_audience || '',
        category: content.category_id ? categoriesById.get(content.category_id) || null : null, ideaType: detail?.idea_type || null, stage: detail?.stage || null,
        tags: names(tagRows.data || [], 'tag_id', tagsById, content.id), skillsNeeded: requiredSkills, rolesNeeded: detail?.roles_needed || [], collaborationOpen: detail?.collaboration_open || false,
        githubUrl: (links.data || []).find((row) => row.content_id === content.id && row.link_type === 'github' && validHttpUrl(row.url))?.url || null,
        youtubeUrl: (links.data || []).find((row) => row.content_id === content.id && row.link_type === 'youtube' && validHttpUrl(row.url))?.url || null,
        links: externalLinks.filter((url, index, all) => all.indexOf(url) === index), images: safeAttachments.filter((url) => (attachments.data || []).some((row) => row.content_id === content.id && row.mime_type?.startsWith('image/') && (row.external_url === url || attachmentUrls.get(`${row.content_id}:${row.position}`) === url))), createdAt: content.published_at || content.created_at,
        sparkCount: null, commentCount: null, collaboratorCount: null, isSparkedByViewer: sparked.has(content.id), isSavedByViewer: saved.has(content.id), bookmarkAvailable: true, requestStatus: knownStatus,
      };
    });
    const last = contents[contents.length - 1];
    return { items, total: count || 0, hasMore: options.cursor ? hasCursorMore : offset + items.length < (count || 0), nextCursor: last?.published_at ? { publishedAt: last.published_at, id: last.id } : null, interactionErrors: [] };
  },
  async discover(options: { search?: string; category?: string; ideaIds?: string[]; cursor?: IdeaCursor | null; limit?: number } = {}): Promise<IdeaPage> {
    const { data: { user }, error } = await requireSupabase().auth.getUser();
    if (error) throw error;
    if (!user) throw new Error('Sign in to discover ideas.');
    // Discovery includes the viewer's published ideas too; RLS and content status
    // remain the authority for which rows are visible.
    const page = await this.page({ ...options, visibility: 'public' });
    if (!options.ideaIds?.length) return page;
    const order = new Map(options.ideaIds.map((id, index) => [id, index]));
    return { ...page, items: [...page.items].sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER)) };
  },
  async detail(id: string): Promise<StudentIdea | null> {
    if (!uuidPattern.test(id)) throw new Error('Invalid V2 idea ID.');
    const page = await this.page({ ideaIds: [id], limit: 1 });
    return page.items[0] || null;
  },
  isV2Id(id: string) { return uuidPattern.test(id); },
};
