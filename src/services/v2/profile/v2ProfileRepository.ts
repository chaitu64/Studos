import type { Tables } from '../../../../report/database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';

type Content = Tables<{ schema: 'studos_v2' }, 'contents'>;
type ProfileSkill = Tables<{ schema: 'studos_v2' }, 'profile_skills'>;
type ProfileLink = Tables<{ schema: 'studos_v2' }, 'profile_links'>;
type Featured = Tables<{ schema: 'studos_v2' }, 'profile_featured_items'>;

export type V2ProfileContentType = 'project' | 'idea' | 'achievement' | 'resource';
export type V2ProfileCursor = { createdAt: string; id: string };
export type V2PortfolioItem = Pick<Content, 'id' | 'author_id' | 'content_type' | 'title' | 'description' | 'created_at' | 'published_at'> & { source: 'v2' };
export type V2PortfolioPage = { items: V2PortfolioItem[]; nextCursor: V2ProfileCursor | null; hasMore: boolean };
export type V2ProblemSolutionItem = { id: string; problemId: string; title: string; body: string; createdAt: string; accepted: boolean; source: 'v2'; route: string };
export type V2ProblemSolutionPage = { items: V2ProblemSolutionItem[]; nextCursor: V2ProfileCursor | null; hasMore: boolean };
export type V2ProfileSnapshot = {
  ownerAuthId: string;
  items: V2PortfolioItem[];
  pages: Record<V2ProfileContentType, V2PortfolioPage>;
  skills: { name: string; proficiency: string | null }[] | null;
  links: ProfileLink[] | null;
  featured: Featured[] | null;
  followers: number | null;
  following: number | null;
};

const contentTypes: V2ProfileContentType[] = ['project', 'idea', 'achievement', 'resource'];
const defaultPageSize = 20;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function readPage(ownerAuthId: string, contentType: V2ProfileContentType, cursor: V2ProfileCursor | null = null, limit = defaultPageSize): Promise<V2PortfolioPage> {
  if (!uuid.test(ownerAuthId)) throw new Error('Invalid profile account ID.');
  if (cursor && (!uuid.test(cursor.id) || !Number.isFinite(Date.parse(cursor.createdAt)))) throw new Error('Invalid V2 portfolio cursor.');
  const pageSize = Math.max(1, Math.min(50, Math.floor(limit)));
  const v2 = v2ReadRepository.schema();
  let query = v2.from('contents').select('id,author_id,content_type,title,description,created_at,published_at')
    .eq('author_id', ownerAuthId).eq('content_type', contentType).eq('status', 'published').is('deleted_at', null)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1);
  if (cursor) query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`);
  const { data, error } = await query;
  if (error) throw error;
  const rows = data || [];
  const hasMore = rows.length > pageSize;
  const selected = rows.slice(0, pageSize);
  const last = selected[selected.length - 1];
  return {
    items: selected.map((row) => ({ ...row, source: 'v2' as const })),
    nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null,
    hasMore,
  };
}

/** Read only. RLS controls each relation; private profile extensions are owner only. */
export const v2ProfileRepository = {
  async contentPage(ownerAuthId: string, contentType: V2ProfileContentType, cursor?: V2ProfileCursor | null, limit?: number): Promise<V2PortfolioPage> {
    const { data: { user }, error } = await requireSupabase().auth.getUser();
    if (error) throw error;
    if (!user) throw new Error('Sign in to view V2 portfolio content.');
    return readPage(ownerAuthId, contentType, cursor, limit);
  },

  async problemSolutionsPage(ownerAuthId: string, cursor: V2ProfileCursor | null = null, limit = defaultPageSize): Promise<V2ProblemSolutionPage> {
    if (!uuid.test(ownerAuthId)) throw new Error('Invalid profile account ID.');
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view problem-solving contributions.');
    if (cursor && (!uuid.test(cursor.id) || !Number.isFinite(Date.parse(cursor.createdAt)))) throw new Error('Invalid problem-solution cursor.');
    const pageSize = Math.max(1, Math.min(50, Math.floor(limit)));
    const v2 = v2ReadRepository.schema();
    let query = v2.from('problem_solutions').select('id,problem_id,author_id,title,body,created_at,status').eq('author_id', ownerAuthId).eq('status', 'active')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1);
    if (cursor) query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`);
    const { data, error } = await query;
    if (error) throw error;
    const rawRows = data || [];
    const hasMore = rawRows.length > pageSize;
    const rows = rawRows.slice(0, pageSize);
    const problemIds = [...new Set(rows.map((row) => row.problem_id))];
    const [contents, details] = problemIds.length ? await Promise.all([
      v2.from('contents').select('id,visibility,status,deleted_at').in('id', problemIds).eq('content_type', 'problem').eq('status', 'published').is('deleted_at', null).neq('visibility', 'private'),
      v2.from('problem_details').select('content_id,accepted_solution_id').in('content_id', problemIds),
    ]) : [{ data: [], error: null }, { data: [], error: null }];
    if (contents.error) throw contents.error;
    if (details.error) throw details.error;
    const visibleProblems = new Set((contents.data || []).map((row) => row.id));
    const acceptedByProblem = new Map((details.data || []).map((row) => [row.content_id, row.accepted_solution_id]));
    const last = rows[rows.length - 1];
    return {
      items: rows.filter((row) => visibleProblems.has(row.problem_id)).map((row) => ({ id: row.id, problemId: row.problem_id, title: row.title || 'Problem solution', body: row.body,
        createdAt: row.created_at, accepted: acceptedByProblem.get(row.problem_id) === row.id, source: 'v2' as const, route: `/v2-content/${row.problem_id}` })),
      nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null,
      hasMore,
    };
  },

  async load(ownerAuthId: string): Promise<V2ProfileSnapshot> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view a V2 profile.');
    const own = user.id === ownerAuthId;
    const pageEntries = await Promise.all(contentTypes.map(async (type) => [type, await readPage(ownerAuthId, type)] as const));
    const pages = Object.fromEntries(pageEntries) as Record<V2ProfileContentType, V2PortfolioPage>;
    const items = contentTypes.flatMap((type) => pages[type].items);
    if (!own) return { ownerAuthId, items, pages, skills: null, links: null, featured: null, followers: null, following: null };
    const v2 = v2ReadRepository.schema();
    const [skillRows, links, featured, followers, following] = await Promise.all([
      v2.from('profile_skills').select('user_id,skill_id,proficiency').eq('user_id', ownerAuthId).limit(100),
      v2.from('profile_links').select('id,user_id,link_type,url').eq('user_id', ownerAuthId).limit(50),
      v2.from('profile_featured_items').select('user_id,content_id,position').eq('user_id', ownerAuthId).order('position').limit(50),
      v2.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', ownerAuthId),
      v2.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', ownerAuthId),
    ]);
    for (const result of [skillRows, links, featured, followers, following]) if (result.error) throw result.error;
    const skillIds = (skillRows.data || []).map((row: ProfileSkill) => row.skill_id);
    let names = new Map<string, string>();
    if (skillIds.length) {
      const result = await v2.from('skills').select('id,name').in('id', skillIds);
      if (result.error) throw result.error;
      names = new Map((result.data || []).map((row) => [row.id, row.name]));
    }
    return {
      ownerAuthId, items, pages,
      skills: (skillRows.data || []).flatMap((row: ProfileSkill) => { const name = names.get(row.skill_id); return name ? [{ name, proficiency: row.proficiency }] : []; }),
      links: links.data || [],
      featured: (featured.data || []).filter((row: Featured) => items.some((item) => item.id === row.content_id)),
      followers: followers.count, following: following.count,
    };
  },
};
