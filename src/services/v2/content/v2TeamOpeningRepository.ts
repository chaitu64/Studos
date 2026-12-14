import { requireSupabase } from '../../shared/supabase';
import { requireV2WriteAuthority } from '../core/v2WriteAuthority';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2FeedRepository } from './v2FeedRepository';
import { v2TeamRepository } from '../teams/v2TeamRepository';

// Team Match RPC contracts introduced by the reviewed lifecycle migration.
type RpcResult = { data: string | null; error: { code?: string; message: string } | null };
type OpeningRpc = {
  (name: 'bind_team_opening', args: { p_id: string; p_team_id: string }): Promise<RpcResult>;
  (name: 'create_team_match_opening', args: { p_team_id: string; p_title: string; p_description: string; p_event_name: string; p_role_title: string; p_positions_available: number; p_visibility: 'public' | 'private'; p_skills: string[]; p_details: Record<string, unknown> }): Promise<RpcResult>;
  (name: 'update_team_opening', args: { p_id: string; p_title: string; p_description: string; p_event_name: string; p_role_title: string; p_positions_available: number; p_visibility: 'public' | 'private'; p_skills: string[]; p_details: Record<string, unknown> }): Promise<RpcResult>;
  (name: 'close_team_opening', args: { p_id: string }): Promise<RpcResult>;
  (name: 'reopen_team_opening', args: { p_id: string }): Promise<RpcResult>;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function checkedId(id: string) { if (!uuid.test(id)) throw new Error('Invalid V2 teammate role ID.'); return id; }
function rpc(): OpeningRpc {
  const schema = v2ReadRepository.schema();
  return schema.rpc.bind(schema) as unknown as OpeningRpc;
}
async function approvedUser() {
  requireV2WriteAuthority('team_opening');
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to manage a teammate role.');
  return user;
}

type TeamOpeningPatch = {
  eventName: string;
  roleTitle: string;
  description: string;
  skillsNeeded: string[];
  openings: number;
  visibility: 'public' | 'private';
  details?: Record<string, unknown>;
};

type TeamOpeningCreate = TeamOpeningPatch & { teamId: string };

export const v2TeamOpeningRepository = {
  async ownedTeams() { return v2TeamRepository.ownedTeams(); },

  async create(input: TeamOpeningCreate) {
    const user = await approvedUser();
    checkedId(input.teamId);
    const title = input.roleTitle.trim();
    const description = input.description.trim();
    const eventName = input.eventName.trim();
    const skills = [...new Set(input.skillsNeeded.map((skill) => skill.trim()).filter(Boolean))];
    if (title.length < 2 || title.length > 120) throw new Error('Enter a teammate role between 2 and 120 characters.');
    if (description.length < 10 || description.length > 2000) throw new Error('Describe the role in 10 to 2,000 characters.');
    if (eventName.length < 2 || eventName.length > 120) throw new Error('Enter a project or event name between 2 and 120 characters.');
    if (!Number.isInteger(input.openings) || input.openings < 1 || input.openings > 50) throw new Error('Openings must be a whole number between 1 and 50.');
    if (skills.length > 30 || skills.some((skill) => skill.length > 80)) throw new Error('Use up to 30 role-specific skills of 80 characters each.');
    if (input.visibility !== 'public' && input.visibility !== 'private') throw new Error('Choose public or private visibility.');
    const team = (await v2TeamRepository.ownedTeams()).find((row) => row.id === input.teamId && row.owner_id === user.id);
    if (!team) throw new Error('Select a team you own before publishing a teammate role.');
    if (input.visibility === 'public' && team.visibility !== 'public') throw new Error('A public teammate role requires a public team.');
    const details = input.details || {};
    const { data, error } = await rpc()('create_team_match_opening', {
      p_team_id: input.teamId, p_title: title, p_description: description, p_event_name: eventName,
      p_role_title: title, p_positions_available: input.openings, p_visibility: input.visibility,
      p_skills: skills, p_details: details,
    });
    if (error) throw new Error(error.message);
    if (!data || !uuid.test(data)) throw new Error('The server did not confirm the new teammate role.');
    const item = await v2FeedRepository.detail(data);
    if (!item || item.content.content_type !== 'team_opening' || item.teamOpening?.team_id !== input.teamId || item.teamOpening.role_title !== title || item.teamOpening.event_name !== eventName || item.teamOpening.positions_available !== input.openings || item.content.author_id !== user.id) {
      throw new Error('The published teammate role could not be verified after saving.');
    }
    return item;
  },

  async bindDraft(contentId: string, teamId: string, visibility: 'public' | 'private') {
    await approvedUser();
    checkedId(contentId); checkedId(teamId);
    const team = (await v2TeamRepository.ownedTeams()).find((row) => row.id === teamId);
    if (!team) throw new Error('Select a team you own before publishing a teammate role.');
    if (visibility === 'public' && team.visibility !== 'public') throw new Error('A public teammate role requires a public team.');
    const { data, error } = await rpc()('bind_team_opening', { p_id: contentId, p_team_id: teamId });
    if (error) throw new Error(error.message);
    if (data !== contentId) throw new Error('The teammate role was not linked to its team.');
  },

  async update(contentId: string, patch: TeamOpeningPatch) {
    await approvedUser(); checkedId(contentId);
    const { data, error } = await rpc()('update_team_opening', {
      p_id: contentId, p_title: patch.roleTitle.trim(), p_description: patch.description.trim(),
      p_event_name: patch.eventName.trim(), p_role_title: patch.roleTitle.trim(),
      p_positions_available: patch.openings, p_visibility: patch.visibility,
      p_skills: patch.skillsNeeded.map((skill) => skill.trim()).filter(Boolean),
      p_details: patch.details || {},
    });
    if (error) throw new Error(error.message);
    if (data !== contentId) throw new Error('The teammate role update was not confirmed.');
    const item = await v2FeedRepository.detail(contentId);
    if (!item || item.content.content_type !== 'team_opening' || !item.teamOpening || item.teamOpening.role_title !== patch.roleTitle.trim()) throw new Error('Updated teammate role could not be reloaded.');
    return item;
  },

  async close(contentId: string) {
    await approvedUser(); checkedId(contentId);
    const { data, error } = await rpc()('close_team_opening', { p_id: contentId });
    if (error) throw new Error(error.message);
    if (data !== contentId) throw new Error('The teammate role closure was not confirmed.');
    const item = await v2FeedRepository.detail(contentId);
    if (!item?.teamOpening || item.teamOpening.opening_status !== 'closed') throw new Error('Closed teammate role could not be reloaded.');
    return item;
  },

  async reopen(contentId: string) {
    await approvedUser(); checkedId(contentId);
    const { data, error } = await rpc()('reopen_team_opening', { p_id: contentId });
    if (error) throw new Error(error.message);
    if (data !== contentId) throw new Error('The teammate role reopening was not confirmed.');
    const item = await v2FeedRepository.detail(contentId);
    if (!item?.teamOpening || item.teamOpening.opening_status !== 'open') throw new Error('Reopened teammate role could not be reloaded.');
    return item;
  },
};
