import type { Tables } from '../../../../report/database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';

type Team = Tables<'teams'>;
type TeamMember = Tables<{ schema: 'studos_v2' }, 'team_members'>;
export type V2TeamMembership = Pick<TeamMember, 'team_id' | 'user_id' | 'role' | 'joined_at'> & { team: Pick<Team, 'id' | 'owner_id' | 'title' | 'visibility'> | null };
export type V2OwnedTeam = Pick<Team, 'id' | 'owner_id' | 'title' | 'payload' | 'visibility' | 'created_at' | 'updated_at'>;
export type V2TeamOpening = {
  contentId: string;
  teamId: string;
  contentTitle: string;
  openingTitle: string;
  description: string | null;
  positionsAvailable: number;
  status: string;
  deadline: string | null;
};

/** Read-only team boundary. Membership RLS intentionally returns only the signed-in student's rows. */
export const v2TeamRepository = {
  async ownedTeams(ownerAuthId?: string): Promise<V2OwnedTeam[]> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view V2 teams.');
    const resolvedOwnerId = ownerAuthId || user.id;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(resolvedOwnerId)) throw new Error('Invalid team owner account ID.');
    const { data, error } = await client.from('teams').select('id,owner_id,title,payload,visibility,created_at,updated_at')
      .eq('owner_id', resolvedOwnerId).order('updated_at', { ascending: false }).order('id', { ascending: false }).limit(50);
    if (error) throw error;
    return data || [];
  },

  async myMemberships(): Promise<V2TeamMembership[]> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view V2 team memberships.');
    const { data, error } = await v2ReadRepository.schema().from('team_members').select('team_id,user_id,role,joined_at')
      .eq('user_id', user.id).order('joined_at', { ascending: false }).limit(100);
    if (error) throw error;
    const ids = [...new Set((data || []).map((row) => row.team_id))];
    const teams = ids.length ? await client.from('teams').select('id,owner_id,title,visibility').in('id', ids) : { data: [], error: null };
    if (teams.error) throw teams.error;
    const byId = new Map((teams.data || []).map((team) => [team.id, team]));
    return (data || []).map((row) => ({ ...row, team: byId.get(row.team_id) || null }));
  },

  async openings(teamIds?: string[]): Promise<V2TeamOpening[]> {
    const v2 = v2ReadRepository.schema();
    let query = v2.from('team_opening_details').select('content_id,team_id,role_title,positions_available,application_deadline,opening_status')
      .eq('opening_status', 'open').order('content_id', { ascending: false }).limit(100);
    if (teamIds) {
      if (!teamIds.length) return [];
      query = query.in('team_id', [...new Set(teamIds)]);
    }
    const details = await query;
    if (details.error) throw details.error;
    const eligible = (details.data || []).filter((row) => row.team_id && (!row.application_deadline || Date.parse(row.application_deadline) > Date.now()));
    const contentIds = eligible.map((row) => row.content_id);
    if (!contentIds.length) return [];
    const contents = await v2.from('contents').select('id,title,description,status,deleted_at,content_type').in('id', contentIds).eq('content_type', 'team_opening').eq('status', 'published').is('deleted_at', null);
    if (contents.error) throw contents.error;
    const byId = new Map((contents.data || []).map((row) => [row.id, row]));
    return eligible.flatMap((opening) => {
      const content = byId.get(opening.content_id);
      if (!content || !opening.team_id) return [];
      return [{ contentId: opening.content_id, teamId: opening.team_id, contentTitle: content.title, openingTitle: opening.role_title,
        description: content.description, positionsAvailable: opening.positions_available, status: 'open', deadline: opening.application_deadline }];
    });
  },

  createTeam(): never { throw new Error('V2 team creation is unavailable: no reviewed V2 team creation RPC is exported.'); },
  editTeam(): never { throw new Error('V2 team editing is unavailable: no reviewed V2 team management RPC is exported.'); },
  leaveTeam(): never { throw new Error('V2 team membership changes are unavailable: no reviewed V2 team membership RPC is exported.'); },
  removeMember(): never { throw new Error('V2 member removal is unavailable: no reviewed V2 team management RPC is exported.'); },
  changeMemberRole(): never { throw new Error('V2 member role changes are unavailable: no reviewed V2 team management RPC is exported.'); },
  transferOwnership(): never { throw new Error('V2 ownership transfer is unavailable: no reviewed V2 team management RPC is exported.'); },
  closeOpening(): never { throw new Error('V2 opening management is unavailable: no reviewed V2 opening management RPC is exported.'); },
};
