import { requireSupabase } from './supabase';
import { resolveStudentIdentity } from './studentIdentity';
import type { StudentIdentity } from '../types';
import { formatInstitutionName } from '../utils/institutionDisplay';
import { formatStudentName } from '../utils/studentName';
import { problemInteractionService, type ProblemEngagement } from './problemInteractionService';
import { notifySavedContentChanged } from './savedContentEvents';

type StudentCommunityAuthor = {
  id: string;
  identity: StudentIdentity;
  name: string;
  avatar: string;
  college: string;
  degree: string;
  branch: string;
  studyYear: string;
};

export type StudentProblem = {
  id: string; authorId: string;
  visibility: 'public' | 'private';
  title: string; description: string; context: string; expectedSolution: string; attachments: string[]; category: string; tags: string[]; skillsNeeded: string[]; status: string;
  createdAt: string; updatedAt: string; author: StudentCommunityAuthor;
  engagement?: ProblemEngagement;
};

export type StudentHelpRequest = {
  id: string; authorId: string;
  visibility: 'public' | 'private';
  title: string; description: string; attachments: string[]; category: string; skillsNeeded: string[]; helpType: string; status: string;
  createdAt: string; updatedAt: string; author: StudentCommunityAuthor;
  isSavedByViewer?: boolean;
};

export type StudentHelpRequestComment = {
  id: string;
  helpRequestId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  isOwn: boolean;
};

export type StudentTeamOpening = {
  id: string; authorId: string;
  visibility: 'public' | 'private';
  eventName: string; roleTitle: string; description: string; skillsNeeded: string[]; openings: number; status: string;
  createdAt: string; author: StudentCommunityAuthor;
};

type IdentityRow = { id: string; first_name?: string | null; middle_name?: string | null; last_name?: string | null; avatar_url?: string | null; college?: string | null; degree?: string | null; branch?: string | null; study_year?: string | number | null };

function authorFrom(row: any, profiles: Map<string, IdentityRow>): StudentCommunityAuthor {
  const id = typeof row.author_id === 'string' ? row.author_id : '';
  const profile = profiles.get(id);
  return {
    id,
    identity: resolveStudentIdentity('auth', id),
    name: formatStudentName(profile),
    avatar: profile?.avatar_url || '', college: formatInstitutionName(profile?.college || ''), degree: profile?.degree || '',
    branch: profile?.branch || '', studyYear: profile?.study_year == null ? '' : String(profile.study_year),
  };
}

async function resolveAuthors(rows: any[]) {
  const db = requireSupabase();
  const authIds = [...new Set(rows.map((row) => row.author_id).filter((id): id is string => typeof id === 'string'))];
  const result = authIds.length
    ? await db.from('profiles').select('id:auth_user_id,first_name,middle_name,last_name,avatar_url,college,degree,branch,study_year').in('auth_user_id', authIds)
    : { data: [], error: null };
  if (result.error) throw result.error;
  return { auth: new Map(((result.data || []) as IdentityRow[]).map((profile) => [profile.id, profile])) };
}

async function readRows(relation: string, select: string, limit = 60, offset = 0) {
  const { data, error } = await requireSupabase().from(relation).select(select).eq('visibility', 'public').order('created_at', { ascending: false }).range(offset, offset + limit - 1);
  if (error) {
    if (__DEV__) console.warn('[Supabase query failed]', { feature: `load ${relation}`, relation, code: error.code, message: error.message, details: error.details, hint: error.hint });
    throw error;
  }
  return data || [];
}

async function readAuthorRows(relation: string, select: string, authorId: string, limit = 100) {
  const { data, error } = await requireSupabase().from(relation).select(select).eq('author_id', authorId).order('created_at', { ascending: false }).limit(limit);
  if (error) {
    if (__DEV__) console.warn('[Supabase query failed]', { feature: `load ${relation} for student profile`, relation, code: error.code, message: error.message, details: error.details, hint: error.hint });
    throw error;
  }
  return data || [];
}

async function savedHelpSet(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
  if (authError) throw authError;
  if (!user) return new Set<string>();
  const { data, error } = await requireSupabase().from('help_request_saves').select('help_request_id').eq('user_id', user.id).in('help_request_id', ids);
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return new Set<string>();
  if (error) throw error;
  return new Set((data || []).map((row: any) => row.help_request_id));
}

function helpRequestCommentError(error: { code?: string; message?: string }) {
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return new Error('Help Request comments require database migration 032_help_request_comments.sql.');
  }
  return error instanceof Error ? error : new Error(error.message || 'The Help Request comment action failed.');
}

export const studentCommunityService = {
  async problem(id: string): Promise<StudentProblem> {
    const { data, error } = await requireSupabase().from('problems').select('id,author_id,title,description,context,expected_solution,attachments,category,tags,skills_needed,status,visibility,created_at,updated_at').eq('id', id).single();
    if (error) throw error;
    const identities = await resolveAuthors([data]);
    const engagement = (await problemInteractionService.engagement([data.id])).get(data.id);
    return { id: data.id, authorId: data.author_id, title: data.title, description: data.description, context: data.context || '', expectedSolution: data.expected_solution || '', attachments: data.attachments || [], category: data.category || '', tags: Array.isArray(data.tags) ? data.tags : [], skillsNeeded: Array.isArray(data.skills_needed) ? data.skills_needed : [], status: data.status || '', visibility: data.visibility === 'private' ? 'private' : 'public', createdAt: data.created_at, updatedAt: data.updated_at, author: authorFrom(data, identities.auth), engagement };
  },

  async helpRequest(id: string): Promise<StudentHelpRequest> {
    const { data, error } = await requireSupabase().from('help_requests').select('id,author_id,title,description,attachments,category,skills_needed,help_type,status,visibility,created_at,updated_at').eq('id', id).single();
    if (error) throw error;
    const identities = await resolveAuthors([data]);
    const saved = await savedHelpSet([data.id]);
    return { id: data.id, authorId: data.author_id, title: data.title, description: data.description, attachments: data.attachments || [], category: data.category || '', skillsNeeded: Array.isArray(data.skills_needed) ? data.skills_needed : [], helpType: data.help_type || '', status: data.status || '', visibility: data.visibility === 'private' ? 'private' : 'public', createdAt: data.created_at, updatedAt: data.updated_at, author: authorFrom(data, identities.auth), isSavedByViewer: saved.has(data.id) };
  },

  async problems(offset = 0, limit = 60): Promise<StudentProblem[]> {
    const rows = await readRows('problems', 'id,author_id,title,description,context,expected_solution,attachments,category,tags,skills_needed,status,visibility,created_at,updated_at', limit, offset);
    const identities = await resolveAuthors(rows);
    const engagement = await problemInteractionService.engagement(rows.map((row: any) => row.id));
    return rows.map((row: any) => ({
      id: row.id, authorId: row.author_id,
      title: row.title, description: row.description, context: row.context || '', expectedSolution: row.expected_solution || '', attachments: row.attachments || [], category: row.category || '', tags: Array.isArray(row.tags) ? row.tags : [], skillsNeeded: Array.isArray(row.skills_needed) ? row.skills_needed : [],
      status: row.status || '', visibility: row.visibility === 'private' ? 'private' : 'public', createdAt: row.created_at, updatedAt: row.updated_at, author: authorFrom(row, identities.auth), engagement: engagement.get(row.id),
    }));
  },

  async problemsByAuthor(authorId: string): Promise<StudentProblem[]> {
    const rows = await readAuthorRows('problems', 'id,author_id,title,description,context,expected_solution,attachments,category,tags,skills_needed,status,visibility,created_at,updated_at', authorId);
    const identities = await resolveAuthors(rows);
    const engagement = await problemInteractionService.engagement(rows.map((row: any) => row.id));
    return rows.map((row: any) => ({ id: row.id, authorId: row.author_id, title: row.title, description: row.description, context: row.context || '', expectedSolution: row.expected_solution || '', attachments: row.attachments || [], category: row.category || '', tags: Array.isArray(row.tags) ? row.tags : [], skillsNeeded: Array.isArray(row.skills_needed) ? row.skills_needed : [], status: row.status || '', visibility: row.visibility === 'private' ? 'private' : 'public', createdAt: row.created_at, updatedAt: row.updated_at, author: authorFrom(row, identities.auth), engagement: engagement.get(row.id) }));
  },

  async problemsByIds(ids: string[]): Promise<StudentProblem[]> {
    if (!ids.length) return [];
    const { data, error } = await requireSupabase().from('problems').select('id,author_id,title,description,context,expected_solution,attachments,category,tags,skills_needed,status,visibility,created_at,updated_at').in('id', ids);
    if (error) throw error;
    const identities = await resolveAuthors(data || []);
    const engagement = await problemInteractionService.engagement((data || []).map((row: any) => row.id));
    return (data || []).map((row: any) => ({ id: row.id, authorId: row.author_id, title: row.title, description: row.description, context: row.context || '', expectedSolution: row.expected_solution || '', attachments: row.attachments || [], category: row.category || '', tags: Array.isArray(row.tags) ? row.tags : [], skillsNeeded: Array.isArray(row.skills_needed) ? row.skills_needed : [], status: row.status || '', visibility: row.visibility === 'private' ? 'private' : 'public', createdAt: row.created_at, updatedAt: row.updated_at, author: authorFrom(row, identities.auth), engagement: engagement.get(row.id) }));
  },

  async helpRequests(offset = 0, limit = 60): Promise<StudentHelpRequest[]> {
    const rows = await readRows('help_requests', 'id,author_id,title,description,attachments,category,skills_needed,help_type,status,visibility,created_at,updated_at', limit, offset);
    const identities = await resolveAuthors(rows);
    const saved = await savedHelpSet(rows.map((row: any) => row.id));
    return rows.map((row: any) => ({
      id: row.id, authorId: row.author_id,
      title: row.title, description: row.description, attachments: row.attachments || [], category: row.category || '', skillsNeeded: Array.isArray(row.skills_needed) ? row.skills_needed : [],
      helpType: row.help_type || '', status: row.status || '', visibility: row.visibility === 'private' ? 'private' : 'public', createdAt: row.created_at, updatedAt: row.updated_at, author: authorFrom(row, identities.auth), isSavedByViewer: saved.has(row.id),
    }));
  },

  async helpRequestsByAuthor(authorId: string): Promise<StudentHelpRequest[]> {
    const rows = await readAuthorRows('help_requests', 'id,author_id,title,description,attachments,category,skills_needed,help_type,status,visibility,created_at,updated_at', authorId);
    const identities = await resolveAuthors(rows);
    const saved = await savedHelpSet(rows.map((row: any) => row.id));
    return rows.map((row: any) => ({ id: row.id, authorId: row.author_id, title: row.title, description: row.description, attachments: row.attachments || [], category: row.category || '', skillsNeeded: Array.isArray(row.skills_needed) ? row.skills_needed : [], helpType: row.help_type || '', status: row.status || '', visibility: row.visibility === 'private' ? 'private' : 'public', createdAt: row.created_at, updatedAt: row.updated_at, author: authorFrom(row, identities.auth), isSavedByViewer: saved.has(row.id) }));
  },

  async helpRequestsByIds(ids: string[]): Promise<StudentHelpRequest[]> {
    if (!ids.length) return [];
    const { data, error } = await requireSupabase().from('help_requests').select('id,author_id,title,description,attachments,category,skills_needed,help_type,status,visibility,created_at,updated_at').in('id', ids);
    if (error) throw error;
    const identities = await resolveAuthors(data || []);
    const saved = await savedHelpSet(ids);
    return (data || []).map((row: any) => ({ id: row.id, authorId: row.author_id, title: row.title, description: row.description, attachments: row.attachments || [], category: row.category || '', skillsNeeded: Array.isArray(row.skills_needed) ? row.skills_needed : [], helpType: row.help_type || '', status: row.status || '', visibility: row.visibility === 'private' ? 'private' : 'public', createdAt: row.created_at, updatedAt: row.updated_at, author: authorFrom(row, identities.auth), isSavedByViewer: saved.has(row.id) }));
  },

  async toggleHelpSaved(id: string): Promise<boolean> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to save a help request.');
    const existing = await db.from('help_request_saves').select('help_request_id').eq('user_id', user.id).eq('help_request_id', id).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) {
      const { error } = await db.from('help_request_saves').delete().eq('user_id', user.id).eq('help_request_id', id);
      if (error) throw error;
      notifySavedContentChanged({ kind: 'help', id, saved: false });
      return false;
    }
    const { error } = await db.from('help_request_saves').upsert({ user_id: user.id, help_request_id: id }, { onConflict: 'user_id,help_request_id', ignoreDuplicates: true });
    if (error) throw error;
    notifySavedContentChanged({ kind: 'help', id, saved: true });
    return true;
  },

  async savedHelpRows(): Promise<{ help_request_id: string; created_at: string }[]> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to view saved help requests.');
    const { data, error } = await db.from('help_request_saves').select('help_request_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async helpRequestComments(helpRequestId: string): Promise<{ comments: StudentHelpRequestComment[]; total: number }> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    const { data, error, count } = await db
      .from('help_request_comments')
      .select('id,help_request_id,author_id,body,created_at,updated_at', { count: 'exact' })
      .eq('help_request_id', helpRequestId)
      .order('created_at', { ascending: true });
    if (error) throw helpRequestCommentError(error);
    const authorIds = [...new Set((data || []).map((row: any) => row.author_id))];
    const profiles = authorIds.length
      ? await db.from('profiles').select('auth_user_id,first_name,middle_name,last_name,avatar_url').in('auth_user_id', authorIds)
      : { data: [], error: null };
    if (profiles.error) throw profiles.error;
    const byAuthorId = new Map((profiles.data || []).map((profile: any) => [profile.auth_user_id, profile]));
    const comments = (data || []).map((row: any) => {
      const profile = byAuthorId.get(row.author_id);
      return {
        id: row.id,
        helpRequestId: row.help_request_id,
        authorId: row.author_id,
        authorName: formatStudentName(profile),
        authorAvatar: profile?.avatar_url || '',
        body: row.body,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        isOwn: row.author_id === user?.id,
      };
    });
    return { comments, total: count ?? comments.length };
  },

  async addHelpRequestComment(helpRequestId: string, body: string): Promise<StudentHelpRequestComment> {
    const content = body.trim();
    if (!content || content.length > 4000) throw new Error('Comments must be between 1 and 4,000 characters.');
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to comment on Help Requests.');
    const { data: profile, error: profileError } = await db
      .from('profiles')
      .select('first_name,middle_name,last_name,avatar_url')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    const { data, error } = await db
      .from('help_request_comments')
      .insert({ help_request_id: helpRequestId, author_id: user.id, body: content })
      .select('id,help_request_id,author_id,body,created_at,updated_at')
      .single();
    if (error) throw helpRequestCommentError(error);
    return {
      id: data.id,
      helpRequestId: data.help_request_id,
      authorId: data.author_id,
      authorName: formatStudentName(profile),
      authorAvatar: profile?.avatar_url || '',
      body: data.body,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
      isOwn: true,
    };
  },

  async updateHelpRequestComment(commentId: string, body: string): Promise<{ body: string; updatedAt: string }> {
    const content = body.trim();
    if (!content || content.length > 4000) throw new Error('Comments must be between 1 and 4,000 characters.');
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to edit your comment.');
    const updatedAt = new Date().toISOString();
    const { data, error } = await db
      .from('help_request_comments')
      .update({ body: content, updated_at: updatedAt })
      .eq('id', commentId)
      .eq('author_id', user.id)
      .select('body,updated_at')
      .maybeSingle();
    if (error) throw helpRequestCommentError(error);
    if (!data) throw new Error('Comment could not be updated. You may not have permission to edit it.');
    return { body: data.body, updatedAt: data.updated_at };
  },

  async deleteHelpRequestComment(commentId: string): Promise<void> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to delete your comment.');
    const { data, error } = await db
      .from('help_request_comments')
      .delete()
      .eq('id', commentId)
      .eq('author_id', user.id)
      .select('id');
    if (error) throw helpRequestCommentError(error);
    if (!data?.length) throw new Error('Comment could not be deleted. You may not have permission to delete it.');
  },

  async reportHelpRequest(helpRequestId: string, reason: 'spam' | 'misleading' | 'inappropriate' | 'other'): Promise<void> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to report a Help Request.');
    const { error } = await db.from('reports').insert({
      reporter_id: user.id,
      target_type: 'help_request',
      target_id: helpRequestId,
      reason,
    });
    if (error) throw error;
  },

  async teamOpenings(): Promise<StudentTeamOpening[]> {
    const rows = await readRows('team_openings', 'id,author_id,event_name,role_title,description,skills_needed,openings,status,visibility,created_at', 80);
    const identities = await resolveAuthors(rows);
    return rows.map((row: any) => ({
      id: row.id, authorId: row.author_id,
      eventName: row.event_name || '', roleTitle: row.role_title, description: row.description, skillsNeeded: Array.isArray(row.skills_needed) ? row.skills_needed : [],
      openings: Number(row.openings || 0), status: row.status || '', visibility: row.visibility === 'private' ? 'private' as const : 'public' as const, createdAt: row.created_at, author: authorFrom(row, identities.auth),
    })).filter((row: StudentTeamOpening) => row.status.toLowerCase() === 'open');
  },

  async createTeamOpening(input: { eventName: string; roleTitle: string; description: string; skillsNeeded: string[]; openings: number; visibility?: 'public' | 'private' }): Promise<StudentTeamOpening> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to publish a team role.');
    const eventName = input.eventName.trim();
    const roleTitle = input.roleTitle.trim();
    const description = input.description.trim();
    const skillsNeeded = [...new Set(input.skillsNeeded.map((skill) => skill.trim()).filter(Boolean))];
    if (eventName.length < 2 || eventName.length > 120) throw new Error('Enter a project or team name (2 to 120 characters).');
    if (roleTitle.length < 2 || roleTitle.length > 120) throw new Error('Enter a role title (2 to 120 characters).');
    if (description.length < 10 || description.length > 2000) throw new Error('Describe the opportunity in 10 to 2,000 characters.');
    if (!Number.isInteger(input.openings) || input.openings < 1 || input.openings > 50) throw new Error('Openings must be between 1 and 50.');
    const { data, error } = await db.from('team_openings').insert({
      author_id: user.id, event_name: eventName, role_title: roleTitle,
      description, skills_needed: skillsNeeded, openings: input.openings, status: 'open', visibility: input.visibility || 'public',
    }).select('id,author_id,event_name,role_title,description,skills_needed,openings,status,visibility,created_at').single();
    if (error) throw error;
    const identities = await resolveAuthors([data]);
    return { id: data.id, authorId: data.author_id, eventName: data.event_name, roleTitle: data.role_title,
      description: data.description, skillsNeeded: Array.isArray(data.skills_needed) ? data.skills_needed : [],
      openings: Number(data.openings || 0), status: data.status || '', visibility: data.visibility === 'private' ? 'private' : 'public', createdAt: data.created_at,
      author: authorFrom(data, identities.auth) };
  },

  async createProblem(input: { title: string; description: string; context?: string; expectedSolution?: string; attachments?: string[]; category: string; tags: string[]; skillsNeeded?: string[]; visibility?: 'public' | 'private' }): Promise<StudentProblem> {
    const db = requireSupabase(); const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError; if (!user) throw new Error('Sign in to post a problem.');
    const title = input.title.trim(); const description = input.description.trim();
    if (title.length < 8 || title.length > 180) throw new Error('Titles must be 8 to 180 characters.');
    if (description.length < 80 || description.length > 6000) throw new Error('Describe the problem in 80 to 6000 characters.');
    if (!input.category.trim()) throw new Error('Choose a category.');
    const { data, error } = await db.from('problems').insert({
      author_id: user.id, title, description,
      category: input.category.trim(), context: input.context?.trim() || '', expected_solution: input.expectedSolution?.trim() || '', attachments: input.attachments || [], tags: input.tags.map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean), skills_needed: (input.skillsNeeded || []).map((skill) => skill.trim()).filter(Boolean), visibility: input.visibility || 'public',
    }).select('id,author_id,title,description,context,expected_solution,attachments,category,tags,skills_needed,status,visibility,created_at,updated_at').single();
    if (error) throw error;
    const identities = await resolveAuthors([data]);
    return { ...data, authorId: data.author_id, context: data.context || '', expectedSolution: data.expected_solution || '', attachments: data.attachments || [], category: data.category || '', tags: data.tags || [], skillsNeeded: data.skills_needed || [], status: data.status || '', visibility: data.visibility === 'private' ? 'private' : 'public', createdAt: data.created_at, updatedAt: data.updated_at, author: authorFrom(data, identities.auth) };
  },

  async createHelpRequest(input: { title: string; description: string; attachments?: string[]; category: string; skillsNeeded: string[]; helpType: string; visibility?: 'public' | 'private' }): Promise<StudentHelpRequest> {
    const db = requireSupabase(); const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError; if (!user) throw new Error('Sign in to request help.');
    const title = input.title.trim(); const description = input.description.trim();
    if (title.length < 8 || title.length > 180) throw new Error('Titles must be 8 to 180 characters.');
    if (description.length < 80 || description.length > 6000) throw new Error('Describe your request in 80 to 6000 characters.');
    if (!input.category.trim() || !input.helpType.trim()) throw new Error('Choose a category and type of help.');
    const { data, error } = await db.from('help_requests').insert({
      author_id: user.id, title, description,
      category: input.category.trim(), attachments: input.attachments || [], help_type: input.helpType.trim(), skills_needed: input.skillsNeeded.map((skill) => skill.trim()).filter(Boolean), visibility: input.visibility || 'public',
    }).select('id,author_id,title,description,attachments,category,skills_needed,help_type,status,visibility,created_at,updated_at').single();
    if (error) throw error;
    const identities = await resolveAuthors([data]);
    return { id: data.id, authorId: data.author_id, title: data.title, description: data.description, attachments: data.attachments || [], category: data.category || '', skillsNeeded: data.skills_needed || [], helpType: data.help_type || '', status: data.status || '', visibility: data.visibility === 'private' ? 'private' : 'public', createdAt: data.created_at, updatedAt: data.updated_at, author: authorFrom(data, identities.auth) };
  },

  async updateProblem(id: string, patch: { title: string; description: string; context?: string; expectedSolution?: string; attachments?: string[]; category: string; tags: string[]; skillsNeeded?: string[]; visibility?: 'public' | 'private' }) {
    const db = requireSupabase(); const { data: { user } } = await db.auth.getUser(); if (!user) throw new Error('Sign in to edit this problem.');
    if (patch.title.trim().length < 8 || patch.title.trim().length > 180 || patch.description.trim().length < 80 || patch.description.trim().length > 6000 || !patch.category.trim()) throw new Error('Use a title of 8–180 characters, description of 80–6000 characters, and a category.');
    const { data, error } = await db.from('problems').update({ title: patch.title.trim(), description: patch.description.trim(), context: patch.context?.trim() || '', expected_solution: patch.expectedSolution?.trim() || '', attachments: patch.attachments || [], category: patch.category.trim(), tags: patch.tags, skills_needed: (patch.skillsNeeded || []).map((skill) => skill.trim()).filter(Boolean), visibility: patch.visibility || 'public' }).eq('id', id).eq('author_id', user.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('This problem could not be updated. You may not own it.');
  },
  async deleteProblem(id: string) {
    const db = requireSupabase(); const { data: { user } } = await db.auth.getUser(); if (!user) throw new Error('Sign in to delete this problem.');
    const { data, error } = await db.from('problems').delete().eq('id', id).eq('author_id', user.id).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('This problem could not be deleted. You may not own it.');
  },

  async updateHelpRequest(id: string, patch: { title: string; description: string; attachments?: string[]; category: string; skillsNeeded: string[]; helpType: string; visibility?: 'public' | 'private' }) {
    const db = requireSupabase(); const { data: { user } } = await db.auth.getUser(); if (!user) throw new Error('Sign in to edit this help request.');
    if (patch.title.trim().length < 8 || patch.title.trim().length > 180 || patch.description.trim().length < 80 || patch.description.trim().length > 6000 || !patch.category.trim()) throw new Error('Use a title of 8–180 characters, description of 80–6000 characters, and a category.');
    if (!['collaboration', 'technical', 'mentorship', 'feedback', 'other'].includes(patch.helpType)) throw new Error('Choose a valid help type.');
    const { data, error } = await db.from('help_requests').update({ title: patch.title.trim(), description: patch.description.trim(), attachments: patch.attachments || [], category: patch.category.trim(), skills_needed: patch.skillsNeeded, help_type: patch.helpType, visibility: patch.visibility || 'public', updated_at: new Date().toISOString() }).eq('id', id).eq('author_id', user.id).select('id').maybeSingle();
    if (error) throw error; if (!data) throw new Error('This help request could not be updated. You may not own it.');
  },
  async deleteHelpRequest(id: string) {
    const db = requireSupabase(); const { data: { user } } = await db.auth.getUser(); if (!user) throw new Error('Sign in to delete this help request.');
    const { data, error } = await db.from('help_requests').delete().eq('id', id).eq('author_id', user.id).select('id');
    if (error) throw error; if (!data?.length) throw new Error('This help request could not be deleted. You may not own it.');
  },
};
