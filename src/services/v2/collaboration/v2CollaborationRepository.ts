import type { Tables } from '../../../types/v2Database.generated';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { V2_COLLABORATION_DATABASE_WRITES_APPROVED } from './v2CollaborationFlags';

type RequestRow = Tables<{ schema: 'studos_v2' }, 'collaboration_requests'>;
type ContentRow = Tables<{ schema: 'studos_v2' }, 'contents'>;
export type CollaborationTargetType = 'idea' | 'project' | 'problem' | 'team_opening';
export type CollaborationTarget = { source: 'v2'; id: string; contentType: CollaborationTargetType };
export type CollaborationRequest = Pick<RequestRow, 'id' | 'content_id' | 'content_type' | 'applicant_id' | 'requested_role' | 'message' | 'status' | 'created_at' | 'responded_at' | 'reviewed_by' | 'availability_confirmed' | 'terms_acknowledged' | 'applicant_evidence_url'>;
export type CollaborationAvailability = {
  content: Pick<ContentRow, 'id' | 'author_id' | 'content_type' | 'title' | 'description' | 'visibility' | 'institution_id' | 'status' | 'published_at' | 'deleted_at'>;
  open: boolean;
  reason: 'open' | 'not_open' | 'deadline_passed' | 'content_unavailable' | 'not_authorized';
  teamTitle: string | null;
  roleTitle: string | null;
  roles: string[];
  requiredSkills: string[];
  deadline: string | null;
  positions: number | null;
};
export type PublicApplicantProfile = {
  authUserId: string;
  displayName: string;
  avatarUrl: string | null;
  college: string | null;
  degree: string | null;
  branch: string | null;
  studyYear: string | null;
  publicProfileSkills: string[];
};
type CollaborationPage = { rows: CollaborationRequest[]; next: { createdAt: string; id: string } | null; hasMore: boolean };
export type ConfirmedCollaborator = { userId: string; role: string | null; joinedAt: string | null; relationship: 'content_collaborator' | 'team_member' };
type CollaborationInvalidation = { accountId: string; source: 'v2'; targetId?: string; requestId?: string };
export type ProfileCollaborationCursor = { joinedAt: string; contentId: string };
type ProfileCollaboration = { contentId: string; contentType: 'idea' | 'project'; title: string; description: string; role: string | null; joinedAt: string; source: 'v2'; route: string };
type ProfileCollaborationPage = { rows: ProfileCollaboration[]; nextCursor: ProfileCollaborationCursor | null; hasMore: boolean };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pageSize = 30;
const statusReads = new Map<string, Promise<CollaborationRequest | null>>();
const invalidationListeners = new Set<(event: CollaborationInvalidation) => void>();

export function subscribeV2CollaborationInvalidations(listener: (event: CollaborationInvalidation) => void) {
  invalidationListeners.add(listener);
  return () => { invalidationListeners.delete(listener); };
}

function invalidate(event: CollaborationInvalidation) {
  for (const listener of [...invalidationListeners]) listener(event);
}

function canonicalId(id: string) {
  if (!uuid.test(id)) throw new Error('A canonical V2 UUID is required for collaboration operations.');
  return id;
}

async function currentUserId(): Promise<string> {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to view V2 collaboration.');
  return user.id;
}

function writesBlocked(): never {
  throw new Error('V2 collaboration writes require the development collaboration flag.');
}

/** Central read/write boundary. RLS remains authoritative for V2 writes. */
export const v2CollaborationRepository = {
  async currentUserId() { return currentUserId(); },

  async availability(target: CollaborationTarget): Promise<CollaborationAvailability | null> {
    const id = canonicalId(target.id);
    const v2 = v2ReadRepository.schema();
    const { data: content, error } = await v2.from('contents').select('id,author_id,content_type,title,description,visibility,institution_id,status,published_at,deleted_at').eq('id', id).eq('content_type', target.contentType).maybeSingle();
    if (error) throw error;
    if (!content) return null; // RLS-hidden and nonexistent records remain indistinguishable.
    let open = false;
    let reason: CollaborationAvailability['reason'] = 'not_open';
    let roles: string[] = [];
    let roleTitle: string | null = null;
    let teamTitle: string | null = null;
    let deadline: string | null = null;
    let positions: number | null = null;
    if (content.status !== 'published' || content.deleted_at) reason = 'content_unavailable';
    else if (target.contentType === 'idea') {
      const [detail, skills] = await Promise.all([
        v2.from('idea_details').select('collaboration_open,roles_needed').eq('content_id', id).maybeSingle(),
        v2.from('content_skills').select('skill_id').eq('content_id', id).eq('relationship_type', 'required'),
      ]);
      if (detail.error) throw detail.error;
      if (skills.error) throw skills.error;
      roles = detail.data?.roles_needed || [];
      open = detail.data?.collaboration_open === true;
      reason = open ? 'open' : 'not_open';
      const names = await skillNames(skills.data?.map((row) => row.skill_id) || []);
      return { content, open, reason, teamTitle, roleTitle, roles, requiredSkills: names, deadline, positions };
    } else if (target.contentType === 'project') {
      const [detail, skills] = await Promise.all([
        v2.from('project_details').select('collaboration_open,roles_needed').eq('content_id', id).maybeSingle(),
        v2.from('content_skills').select('skill_id').eq('content_id', id).eq('relationship_type', 'required'),
      ]);
      if (detail.error) throw detail.error;
      if (skills.error) throw skills.error;
      roles = detail.data?.roles_needed || [];
      open = detail.data?.collaboration_open === true;
      reason = open ? 'open' : 'not_open';
      const names = await skillNames(skills.data?.map((row) => row.skill_id) || []);
      return { content, open, reason, teamTitle, roleTitle, roles, requiredSkills: names, deadline, positions };
    } else if (target.contentType === 'problem') {
      const detail = await v2.from('problem_details').select('resolution_status,bounty_status,selected_solver_id,required_skills,deadline_at').eq('content_id', id).maybeSingle();
      if (detail.error) throw detail.error;
      if (!detail.data) return { content, open: false, reason: 'content_unavailable', teamTitle, roleTitle, roles, requiredSkills: [], deadline, positions };
      roles = [];
      deadline = detail.data.deadline_at;
      const eligible = detail.data.resolution_status === 'open'
        && ['open', 'reviewing'].includes(detail.data.bounty_status)
        && !detail.data.selected_solver_id;
      if (eligible && deadline && Date.parse(deadline) <= Date.now()) reason = 'deadline_passed';
      else { open = eligible; reason = eligible ? 'open' : 'not_open'; }
      return { content, open, reason, teamTitle, roleTitle, roles, requiredSkills: detail.data.required_skills || [], deadline, positions };
    } else if (target.contentType === 'team_opening') {
      const detail = await v2.from('team_opening_details').select('team_id,role_title,positions_available,application_deadline,opening_status').eq('content_id', id).maybeSingle();
      if (detail.error) throw detail.error;
      if (detail.data?.team_id) {
        const team = await (v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>).from('teams').select('title').eq('id', detail.data.team_id).maybeSingle();
        if (team.error) throw team.error;
        teamTitle = team.data?.title || null;
      }
      roleTitle = detail.data?.role_title || null;
      roles = roleTitle ? [roleTitle] : [];
      deadline = detail.data?.application_deadline || null;
      positions = detail.data?.positions_available ?? null;
      if (detail.data?.opening_status !== 'open') reason = 'not_open';
      else if (deadline && Date.parse(deadline) <= Date.now()) reason = 'deadline_passed';
      else { open = true; reason = 'open'; }
      const skills = await v2.from('content_skills').select('skill_id').eq('content_id', id).eq('relationship_type', 'required');
      if (skills.error) throw skills.error;
      return { content, open, reason, teamTitle, roleTitle, roles, requiredSkills: await skillNames(skills.data?.map((row) => row.skill_id) || []), deadline, positions };
    }
    throw new Error('Unsupported V2 collaboration content type.');
  },

  async status(target: CollaborationTarget): Promise<CollaborationRequest | null> {
    const userId = await currentUserId();
    const targetId = canonicalId(target.id);
    const key = `${userId}:v2:${targetId}:status`;
    const existing = statusReads.get(key);
    if (existing) return existing;
    const pending = (async () => {
      const { data, error } = await v2ReadRepository.schema().from('collaboration_requests')
        .select('id,content_id,content_type,applicant_id,requested_role,message,status,created_at,responded_at,reviewed_by,availability_confirmed,terms_acknowledged,applicant_evidence_url')
        .eq('content_id', targetId).eq('applicant_id', userId)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    })();
    statusReads.set(key, pending);
    try { return await pending; } finally { statusReads.delete(key); }
  },

  async incoming(contentId: string, cursor?: { createdAt: string; id: string } | null): Promise<CollaborationPage> {
    canonicalId(contentId);
    const userId = await currentUserId();
    const v2 = v2ReadRepository.schema();
    const content = await v2.from('contents').select('id,author_id').eq('id', contentId).maybeSingle();
    if (content.error) throw content.error;
    if (!content.data || content.data.author_id !== userId) return { rows: [], next: null, hasMore: false };
    let query = v2.from('collaboration_requests').select('id,content_id,content_type,applicant_id,requested_role,message,status,created_at,responded_at,reviewed_by,availability_confirmed,terms_acknowledged,applicant_evidence_url').eq('content_id', contentId)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1);
    if (cursor) {
      if (!uuid.test(cursor.id) || !Number.isFinite(Date.parse(cursor.createdAt))) throw new Error('Invalid collaboration cursor.');
      query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return pageResult(data || []);
  },

  async outgoing(cursor?: { createdAt: string; id: string } | null): Promise<CollaborationPage> {
    const userId = await currentUserId();
    let query = v2ReadRepository.schema().from('collaboration_requests').select('id,content_id,content_type,applicant_id,requested_role,message,status,created_at,responded_at,reviewed_by,availability_confirmed,terms_acknowledged,applicant_evidence_url').eq('applicant_id', userId)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1);
    if (cursor) {
      if (!uuid.test(cursor.id) || !Number.isFinite(Date.parse(cursor.createdAt))) throw new Error('Invalid collaboration cursor.');
      query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return pageResult(data || []);
  },

  async applicantProfiles(userIds: string[]): Promise<PublicApplicantProfile[]> {
    const ids = [...new Set(userIds.filter((id) => uuid.test(id)))].slice(0, 100);
    if (!ids.length) return [];
    const { data, error } = await v2ReadRepository.schema().from('profiles').select('auth_user_id,username,first_name,middle_name,last_name,avatar_url,college,degree,branch,study_year,skills').in('auth_user_id', ids);
    if (error) throw error;
    return (data || []).map((profile) => ({
      authUserId: profile.auth_user_id,
      displayName: [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ').trim() || 'Student',
      avatarUrl: profile.avatar_url,
      college: profile.college,
      degree: profile.degree,
      branch: profile.branch,
      studyYear: profile.study_year == null ? null : String(profile.study_year),
      publicProfileSkills: profile.skills || [],
    }));
  },

  async acceptedCollaborators(contentId: string): Promise<CollaborationRequest[]> {
    canonicalId(contentId);
    const { data, error } = await v2ReadRepository.schema().from('collaboration_requests')
      .select('id,content_id,content_type,applicant_id,requested_role,message,status,created_at,responded_at,reviewed_by,availability_confirmed,terms_acknowledged,applicant_evidence_url')
      .eq('content_id', contentId).eq('status', 'accepted').order('responded_at', { ascending: false }).limit(100);
    if (error) throw error;
    return data || [];
  },

  /** RLS-authorized accepted content participation. Private parent content is never emitted on a portfolio. */
  async profileCollaborations(userId: string, contentType: 'idea' | 'project', cursor?: ProfileCollaborationCursor | null, limit = 20): Promise<ProfileCollaborationPage> {
    canonicalId(userId);
    const viewerId = await currentUserId();
    // The exported collaborator policy is owner-or-self, not public-profile access.
    // Portfolio relationship reads therefore stay account scoped until a public contract exists.
    if (viewerId !== userId) return { rows: [], nextCursor: null, hasMore: false };
    const pageSize = Math.max(1, Math.min(50, Math.floor(limit)));
    const v2 = v2ReadRepository.schema();
    let query = v2.from('content_collaborators').select('content_id,user_id,role,joined_at').eq('user_id', userId)
      .order('joined_at', { ascending: false }).order('content_id', { ascending: false }).limit(pageSize + 1);
    if (cursor) {
      if (!Number.isFinite(Date.parse(cursor.joinedAt))) throw new Error('Invalid collaboration portfolio cursor.');
      canonicalId(cursor.contentId);
      query = query.or(`joined_at.lt.${cursor.joinedAt},and(joined_at.eq.${cursor.joinedAt},content_id.lt.${cursor.contentId})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    const rawRows = data || [];
    const hasMore = rawRows.length > pageSize;
    const rows = rawRows.slice(0, pageSize);
    const ids = [...new Set(rows.map((row) => row.content_id))];
    const contentResult = ids.length ? await v2.from('contents').select('id,author_id,content_type,title,description,visibility,status,deleted_at').in('id', ids).eq('content_type', contentType).eq('status', 'published').is('deleted_at', null).neq('visibility', 'private') : { data: [], error: null };
    if (contentResult.error) throw contentResult.error;
    const contentById = new Map((contentResult.data || []).map((content) => [content.id, content]));
    const pageLast = rows[rows.length - 1];
    return {
      rows: rows.flatMap((row) => {
        const content = contentById.get(row.content_id);
        if (!content || content.author_id === userId) return [];
        return [{ contentId: content.id, contentType, title: content.title, description: content.description || '', role: row.role,
          joinedAt: row.joined_at, source: 'v2' as const, route: `/v2-content/${content.id}` }];
      }),
      nextCursor: hasMore && pageLast ? { joinedAt: pageLast.joined_at, contentId: pageLast.content_id } : null,
      hasMore,
    };
  },

  async confirmedCollaborators(target: CollaborationTarget): Promise<ConfirmedCollaborator[]> {
    const contentId = canonicalId(target.id);
    const v2 = v2ReadRepository.schema();
    if (target.contentType === 'team_opening') {
      const opening = await v2.from('team_opening_details').select('team_id').eq('content_id', contentId).maybeSingle();
      if (opening.error) throw opening.error;
      if (!opening.data) return [];
      if (!opening.data.team_id) {
        const { data, error } = await v2.from('content_collaborators').select('user_id,role,joined_at')
          .eq('content_id', contentId).order('joined_at', { ascending: false }).limit(100);
        if (error) throw error;
        return (data || []).map((row) => ({ userId: row.user_id, role: row.role, joinedAt: row.joined_at, relationship: 'content_collaborator' as const }));
      }
      const userId = await currentUserId();
      const membership = await v2.from('team_members').select('user_id,role,joined_at').eq('team_id', opening.data.team_id).eq('user_id', userId).maybeSingle();
      if (membership.error) throw membership.error;
      return membership.data ? [{ userId: membership.data.user_id, role: membership.data.role, joinedAt: membership.data.joined_at, relationship: 'team_member' }] : [];
    }
    const { data, error } = await v2.from('content_collaborators').select('user_id,role,joined_at').eq('content_id', contentId).order('joined_at', { ascending: false }).limit(100);
    if (error) throw error;
    return (data || []).map((row) => ({ userId: row.user_id, role: row.role, joinedAt: row.joined_at, relationship: 'content_collaborator' }));
  },

  async openCollaborationGroup(target: CollaborationTarget): Promise<string | null> {
    const id = canonicalId(target.id);
    const rpc = v2ReadRepository.schema().rpc.bind(v2ReadRepository.schema()) as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: string | null; error: { message: string } | null }>;
    const result = await rpc('open_collaboration_group', { p_content_id: id, p_content_type: target.contentType });
    if (result.error) throw new Error(result.error.message);
    return result.data || null;
  },

  async submit(_target: CollaborationTarget, _role: string | null, _message: string | null): Promise<string> {
    canonicalId(_target.id);
    if (!V2_COLLABORATION_DATABASE_WRITES_APPROVED) return writesBlocked();
    const { data, error } = await v2ReadRepository.schema().rpc('submit_collaboration_request', { p_id: _target.id, p_role: _role || undefined, p_message: _message || undefined });
    if (error) throw error;
    const accountId = await currentUserId();
    invalidate({ accountId, source: 'v2', targetId: _target.id, requestId: data });
    return data;
  },
  async submitTeamApplication(target: CollaborationTarget, role: string, message: string, confirmation: { availabilityConfirmed: boolean; termsAcknowledged: boolean; evidenceUrl?: string | null }): Promise<string> {
    canonicalId(target.id);
    if (target.contentType !== 'team_opening') throw new Error('A team opening is required.');
    if (!confirmation.availabilityConfirmed || !confirmation.termsAcknowledged) throw new Error('Confirm your availability and the team terms before applying.');
    if (!V2_COLLABORATION_DATABASE_WRITES_APPROVED) return writesBlocked();
    const rpc = v2ReadRepository.schema().rpc.bind(v2ReadRepository.schema()) as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: string | null; error: { message: string } | null }>;
    const { data, error } = await rpc('submit_collaboration_request', {
      p_id: target.id, p_role: role, p_message: message,
      p_availability_confirmed: confirmation.availabilityConfirmed,
      p_terms_acknowledged: confirmation.termsAcknowledged,
      p_applicant_evidence_url: confirmation.evidenceUrl?.trim() || null,
    });
    if (error) throw new Error(error.message);
    if (!data) throw new Error('Application was not confirmed by the server.');
    invalidate({ accountId: await currentUserId(), source: 'v2', targetId: target.id, requestId: data });
    return data;
  },
  async review(_requestId: string, _accept: boolean): Promise<void> {
    canonicalId(_requestId);
    if (!V2_COLLABORATION_DATABASE_WRITES_APPROVED) return writesBlocked();
    const before = await v2ReadRepository.schema().from('collaboration_requests').select('id,content_id').eq('id', _requestId).maybeSingle();
    if (before.error) throw before.error;
    if (!before.data) throw new Error('Collaboration request is unavailable to this account.');
    const { error } = await v2ReadRepository.schema().rpc('review_collaboration_request', { p_request_id: _requestId, p_accept: _accept });
    if (error) throw error;
    invalidate({ accountId: await currentUserId(), source: 'v2', targetId: before.data.content_id, requestId: _requestId });
  },
  async withdraw(_requestId: string): Promise<void> {
    canonicalId(_requestId);
    if (!V2_COLLABORATION_DATABASE_WRITES_APPROVED) return writesBlocked();
    const before = await v2ReadRepository.schema().from('collaboration_requests').select('id,content_id').eq('id', _requestId).maybeSingle();
    if (before.error) throw before.error;
    if (!before.data) throw new Error('Collaboration request is unavailable to this account.');
    const { error } = await v2ReadRepository.schema().rpc('withdraw_collaboration_request', { p_request_id: _requestId });
    if (error) throw error;
    invalidate({ accountId: await currentUserId(), source: 'v2', targetId: before.data.content_id, requestId: _requestId });
  },
};

async function skillNames(ids: string[]): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (!unique.length) return [];
  const { data, error } = await v2ReadRepository.schema().from('skills').select('id,name').in('id', unique);
  if (error) throw error;
  return (data || []).map((skill) => skill.name);
}

function pageResult(data: CollaborationRequest[]): CollaborationPage {
  const hasMore = data.length > pageSize;
  const rows = data.slice(0, pageSize);
  const last = rows[rows.length - 1];
  return { rows, hasMore, next: hasMore && last ? { createdAt: last.created_at, id: last.id } : null };
}
