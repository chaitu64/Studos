import type { StudentDirectoryProfile, StudentIdentity, StudyResource } from '../types';
import { requireSupabase } from './supabase';
import { studentServicesService } from './studentServicesService';
import { listAllStudyResources } from './resourceApi';
import { studentCommunityService } from './studentCommunityService';
import { getIdeas } from './ideasService';
import { postService } from './postService';
import { formatInstitutionName } from '../utils/institutionDisplay';

const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const asProfile = (row: any): StudentDirectoryProfile => {
  const profileId = String(row.profile_id || row.id || '');
  const authUserId = String(row.auth_user_id || row.id || '');
  const name = [row.first_name, row.middle_name, row.last_name].filter((part) => typeof part === 'string' && part.trim()).join(' ') || 'STUDOS member';
  return { id: authUserId, profileId, authUserId, identity: { type: 'real', id: authUserId }, isDemo: false, name, avatar: row.avatar_url || '', college: formatInstitutionName(row.college), branch: row.branch || '', degree: row.degree || '', studyYear: row.study_year == null ? '' : String(row.study_year), gradYear: row.graduation_year == null ? '' : String(row.graduation_year), shortBio: row.bio || '', skills: strings(row.skills), interests: strings(row.interests), githubUrl: row.github_url || undefined, linkedinUrl: row.linkedin_url || undefined, portfolioUrl: row.portfolio_url || undefined, openToTeams: row.open_to_teams === true, onboardingCompleted: row.onboarding_completed === true };
};
const profileColumns = 'first_name,middle_name,last_name,college,branch,degree,study_year,graduation_year,bio,skills,interests,avatar_url,github_url,linkedin_url,portfolio_url,open_to_teams,onboarding_completed';
export type StudentActivityItem = { id: string; kind: 'idea' | 'post' | 'team' | 'service' | 'resource' | 'problem' | 'help' | 'collaboration'; title: string; description: string; category?: string; createdAt: string; route: string; resource?: StudyResource; data?: any };
export type StudentPortfolio = { profile: StudentDirectoryProfile; activity: Record<string, StudentActivityItem[]>; sectionErrors: Record<string, string> };
async function getAll(query: any) {
  const rows: any[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await query.range(from, from + 499);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 500) return rows;
  }
}

export const studentDirectoryService = {
  async list(options: { search?: string; college?: string; branch?: string; studyYear?: string; offset?: number; limit?: number; openToTeams?: boolean; completedOnly?: boolean; excludeAuthUserId?: string } = {}) {
    const db = requireSupabase();
    const [realResult] = await Promise.all([
      getAll(db.from('profiles').select(`profile_id:id,auth_user_id,${profileColumns}`).not('auth_user_id', 'is', null).order('created_at', { ascending: false })),
    ].map((request) => request.then((rows) => ({ rows, error: null as unknown })).catch((error: unknown) => ({ rows: [] as any[], error }))));
    if (realResult.error && __DEV__) console.warn('[Connect directory] Auth profile query failed.', realResult.error);
    if (realResult.error) throw realResult.error;
    const realRows = realResult.rows;
    const all: StudentDirectoryProfile[] = realRows.map(asProfile);
    const term = options.search?.trim().toLocaleLowerCase();
    const filtered = all.filter((student) => (!options.excludeAuthUserId || student.authUserId !== options.excludeAuthUserId) && (options.openToTeams !== true || student.openToTeams === true) && (options.completedOnly !== true || student.onboardingCompleted === true) && (!term || [student.name, student.college, student.branch, student.degree, ...student.skills, ...student.interests].join(' ').toLocaleLowerCase().includes(term)) && (!options.college || student.college === options.college) && (!options.branch || student.branch === options.branch) && (!options.studyYear || student.studyYear === options.studyYear));
    const offset = Math.max(0, options.offset || 0); const limit = Math.max(1, options.limit || 30);
    return { students: filtered.slice(offset, offset + limit), total: filtered.length, hasMore: offset + limit < filtered.length, colleges: [...new Set(all.map((student) => student.college).filter(Boolean))].sort(), branches: [...new Set(all.map((student) => student.branch).filter(Boolean))].sort() };
  },

  async portfolio(identity: StudentIdentity, onlySections?: string[]): Promise<StudentPortfolio> {
    const db = requireSupabase();
    let profile: StudentDirectoryProfile;
    if (identity.type === 'real') {
      // Public profile UUIDs and Auth UUIDs are intentionally independent.
      // Resolve the route identity against both keys, then use auth_user_id for
      // content ownership filters and preserve profiles.id as profileId.
      let lookup = await db.from('profiles').select(`id,auth_user_id,${profileColumns}`).eq('auth_user_id', identity.id).maybeSingle();
      if (lookup.error) throw lookup.error;
      if (!lookup.data) {
        lookup = await db.from('profiles').select(`id,auth_user_id,${profileColumns}`).eq('id', identity.id).maybeSingle();
        if (lookup.error) throw lookup.error;
      }
      if (!lookup.data?.auth_user_id) throw new Error('This student profile is not linked to an authentication account.');
      profile = asProfile(lookup.data);
    } else {
      throw new Error('This profile is not linked to a Supabase Auth user. Only authenticated student profiles are discoverable.');
    }
    const ownerAuthId = profile.authUserId;
    const activity: StudentPortfolio['activity'] = { Ideas: [], Posts: [], Builds: [], Problems: [], 'Help Needed': [], Polls: [], Collaborations: [], Contributions: [], Services: [], 'Team Roles': [] };
    const sectionErrors: Record<string, string> = {};
    const include = (key: string) => !onlySections?.length || onlySections.includes(key);
    const run = async (key: string, load: () => Promise<StudentActivityItem[]>) => {
      if (!include(key)) return;
      try { activity[key] = [...(activity[key] || []), ...await load()]; }
      catch (error) { sectionErrors[key] = error instanceof Error ? error.message : 'Could not load this section.'; }
    };
    const item = (row: any, kind: StudentActivityItem['kind'], route: string, description?: string): StudentActivityItem => ({ id: row.id, kind, title: String(row.title || row.name || 'Untitled'), description: String(description ?? row.description ?? row.content ?? row.tagline ?? ''), category: String(row.post_type || row.category || row.subject || ''), createdAt: row.created_at || row.createdAt || '', route, data: row });
    const postsTask = (include('Posts') || include('Builds') || include('Problems') || include('Help Needed') || include('Polls')) ? (async () => {
      const { posts } = await postService.feed(1, 100, undefined, ownerAuthId);
      const groups: Record<string, StudentActivityItem[]> = { Posts: [], Builds: [], Problems: [], 'Help Needed': [], Polls: [] };
      for (const row of posts) {
        const route = `/post/${row.id}`;
        const post = item(row, 'post', route, row.content);
        const type = String(row.type || '').toLowerCase();
        if (type === 'project') groups.Builds.push(post);
        else if (type === 'question') groups.Problems.push(post);
        else if (type === 'event_collab') groups['Help Needed'].push(post);
        else if (type === 'poll') groups.Polls.push(post);
        else groups.Posts.push(post);
      }
      return groups;
    })() : Promise.resolve({ Posts: [], Builds: [], Problems: [], 'Help Needed': [], Polls: [] } as Record<string, StudentActivityItem[]>);
    await Promise.all([
      run('Ideas', async () => {
        const { items } = await getIdeas({ authorId: ownerAuthId, limit: 100 });
        return items.map((row) => item(row, 'idea', `/ideahub/${row.id}`, row.description));
      }),
      ...(['Posts', 'Builds', 'Problems', 'Help Needed', 'Polls'] as const).map((key) => run(key, async () => (await postsTask)[key])),
      run('Problems', async () => (await studentCommunityService.problemsByAuthor(ownerAuthId)).map((row) => ({ ...item(row, 'problem', `/community/problem/${row.id}`), data: row }))),
      run('Help Needed', async () => (await studentCommunityService.helpRequestsByAuthor(ownerAuthId)).map((row) => ({ ...item(row, 'help', `/community/help/${row.id}`), data: row }))),
      run('Services', async () => (await studentServicesService.list({ providerId: ownerAuthId, limit: 100 })).map((row: any) => ({ ...item(row, 'service', `/service/${row.id}`, row.description), data: row }))),
      run('Team Roles', async () => {
        const { data, error } = await db.from('team_openings').select('id,author_id,event_name,role_title,description,skills_needed,openings,status,created_at').eq('author_id', ownerAuthId).order('created_at', { ascending: false }).limit(100);
        if (error) throw error;
        return (data || []).map((row: any) => ({ ...item({ ...row, title: row.role_title }, 'team', `/team-opening/${row.id}`, row.description), category: row.event_name || 'Team role', data: row }));
      }),
      run('Teams', async () => {
        const { data, error } = await db.from('teams').select('id,title,payload,created_at').eq('owner_id', ownerAuthId).order('created_at', { ascending: false }).limit(100);
        if (error) throw error;
        return (data || []).map((row: any) => ({ ...item({ ...row, ...row.payload }, 'team', `/teams/${row.id}`), data: row }));
      }),
      run('Resources', async () => (await listAllStudyResources({ ownerId: ownerAuthId })).map((row) => ({ ...item({ id: row.id, title: row.title, description: row.description, subject: row.subject, createdAt: row.uploadedAt }, 'resource', `/resource/${row.id}`), resource: row, data: row }))),
      run('Collaborations', async () => {
        // Current schema stores accepted idea participation in idea_collaborators.
        // team_members and post_collaborations are not present in this database.
        const ideaCollaborations = await db.from('idea_collaborators').select('idea_id,joined_at').eq('user_id', ownerAuthId);
        if (ideaCollaborations.error) throw ideaCollaborations.error;
        const ideaIds = [...new Set((ideaCollaborations.data || []).map((row: any) => row.idea_id))];
        const ideasResult = ideaIds.length ? await db.from('ideas').select('id,title,description,category,created_at,author_id').in('id', ideaIds).not('author_id', 'is', null) : { data: [], error: null };
        if (ideasResult.error) throw ideasResult.error;
        const joinedAt = new Map((ideaCollaborations.data || []).map((row: any) => [row.idea_id, row.joined_at]));
        return (ideasResult.data || []).filter((row: any) => row.author_id !== ownerAuthId).map((row: any) => ({ ...item(row, 'collaboration', `/ideahub/${row.id}`), id: `collaboration:${row.id}`, category: 'Accepted collaboration', createdAt: joinedAt.get(row.id) || row.created_at, data: row }));
      }),
    ]);
    return { profile, activity, sectionErrors };
  },
};
