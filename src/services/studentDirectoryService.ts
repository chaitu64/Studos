import type { StudentDirectoryProfile, StudentIdentity, StudyResource } from '../types/index';
import { requireSupabase } from './shared/supabase';
import { studentServicesService } from './studentServicesService';
import { listAllStudyResources } from './resourceApi';
import { studentCommunityService } from './studentCommunityService';
import { getIdeas } from './ideasService';
import { postService } from './postService';
import { formatInstitutionName } from '../utils/institutionDisplay';
import { isV2Enabled } from './v2/core/v2FeatureFlags';
import { v2ProfileRepository } from './v2/profile/v2ProfileRepository';
import type { V2ProfileContentType, V2ProfileCursor, V2ProfileSnapshot } from './v2/profile/v2ProfileRepository';
import { v2CollaborationRepository, type ProfileCollaborationCursor } from './v2/collaboration/v2CollaborationRepository';
import { v2TeamRepository } from './v2/teams/v2TeamRepository';
import { v2ReadRepository } from './v2/core/v2ReadRepository';
import { v2FeedRepository } from './v2/content/v2FeedRepository';

const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const asProfile = (row: any): StudentDirectoryProfile => {
  const profileId = String(row.profile_id || row.id || '');
  const authUserId = String(row.auth_user_id || row.id || '');
  const name = [row.first_name, row.middle_name, row.last_name].filter((part) => typeof part === 'string' && part.trim()).join(' ') || 'STUDOS member';
  return { id: authUserId, profileId, authUserId, identity: { type: 'real', id: authUserId }, isDemo: false, name, username: row.username || null, avatar: row.avatar_url || '', college: formatInstitutionName(row.college), branch: row.branch || '', degree: row.degree || '', studyYear: row.study_year == null ? '' : String(row.study_year), gradYear: row.graduation_year == null ? '' : String(row.graduation_year), shortBio: row.bio || '', skills: strings(row.skills), interests: strings(row.interests), githubUrl: row.github_url || undefined, linkedinUrl: row.linkedin_url || undefined, portfolioUrl: row.portfolio_url || undefined, openToTeams: row.open_to_teams === true, onboardingCompleted: row.onboarding_completed === true };
};
const profileColumns = 'first_name,middle_name,last_name,username,college,branch,degree,study_year,graduation_year,bio,skills,interests,avatar_url,github_url,linkedin_url,portfolio_url,open_to_teams,onboarding_completed';
export type StudentActivityItem = { id: string; kind: 'idea' | 'achievement' | 'post' | 'team' | 'service' | 'resource' | 'problem' | 'problem_solution' | 'help' | 'collaboration'; title: string; description: string; category?: string; createdAt: string; route: string; resource?: StudyResource; data?: any };
type V2ProfilePages = Partial<Record<V2ProfileContentType, { cursor: V2ProfileCursor | null; hasMore: boolean }>>;
type StudentPortfolio = { profile: StudentDirectoryProfile; activity: Record<string, StudentActivityItem[]>; sectionErrors: Record<string, string>; v2Pages: V2ProfilePages; v2CollaborationPages: Partial<Record<'idea' | 'project', { cursor: ProfileCollaborationCursor | null; hasMore: boolean }>>; v2SolutionPage: { cursor: V2ProfileCursor | null; hasMore: boolean } };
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
    const v2 = v2ReadRepository.schema();
    const [realResult] = await Promise.all([
      getAll(v2.from('profiles').select(`profile_id:id,auth_user_id,${profileColumns}`).order('created_at', { ascending: false })),
    ].map((request) => request.then((rows) => ({ rows, error: null as unknown })).catch((error: unknown) => ({ rows: [] as any[], error }))));
    if (realResult.error && __DEV__) console.warn('[Connect directory] Auth profile query failed.', realResult.error);
    if (realResult.error) throw realResult.error;
    const realRows = realResult.rows;
    const all: StudentDirectoryProfile[] = realRows.map(asProfile);
    const term = options.search?.trim().toLocaleLowerCase();
    const searchTerm = term?.replace(/^@/, '');
    const filtered = all.filter((student) => (!options.excludeAuthUserId || student.authUserId !== options.excludeAuthUserId) && (options.openToTeams !== true || student.openToTeams === true) && (options.completedOnly !== true || student.onboardingCompleted === true) && (!searchTerm || [student.name, student.username, student.college, student.branch, student.degree, ...student.skills, ...student.interests].filter(Boolean).join(' ').toLocaleLowerCase().includes(searchTerm)) && (!options.college || student.college === options.college) && (!options.branch || student.branch === options.branch) && (!options.studyYear || student.studyYear === options.studyYear));
    const offset = Math.max(0, options.offset || 0); const limit = Math.max(1, options.limit || 30);
    return { students: filtered.slice(offset, offset + limit), total: filtered.length, hasMore: offset + limit < filtered.length, colleges: [...new Set(all.map((student) => student.college).filter(Boolean))].sort(), branches: [...new Set(all.map((student) => student.branch).filter(Boolean))].sort() };
  },

  async portfolio(identity: StudentIdentity, onlySections?: string[]): Promise<StudentPortfolio> {
    const v2 = v2ReadRepository.schema();
    let profile: StudentDirectoryProfile;
    if (identity.type === 'real') {
      // Public profile UUIDs and Auth UUIDs are intentionally independent.
      // Resolve the route identity against both keys, then use auth_user_id for
      // content ownership filters and preserve profiles.id as profileId.
      let lookup = await v2.from('profiles').select(`id,auth_user_id,${profileColumns}`).eq('auth_user_id', identity.id).maybeSingle();
      if (lookup.error) throw lookup.error;
      if (!lookup.data) {
        lookup = await v2.from('profiles').select(`id,auth_user_id,${profileColumns}`).eq('id', identity.id).maybeSingle();
        if (lookup.error) throw lookup.error;
      }
      if (lookup.data?.auth_user_id) {
        profile = asProfile(lookup.data);
      } else {
        throw new Error('This student profile is not linked to an authentication account.');
      }
    } else {
      throw new Error('This profile is not linked to a Supabase Auth user. Only authenticated student profiles are discoverable.');
    }
    const ownerAuthId = profile.authUserId;
    const activity: StudentPortfolio['activity'] = { Ideas: [], Achievements: [], Posts: [], Builds: [], Problems: [], 'Help Needed': [], Polls: [], Collaborations: [], Contributions: [], Services: [], 'Team Roles': [], Teams: [] };
    const sectionErrors: Record<string, string> = {};
    const v2Pages: V2ProfilePages = {};
    const v2CollaborationPages: StudentPortfolio['v2CollaborationPages'] = {};
    let v2SolutionPage: StudentPortfolio['v2SolutionPage'] = { cursor: null, hasMore: false };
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
        const route = row.metadata?.v2Preview === true ? `/v2-content/${row.id}` : `/post/${row.id}`;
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
        return items.map((row) => item(row, 'idea', row.source === 'v2' ? `/v2-content/${row.id}` : `/ideahub/${row.id}`, row.description));
      }),
      ...(['Posts', 'Builds', 'Problems', 'Help Needed', 'Polls'] as const).map((key) => run(key, async () => (await postsTask)[key])),
      run('Problems', async () => (await studentCommunityService.problemsByAuthor(ownerAuthId)).map((row) => ({ ...item(row, 'problem', `/community/problem/${row.id}`), data: row }))),
      run('Help Needed', async () => (await studentCommunityService.helpRequestsByAuthor(ownerAuthId)).map((row) => ({ ...item(row, 'help', `/community/help/${row.id}`), data: row }))),
      run('Services', async () => (await studentServicesService.list({ providerId: ownerAuthId, limit: 100 })).map((row) => ({ ...item(row, 'service', `/service/${row.id}?source=${row.source === 'v2' ? 'v2' : 'legacy'}`, row.description), data: row }))),
      run('Team Roles', async () => {
        const page = await v2FeedRepository.page({ kind: 'team_opening', authorId: ownerAuthId, limit: 20 });
        return page.items.map((row) => ({ ...item({ id: row.content.id, title: row.teamOpening?.role_title || row.content.title, description: row.content.description, created_at: row.content.created_at }, 'team', `/team-opening/${row.content.id}`), category: row.teamOpening?.event_name || 'Team role', data: row }));
      }),
      run('Teams', async () => {
        const { data, error } = await (v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>).from('teams').select('id,title,payload,created_at').eq('owner_id', ownerAuthId).order('created_at', { ascending: false }).limit(100);
        if (error) throw error;
        return (data || []).map((row: any) => ({ ...item({ ...row, ...row.payload }, 'team', `/teams/${row.id}`), data: row }));
      }),
      run('Resources', async () => (await listAllStudyResources({ ownerId: ownerAuthId })).map((row) => ({ ...item({ id: row.id, title: row.title, description: row.description, subject: row.subject, createdAt: row.uploadedAt }, 'resource', `/resource/${row.id}`), resource: row, data: row }))),
      run('Collaborations', async () => {
        const page = await v2CollaborationRepository.profileCollaborations(ownerAuthId, 'idea', null, 20);
        return page.rows.map((row) => ({ ...item({ id: row.contentId, title: row.title, description: row.description, created_at: row.joinedAt }, 'collaboration', row.route), id: `collaboration:${row.contentId}`, category: 'Accepted collaboration', data: row }));
      }),
    ]);
    if (isV2Enabled('V2_PROFILE')) {
      // V2-owned content types must not silently fall back to legacy results.
      activity.Builds = []; activity.Ideas = []; activity.Achievements = []; activity.Resources = [];
      activity.Teams = []; activity.Collaborations = []; activity.Contributions = [];
      try {
        const snapshot = await v2ProfileRepository.load(ownerAuthId);
        const sectionFor: Record<V2ProfileContentType, string> = { project: 'Builds', idea: 'Ideas', achievement: 'Achievements', resource: 'Resources' };
        for (const [contentType, page] of Object.entries(snapshot.pages) as [V2ProfileContentType, V2ProfileSnapshot['pages'][V2ProfileContentType]][]) {
          const key = sectionFor[contentType];
          v2Pages[contentType] = { cursor: page.nextCursor, hasMore: page.hasMore };
          if (!include(key)) continue;
          activity[key] = page.items.map((row) => ({
            id: row.id, kind: contentType === 'idea' ? 'idea' : contentType === 'achievement' ? 'achievement' : contentType === 'resource' ? 'resource' : 'post',
            title: row.title, description: row.description, category: contentType,
            createdAt: row.created_at, route: contentType === 'resource' ? `/resource/${row.id}?source=v2` : `/v2-content/${row.id}`, data: { ...row, source: 'v2' },
          }));
        }
      } catch (error) {
        for (const key of ['Builds', 'Ideas', 'Achievements', 'Resources']) if (include(key)) sectionErrors[key] = error instanceof Error ? error.message : 'V2 portfolio section could not be loaded.';
      }
      try {
        const [ideaPage, projectPage] = await Promise.all([
          v2CollaborationRepository.profileCollaborations(ownerAuthId, 'idea'),
          v2CollaborationRepository.profileCollaborations(ownerAuthId, 'project'),
        ]);
        v2CollaborationPages.idea = { cursor: ideaPage.nextCursor, hasMore: ideaPage.hasMore };
        v2CollaborationPages.project = { cursor: projectPage.nextCursor, hasMore: projectPage.hasMore };
        activity.Collaborations = [...ideaPage.rows, ...projectPage.rows].map((row) => ({
          id: `v2-collaboration:${row.contentType}:${row.contentId}`, kind: 'collaboration' as const, title: row.title, description: row.description,
          category: `${row.contentType === 'idea' ? 'Idea' : 'Project'} collaboration · ${row.role?.trim() || 'Role not recorded'}`,
          createdAt: row.joinedAt, route: row.route, data: { ...row, source: 'v2' },
        })).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      } catch (error) {
        sectionErrors.Collaborations = error instanceof Error ? error.message : 'V2 collaboration contributions could not be loaded.';
      }
      try {
        const [owned, memberships] = await Promise.all([v2TeamRepository.ownedTeams(ownerAuthId), requireSupabase().auth.getUser()]);
        const memberRows = memberships.data.user?.id === ownerAuthId ? await v2TeamRepository.myMemberships() : [];
        activity.Teams = [
          ...owned.map((team) => ({ id: `owned-team:${team.id}`, kind: 'team' as const, title: team.title, description: typeof team.payload === 'object' && team.payload && 'description' in team.payload && typeof team.payload.description === 'string' ? team.payload.description : '', category: 'Owned team', createdAt: team.updated_at, route: `/teams/${team.id}`, data: { ...team, source: 'v2', role: 'Owner' } })),
          ...memberRows.flatMap((membership) => membership.team ? [{ id: `joined-team:${membership.team_id}`, kind: 'team' as const, title: membership.team.title, description: '', category: `Joined team · ${membership.role}`, createdAt: membership.joined_at, route: `/teams/${membership.team_id}`, data: { ...membership, source: 'v2' } }] : []),
        ];
      } catch (error) {
        sectionErrors.Teams = error instanceof Error ? error.message : 'V2 team relationships could not be loaded.';
      }
      try {
        const solutionPage = await v2ProfileRepository.problemSolutionsPage(ownerAuthId);
        v2SolutionPage = { cursor: solutionPage.nextCursor, hasMore: solutionPage.hasMore };
        activity.Contributions = solutionPage.items.map((item) => ({ id: `v2-solution:${item.id}`, kind: 'problem_solution', title: item.title, description: item.body,
          category: item.accepted ? 'Accepted problem solution' : 'Submitted problem solution', createdAt: item.createdAt, route: item.route, data: { ...item } }));
      } catch (error) {
        sectionErrors.Contributions = error instanceof Error ? error.message : 'V2 problem-solving contributions could not be loaded.';
      }
    }
    return { profile, activity, sectionErrors, v2Pages, v2CollaborationPages, v2SolutionPage };
  },

  async v2ProfileContentPage(ownerAuthId: string, contentType: V2ProfileContentType, cursor?: V2ProfileCursor | null) {
    const page = await v2ProfileRepository.contentPage(ownerAuthId, contentType, cursor);
    return { ...page, rows: page.items.map((row) => ({
      id: row.id, kind: contentType === 'idea' ? 'idea' as const : contentType === 'achievement' ? 'achievement' as const : contentType === 'resource' ? 'resource' as const : 'post' as const,
      title: row.title, description: row.description, category: contentType, createdAt: row.created_at,
      route: contentType === 'resource' ? `/resource/${row.id}?source=v2` : `/v2-content/${row.id}`, data: { ...row, source: 'v2' },
    })) };
  },

  async v2ProfileSolutionPage(ownerAuthId: string, cursor?: V2ProfileCursor | null) {
    const page = await v2ProfileRepository.problemSolutionsPage(ownerAuthId, cursor);
    return { ...page, rows: page.items.map((item) => ({ id: `v2-solution:${item.id}`, kind: 'problem_solution' as const, title: item.title, description: item.body,
      category: item.accepted ? 'Accepted problem solution' : 'Submitted problem solution', createdAt: item.createdAt, route: item.route, data: item })) };
  },

  async v2CollaborationPage(ownerAuthId: string, contentType: 'idea' | 'project', cursor?: ProfileCollaborationCursor | null) {
    const page = await v2CollaborationRepository.profileCollaborations(ownerAuthId, contentType, cursor);
    return { ...page, rows: page.rows.map((row) => ({ id: `v2-collaboration:${row.contentType}:${row.contentId}`, kind: 'collaboration' as const, title: row.title, description: row.description,
      category: `${row.contentType === 'idea' ? 'Idea' : 'Project'} collaboration · ${row.role?.trim() || 'Role not recorded'}`, createdAt: row.joinedAt, route: row.route, data: { ...row, source: 'v2' } })) };
  },
};
