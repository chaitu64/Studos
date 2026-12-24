import { requireSupabase } from '@/services/shared/supabase';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { v2ProfileDirectoryRepository } from '@/services/v2/profile/v2ProfileDirectoryRepository';
import { chatService } from '@/services/shared/messaging/chatService';
import type { StudyResource } from '@/types/index';

export type StudyHub = { id: string; owner_id: string; name: string; description: string; created_at: string; updated_at: string };
export type StudyHubMember = { hub_id: string; user_id: string; role: 'owner' | 'member'; joined_at: string; name?: string; avatar?: string; branch?: string };
export type StudyHubTask = { id: string; hub_id: string; title: string; description: string; due_at: string | null; created_by: string; status: string; created_at: string; progress?: string };
export type StudyHubMessage = { id: string; hub_id: string; user_id: string; body: string; created_at: string; name?: string };
export type StudyHubJoinRequest = { id: string; hub_id: string; invited_user_id: string; invited_by: string; message: string; status: string; created_at: string };

type HubSnapshot = { hub: StudyHub; members: StudyHubMember[]; resources: StudyResource[]; tasks: StudyHubTask[]; messages: StudyHubMessage[]; requests: StudyHubJoinRequest[] };

async function current() {
  const db = requireSupabase();
  const { data: { user }, error } = await db.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to use Study Hub.');
  return { user, v2: v2ReadRepository.schema() as any };
}

async function profileNames(ids: string[]) {
  if (!ids.length) return new Map<string, { name: string; avatar: string; branch: string }>();
  const rows = await v2ProfileDirectoryRepository.byAuthOrProfileIds(ids);
  return new Map([...rows].map(([id, profile]) => [id, {
    name: [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ') || 'STUDOS student',
    avatar: profile.avatar_url || '', branch: profile.branch || '',
  }]));
}

export const studyHubService = {
  async snapshot(requestedHubId?: string): Promise<HubSnapshot> {
    const { user, v2 } = await current();
    let hubId = requestedHubId;
    if (!hubId) {
      const hubResult = await v2.rpc('get_or_create_study_hub', { p_name: 'My Study Hub' });
      if (hubResult.error) throw hubResult.error;
      hubId = hubResult.data as string;
    }
    const [hub, members, shared, tasks, messages, requests] = await Promise.all([
      v2.from('study_hubs').select('*').eq('id', hubId).single(),
      v2.from('study_hub_members').select('*').eq('hub_id', hubId).order('joined_at', { ascending: true }),
      v2.from('study_hub_resources').select('resource_id,shared_by,created_at').eq('hub_id', hubId).order('created_at', { ascending: false }),
      v2.from('study_hub_tasks').select('*').eq('hub_id', hubId).neq('status', 'archived').order('created_at', { ascending: false }),
      v2.from('study_hub_messages').select('*').eq('hub_id', hubId).order('created_at', { ascending: false }).limit(100),
      v2.from('study_hub_join_requests').select('*').eq('invited_user_id', user.id).eq('status', 'pending').order('created_at', { ascending: false }),
    ]);
    for (const result of [hub, members, shared, tasks, messages, requests]) if (result.error) throw result.error;
    const memberRows = (members.data || []) as StudyHubMember[];
    const taskRows = (tasks.data || []) as StudyHubTask[];
    const taskIds = taskRows.map((task) => task.id);
    const progress = taskIds.length ? await v2.from('study_hub_task_progress').select('task_id,user_id,status').in('task_id', taskIds).eq('user_id', user.id) : { data: [], error: null };
    if (progress.error) throw progress.error;
    const progressMap = new Map((progress.data || []).map((row: { task_id: string; status: string }) => [row.task_id, row.status]));
    const ids: string[] = [...new Set<string>([...memberRows.map((row) => row.user_id), ...(messages.data || []).map((row: StudyHubMessage) => row.user_id)])];
    const names = await profileNames(ids);
    const resourceIds: string[] = (shared.data || []).map((row: { resource_id: string }) => row.resource_id);
    let resources: StudyResource[] = [];
    if (resourceIds.length) {
      const { v2AcademicResourceRepository } = await import('@/services/v2/academic/v2AcademicResourceRepository');
      const { toV2AcademicResource } = await import('@/services/v2/academic/v2AcademicResourceAdapter');
      resources = (await v2AcademicResourceRepository.page({ ids: [...new Set<string>(resourceIds)], limit: 50 })).rows.map(toV2AcademicResource);
    }
    return {
      hub: hub.data as StudyHub,
      members: memberRows.map((row) => ({ ...row, ...names.get(row.user_id) })),
      resources,
      tasks: taskRows.map((row) => ({ ...row, progress: String(progressMap.get(row.id) || 'todo') })),
      messages: (messages.data || []).reverse().map((row: StudyHubMessage) => ({ ...row, name: names.get(row.user_id)?.name || 'STUDOS student' })),
      requests: (requests.data || []) as StudyHubJoinRequest[],
    };
  },

  async myHubs() {
    const { user, v2 } = await current();
    const own = await v2.rpc('get_or_create_study_hub', { p_name: 'My Study Hub' });
    if (own.error) throw own.error;
    const memberships = await v2.from('study_hub_members').select('hub_id,role').eq('user_id', user.id).order('joined_at', { ascending: false });
    if (memberships.error) throw memberships.error;
    const ids = (memberships.data || []).map((row: { hub_id: string }) => row.hub_id);
    if (!ids.length) return [];
    const hubs = await v2.from('study_hubs').select('id,name,description,owner_id').in('id', ids);
    if (hubs.error) throw hubs.error;
    return (hubs.data || []).map((hub: StudyHub) => ({ ...hub, role: (memberships.data || []).find((row: { hub_id: string }) => row.hub_id === hub.id)?.role || 'member' }));
  },

  async followingPeople() {
    const { user, v2 } = await current();
    const { data, error } = await v2.from('follows').select('following_id').eq('follower_id', user.id).limit(100);
    if (error) throw error;
    const ids = (data || []).map((row: { following_id: string }) => row.following_id);
    const names = await profileNames(ids);
    return ids.map((id: string) => ({ id, ...(names.get(id) || { name: 'STUDOS student', avatar: '', branch: '' }) }));
  },

  async people(query = '') {
    const result = await chatService.messageRecipients(query, 0);
    return result.items;
  },

  async addMember(hubId: string, userId: string) {
    const { v2 } = await current();
    const { error } = await v2.rpc('add_study_hub_member', { p_hub_id: hubId, p_user_id: userId });
    if (error) throw error;
  },

  async inviteMember(hubId: string, userId: string, message = '') {
    const { v2 } = await current();
    const { error } = await v2.rpc('create_study_hub_join_request', { p_hub_id: hubId, p_user_id: userId, p_message: message });
    if (error) throw error;
  },

  async respondToInvite(requestId: string, accept: boolean) {
    const { v2 } = await current();
    const { data, error } = await v2.rpc('respond_study_hub_join_request', { p_request_id: requestId, p_accept: accept });
    if (error) throw error;
    return data as string | null;
  },

  async shareResource(hubId: string, resourceId: string) {
    const { user, v2 } = await current();
    const { error } = await v2.from('study_hub_resources').insert({ hub_id: hubId, resource_id: resourceId, shared_by: user.id });
    if (error) throw error;
  },

  async createTask(hubId: string, title: string, description: string, dueAt: string | null) {
    const { user, v2 } = await current();
    const { error } = await v2.from('study_hub_tasks').insert({ hub_id: hubId, title: title.trim(), description: description.trim(), due_at: dueAt || null, created_by: user.id });
    if (error) throw error;
  },

  async setProgress(taskId: string, status: 'todo' | 'in_progress' | 'done') {
    const { user, v2 } = await current();
    const { error } = await v2.from('study_hub_task_progress').upsert({ task_id: taskId, user_id: user.id, status, completed_at: status === 'done' ? new Date().toISOString() : null, updated_at: new Date().toISOString() });
    if (error) throw error;
  },

  async sendMessage(hubId: string, body: string) {
    const { user, v2 } = await current();
    const { error } = await v2.from('study_hub_messages').insert({ hub_id: hubId, user_id: user.id, body: body.trim() });
    if (error) throw error;
  },
};
