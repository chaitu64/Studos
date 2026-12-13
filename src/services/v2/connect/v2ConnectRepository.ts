import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { requireV2WriteAuthority } from '../core/v2WriteAuthority';
import { v2SwipeRepository } from '../discovery/v2SwipeRepository';
import { v2FeedRepository } from '../content/v2FeedRepository';
import { v2CollaborationRepository } from '../collaboration/v2CollaborationRepository';

export const CONNECT_TYPES = ['Hackathon', 'Startup', 'Research', 'College Project', 'Competition'] as const;
export const CONNECT_STAGES = ['Concept', 'Research', 'Prototype', 'MVP', 'Launched'] as const;
export type ConnectType = typeof CONNECT_TYPES[number];
export type ConnectStage = typeof CONNECT_STAGES[number];
export type ConnectVisibility = 'public' | 'private';
export type ConnectAvailabilityInput = {
  skills: string[]; domains: string[]; collaborationTypes: ConnectType[];
  introduction: string; available: boolean; visibility: ConnectVisibility;
};
export type ConnectAvailability = ConnectAvailabilityInput & {
  userId: string; updatedAt: string; name: string; avatar: string;
  college: string; branch: string; degree: string;
};
export type ConnectRecruitmentInput = {
  title: string; tagline: string; teamType: ConnectType; eventName: string;
  domain: string; stage: ConnectStage; roles: string[]; skills: string[];
  positions: number; description: string; visibility: ConnectVisibility;
};
export type ConnectRecruitment = Omit<ConnectRecruitmentInput, 'teamType' | 'stage'> & {
  teamType: ConnectType | null; stage: ConnectStage | null;
  id: string; authorId: string; authorName: string; authorAvatar: string;
  authorCollege: string; status: string; createdAt: string;
};
export type ConnectInvitation = { id: string; sender_id: string; recipient_id: string; status: 'pending' | 'accepted' | 'rejected'; created_at: string };

type AvailabilityRow = {
  user_id: string; skills: string[]; domains: string[]; collaboration_types: ConnectType[];
  introduction: string; is_available: boolean; visibility: ConnectVisibility; updated_at: string;
};
type RecruitmentDetail = { content_id: string; tagline: string; team_type: ConnectType; domain: string; stage: ConnectStage; roles_required: string[] };
type RpcResponse<T> = Promise<{ data: T | null; error: { message: string } | null }>;
type ConnectRpc = {
  (name: 'list_connect_availability', args?: Record<string, never>): RpcResponse<AvailabilityRow[]>;
  (name: 'set_connect_availability', args: { p_skills: string[]; p_domains: string[]; p_collaboration_types: ConnectType[]; p_introduction: string; p_is_available: boolean; p_visibility: ConnectVisibility }): RpcResponse<string>;
  (name: 'get_connect_recruitment_details', args: { p_ids: string[] }): RpcResponse<RecruitmentDetail[]>;
  (name: 'publish_connect_recruitment', args: RecruitmentRpcArgs & { p_request_key: string }): RpcResponse<string>;
  (name: 'edit_connect_recruitment', args: RecruitmentRpcArgs & { p_id: string }): RpcResponse<string>;
  (name: 'close_connect_recruitment', args: { p_id: string }): RpcResponse<string>;
  (name: 'send_connect_invitation', args: { p_recipient_id: string }): RpcResponse<string>;
  (name: 'review_connect_invitation', args: { p_id: string; p_accept: boolean }): RpcResponse<string>;
  (name: 'list_connect_invitations', args?: Record<string, never>): RpcResponse<ConnectInvitation[]>;
};
type RecruitmentRpcArgs = {
  p_title: string; p_tagline: string; p_team_type: ConnectType; p_event_name: string;
  p_domain: string; p_stage: ConnectStage; p_roles: string[]; p_skills: string[];
  p_positions: number; p_description: string; p_visibility: ConnectVisibility;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rpc = (): ConnectRpc => {
  const schema = v2ReadRepository.schema();
  return schema.rpc.bind(schema) as unknown as ConnectRpc;
};
function unwrap<T>(result: { data: T | null; error: { message: string } | null }, missing: string): T {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error(missing);
  return result.data;
}
function clean(values: string[], max: number) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].slice(0, max);
}
async function accountId() {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to use Connect.');
  return user.id;
}
function roleArgs(input: ConnectRecruitmentInput): RecruitmentRpcArgs {
  const args = {
    p_title: input.title.trim(), p_tagline: input.tagline.trim(), p_team_type: input.teamType,
    p_event_name: input.eventName.trim(), p_domain: input.domain.trim(), p_stage: input.stage,
    p_roles: clean(input.roles, 10), p_skills: clean(input.skills, 30),
    p_positions: input.positions, p_description: input.description.trim(), p_visibility: input.visibility,
  };
  if (args.p_title.length < 2 || args.p_title.length > 120 || args.p_tagline.length < 2 || args.p_tagline.length > 160
      || args.p_domain.length < 2 || args.p_domain.length > 120 || args.p_description.length < 10 || args.p_description.length > 2000
      || !CONNECT_TYPES.includes(args.p_team_type) || !CONNECT_STAGES.includes(args.p_stage)
      || !args.p_roles.length || args.p_roles.some((role) => role.length > 80)
      || args.p_skills.some((skill) => skill.length > 80)
      || !Number.isInteger(args.p_positions) || args.p_positions < 1 || args.p_positions > 50
      || !['public', 'private'].includes(args.p_visibility)) throw new Error('Complete the recruitment form with valid project, role, and position details.');
  return args;
}

export const v2ConnectRepository = {
  async availability(): Promise<ConnectAvailability[]> {
    const viewer = await accountId();
    const rows = unwrap(await rpc()('list_connect_availability'), 'Availability could not be loaded.');
    const ids = [...new Set(rows.map((row) => row.user_id))];
    if (!ids.length) return [];
    const { data, error } = await v2ReadRepository.schema().from('profiles')
      .select('auth_user_id,first_name,middle_name,last_name,avatar_url,college,branch,degree')
      .in('auth_user_id', ids);
    if (error) throw error;
    const profiles = new Map((data || []).map((profile) => [profile.auth_user_id, profile]));
    return rows.filter((row) => row.user_id === viewer || (row.is_available && row.visibility === 'public'))
      .flatMap((row) => {
        const profile = profiles.get(row.user_id);
        if (!profile) return [];
        return [{ userId: row.user_id, skills: row.skills, domains: row.domains,
          collaborationTypes: row.collaboration_types, introduction: row.introduction,
          available: row.is_available, visibility: row.visibility, updatedAt: row.updated_at,
          name: [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ') || 'STUDOS student',
          avatar: profile.avatar_url || '', college: profile.college || '', branch: profile.branch || '', degree: profile.degree || '' }];
      });
  },

  async saveAvailability(input: ConnectAvailabilityInput): Promise<ConnectAvailability> {
    requireV2WriteAuthority('availability');
    const viewer = await accountId();
    const skills = clean(input.skills, 30);
    const domains = clean(input.domains, 15);
    const types = [...new Set(input.collaborationTypes)];
    if (input.available && (!skills.length || !types.length || input.introduction.trim().length < 10))
      throw new Error('Add skills, a collaboration type, and an introduction of at least 10 characters.');
    const saved = unwrap(await rpc()('set_connect_availability', {
      p_skills: skills, p_domains: domains, p_collaboration_types: types,
      p_introduction: input.introduction.trim(), p_is_available: input.available, p_visibility: input.visibility,
    }), 'Availability was not confirmed.');
    if (saved !== viewer) throw new Error('Availability owner did not match the signed-in account.');
    const row = (await this.availability()).find((item) => item.userId === viewer);
    if (!row || row.available !== input.available || row.visibility !== input.visibility) throw new Error('Saved availability could not be reloaded.');
    return row;
  },

  async roles(): Promise<ConnectRecruitment[]> {
    await accountId();
    const base = (await v2SwipeRepository.teamOpenings()).filter((item) => item.contentKind === 'team_opening');
    if (!base.length) return [];
    const ids = base.map((item) => item.id.replace(/^v2:/, ''));
    const details = unwrap(await rpc()('get_connect_recruitment_details', { p_ids: ids }), 'Recruitment details could not be loaded.');
    const byId = new Map(details.map((row) => [row.content_id, row]));
    return base.map((row) => {
      const id = row.id.replace(/^v2:/, '');
      const detail = byId.get(id);
      return { id, authorId: row.authorId, authorName: row.author.name, authorAvatar: row.author.avatar,
        authorCollege: row.author.college, title: row.contentTitle || row.roleTitle,
        tagline: detail?.tagline || '', teamType: detail?.team_type || null,
        eventName: row.eventName || '', domain: detail?.domain || '', stage: detail?.stage || null,
        roles: detail?.roles_required || row.rolesNeeded || [row.roleTitle], skills: row.skillsNeeded,
        positions: row.openings || 1, description: row.description, visibility: row.visibility,
        status: row.status, createdAt: row.createdAt };
    });
  },

  async publish(input: ConnectRecruitmentInput, requestKey: string): Promise<ConnectRecruitment> {
    requireV2WriteAuthority('team_opening');
    if (!uuid.test(requestKey)) throw new Error('Invalid recruitment submission key.');
    const id = unwrap(await rpc()('publish_connect_recruitment', { ...roleArgs(input), p_request_key: requestKey }), 'Recruitment was not confirmed.');
    const item = await v2FeedRepository.detail(id);
    if (!item || item.content.content_type !== 'team_opening' || item.content.status !== 'published') throw new Error('Published recruitment could not be reloaded. Keep this form to retry.');
    const row = (await this.roles()).find((role) => role.id === id);
    if (!row || row.title !== input.title.trim() || row.visibility !== input.visibility) throw new Error('Published recruitment details could not be confirmed. Keep this form to retry.');
    return row;
  },

  async close(id: string): Promise<void> {
    requireV2WriteAuthority('team_opening');
    if (!uuid.test(id)) throw new Error('Invalid V2 recruitment ID.');
    const saved = unwrap(await rpc()('close_connect_recruitment', { p_id: id }), 'Recruitment closure was not confirmed.');
    if (saved !== id) throw new Error('Recruitment closure returned another ID.');
    const item = await v2FeedRepository.detail(id);
    if (item?.teamOpening?.opening_status !== 'closed') throw new Error('Closed recruitment could not be reloaded.');
  },

  async apply(id: string, role: string, introduction: string) {
    if (!uuid.test(id)) throw new Error('Invalid V2 recruitment ID.');
    return v2CollaborationRepository.submit({ source: 'v2', id, contentType: 'team_opening' }, role, introduction);
  },
  async applicationStatus(id: string) {
    if (!uuid.test(id)) throw new Error('Invalid V2 recruitment ID.');
    return v2CollaborationRepository.status({ source: 'v2', id, contentType: 'team_opening' });
  },
  async incoming(id: string) { return v2CollaborationRepository.incoming(id); },
  async review(requestId: string, accept: boolean) { return v2CollaborationRepository.review(requestId, accept); },
  async invitations() {
    await accountId();
    return unwrap(await rpc()('list_connect_invitations'), 'Invitations could not be loaded.');
  },
  async invite(recipientId: string) {
    requireV2WriteAuthority('availability');
    if (!uuid.test(recipientId) || recipientId === await accountId()) throw new Error('Choose another available student.');
    const id = unwrap(await rpc()('send_connect_invitation', { p_recipient_id: recipientId }), 'Invitation was not confirmed.');
    const rows = await this.invitations();
    if (!rows.some((row) => row.id === id && row.recipient_id === recipientId && row.status === 'pending')) throw new Error('Invitation could not be reloaded.');
    return id;
  },
  async reviewInvitation(id: string, accept: boolean) {
    requireV2WriteAuthority('availability');
    if (!uuid.test(id)) throw new Error('Invalid invitation ID.');
    const saved = unwrap(await rpc()('review_connect_invitation', { p_id: id, p_accept: accept }), 'Invitation decision was not confirmed.');
    if (saved !== id) throw new Error('Invitation decision returned another ID.');
    const row = (await this.invitations()).find((item) => item.id === id);
    if (row?.status !== (accept ? 'accepted' : 'rejected')) throw new Error('Invitation decision could not be reloaded.');
  },
};
