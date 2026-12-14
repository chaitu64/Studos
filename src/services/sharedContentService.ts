import { ChatConversation, ChatMessage, ChatRoom, Idea, TeamListing, UserProfile } from '../types/index';
import { requireSupabase } from './shared/supabase';
import { chatService } from './shared/messaging/chatService';
import { addIdeaComment, getIdeaById, getIdeaComments, getIdeas, getSavedIdeaIds, toAppIdea } from './ideasService';
import { v2InteractionRepository } from './v2/interactions/v2InteractionRepository';
import { v2ReadRepository } from './v2/core/v2ReadRepository';
import { requireV2WriteAuthority } from './v2/core/v2WriteAuthority';
import { v2FeedRepository } from './v2/content/v2FeedRepository';
import { v2CollaborationRepository } from './v2/collaboration/v2CollaborationRepository';
import { v2TeamRepository } from './v2/teams/v2TeamRepository';

type Entity = 'ideas' | 'teams';
const ownerColumn: Record<Entity, 'author_id' | 'owner_id'> = { ideas: 'author_id', teams: 'owner_id' };

export const sharedContentService = {
  async list<T extends Idea | TeamListing>(entity: Entity, options: { ownerId?: string; ids?: string[] } = {}): Promise<T[]> {
    if (entity === 'ideas') {
      const page = await getIdeas({ limit: 30, authorId: options.ownerId, ideaIds: options.ids });
      return page.items.map(toAppIdea) as T[];
    }
    const db = requireSupabase();
    const ownerColumn = ownerColumnFor(entity);
    const { data: { user } } = await db.auth.getUser();
    const rows: any[] = [];
    if (options.ids && options.ids.length === 0) return [];
    for (let offset = 0; ; offset += 500) {
      let query = (v2ReadRepository.schema() as unknown as typeof db).from(entity).select(`id,${ownerColumn},title,payload,visibility,created_at`).order('created_at', { ascending: false });
      if (!options.ownerId || options.ownerId !== user?.id) query = query.eq('visibility', 'public');
      if (options.ownerId) query = query.eq(ownerColumn, options.ownerId);
      if (options.ids) query = query.in('id', options.ids);
      const { data, error } = await query.range(offset, offset + 499);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 500) break;
    }
    const ownerIds = [...new Set(rows.map((row) => row[ownerColumn]).filter(Boolean))];
    // Team identity remains shared in public.teams. The old public roster and
    // application relations are absent from the active API; V2 exposes only
    // the signed-in user's own memberships.
    const memberships = entity === 'teams' && user && rows.length ? await v2TeamRepository.myMemberships() : [];
    const rowIds = new Set(rows.map((row) => row.id));
    const visibleMemberships = memberships.filter((membership) => rowIds.has(membership.team_id));
    const membershipsByTeam = new Map<string, typeof visibleMemberships>();
    for (const membership of visibleMemberships) {
      const teamMemberships = membershipsByTeam.get(membership.team_id) || [];
      teamMemberships.push(membership);
      membershipsByTeam.set(membership.team_id, teamMemberships);
    }
    const memberIds = visibleMemberships.map((membership) => membership.user_id);
    const profileIds = [...new Set([...ownerIds, ...memberIds])];
    const profiles = profileIds.length ? await v2ReadRepository.schema().from('profiles').select('id:auth_user_id,first_name,last_name,college,branch,degree,study_year,avatar_url,open_to_teams').in('auth_user_id', profileIds) : { data: [], error: null };
    if (profiles.error) throw profiles.error;
    const byId = new Map((profiles.data || []).map((profile: any) => [profile.id, profile]));
    // A team remains visible to its owner even when the owner's personal
    // "Open to Teams" discovery preference is off.
    const visibleRows = entity === 'teams' ? rows.filter((row) => row[ownerColumn] === user?.id || Boolean((byId.get(row[ownerColumn]) as any)?.open_to_teams)) : rows;
    return visibleRows.map((row) => {
      const profile: any = byId.get(row[ownerColumn]) || {};
      const name = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'Student';
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
      const mapped: any = { ...payload, id: row.id, title: payload.title || row.title, visibility: row.visibility === 'private' ? 'private' : 'public', createdAt: row.created_at };
      if (entity === 'teams') {
        mapped.name = payload.name || row.title;
        mapped.tagline = payload.tagline || '';
        mapped.description = payload.description || '';
        mapped.projectDomain = payload.projectDomain || '';
        mapped.openRoles = Array.isArray(payload.openRoles) ? payload.openRoles : [];
        const lead = { id: row[ownerColumn], identity: { type: 'real' as const, id: row[ownerColumn] }, name, avatar: profile.avatar_url || '', role: profile.branch || '', isLead: true };
        mapped.members = [lead, ...(membershipsByTeam.get(row.id) || []).filter((membership) => membership.user_id !== row[ownerColumn]).map((membership) => {
          const memberProfile: any = byId.get(membership.user_id) || {};
          return { id: membership.user_id, identity: { type: 'real' as const, id: membership.user_id }, name: [memberProfile.first_name, memberProfile.last_name].filter(Boolean).join(' ') || 'Student', avatar: memberProfile.avatar_url || '', role: membership.role || memberProfile.branch || 'Member', isLead: false };
        })];
        mapped.lead = lead;
      }
      return mapped;
    }) as T[];
  },
  async create<T extends Idea | TeamListing>(entity: Entity, payload: T): Promise<T> {
    if (entity === 'ideas') throw new Error('Publish ideas through createStudentIdea so the Auth UUID ownership and ideas schema are validated.');
    const db = requireSupabase(); const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Sign in to publish shared content.');
    const { id: _localId, creator: _creator, lead: _lead, members: _members, contributors: _contributors, createdAt: _createdAt, upvotes: _upvotes, commentsCount: _commentsCount, applicantCount: _applicantCount, likes: _likes, views: _views, ...body } = payload as any;
    const visibility = (payload as any).visibility === 'private' ? 'private' : 'public';
    const { data, error } = await (v2ReadRepository.schema() as unknown as typeof db).from(entity).insert({ [ownerColumn[entity]]: user.id, title: (payload as any).title || (payload as any).name, payload: body, visibility }).select('id,title,payload,visibility,created_at').single();
    if (error) throw error;
    const rows = await this.list<T>(entity);
    return rows.find((row: any) => row.id === data.id) || ({ ...data.payload, id: data.id, title: data.title, createdAt: data.created_at } as T);
  },
  async toggle(entity: string, idColumn: string, id: string): Promise<boolean> {
    if (entity !== 'idea_saves' || idColumn !== 'idea_id') throw new Error('Unsupported saved item.');
    const item = await v2FeedRepository.detail(id);
    if (!item || item.content.content_type !== 'idea') throw new Error('V2 idea unavailable.');
    const state = await v2InteractionRepository.bookmarkState([id]);
    return v2InteractionRepository.setBookmark(id, !state.has(id));
  },
  async savedEntityIds(_entity: 'ideas'): Promise<string[]> {
    const db = requireSupabase(); const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Sign in to view saved content.');
    return getSavedIdeaIds(user.id);
  },
  async toggleSavedOpportunity(_id: string): Promise<boolean> { throw new Error('Saved opportunities are unavailable until a V2 bookmark contract is deployed.'); },
  async ideaComments(ideaId: string) {
    const rows = await getIdeaComments(ideaId);
    return rows.map((row) => ({ id: row.id, userId: row.authorId, userName: row.authorName, userAvatar: row.avatarUrl || '', userRole: row.branch || '', content: row.body, createdAt: row.createdAt, likes: 0 }));
  },
  async ideaEngagement(ideaId: string) {
    const idea = await getIdeaById(ideaId);
    if (!idea) throw new Error('This student idea could not be found.');
    return { sparkCount: idea.sparkCount || 0, commentCount: idea.commentCount || 0, isSparkedByViewer: idea.isSparkedByViewer, isSavedByViewer: idea.isSavedByViewer, bookmarkAvailable: idea.bookmarkAvailable };
  },
  async addIdeaComment(ideaId: string, content: string) {
    const data = await addIdeaComment(ideaId, content);
    return { id: data.id, userId: data.authorId, userName: data.authorName, userAvatar: data.avatarUrl || '', userRole: data.branch || '', content: data.body, createdAt: data.createdAt, likes: 0 };
  },
  async removeIdeaComment(commentId: string) {
    await v2InteractionRepository.removeComment(commentId);
  },
  async reportIdea(ideaId: string, reason: string) {
    const item = await v2FeedRepository.detail(ideaId);
    if (!item || item.content.content_type !== 'idea') throw new Error('V2 idea unavailable.');
    requireV2WriteAuthority('content');
    const { error } = await v2ReadRepository.schema().rpc('submit_report', { p_target_type: 'content', p_target_id: ideaId, p_reason: reason });
    if (error) throw error;
  },
  async applyToPost(postId: string, note: string, role?: string) {
    const item = await v2FeedRepository.detail(postId);
    if (!item || (item.content.content_type !== 'project' && item.content.content_type !== 'idea')) throw new Error('Collaboration is available only for V2 ideas and projects.');
    await v2CollaborationRepository.submit({ source: 'v2', id: postId, contentType: item.content.content_type }, role?.trim() || null, note.trim());
    return { success: true, message: 'Your collaboration request has been sent to the post author.' };
  },
  async applyToTeam(_teamId: string, _role: string, _message = '') {
    const db = requireSupabase(); const { data: { user } } = await db.auth.getUser();
    if (!user) throw new Error('Sign in to apply to this team.');
    throw new Error('Formal team applications require a deployed V2 application contract.');
  },
  async respondToTeamApplication(_teamId: string, _applicantId: string, _status: 'accepted' | 'declined', _role?: string) {
    throw new Error('Formal team application review requires a deployed V2 application contract.');
  },
  async students(): Promise<UserProfile[]> {
    const rows: any[] = [];
    for (let offset = 0; ; offset += 500) { const { data, error } = await v2ReadRepository.schema().from('profiles').select('id:auth_user_id,first_name,middle_name,last_name,college,branch,degree,study_year,graduation_year,bio,skills,interests,avatar_url').not('auth_user_id', 'is', null).order('created_at', { ascending: false }).range(offset, offset + 499); if (error) throw error; rows.push(...(data || [])); if (!data || data.length < 500) break; }
    return rows.map((row: any) => ({ id: row.id, name: [row.first_name,row.middle_name,row.last_name].filter(Boolean).join(' ') || 'Student', avatar: row.avatar_url || '', college: row.college || '', branch: row.branch || '', degree: row.degree || '', studyYear: row.study_year ? String(row.study_year) : '', gradYear: row.graduation_year ? String(row.graduation_year) : '', shortBio: row.bio || '', skills: row.skills || [], interests: row.interests || [] })) as UserProfile[];
  },
  async conversations(): Promise<ChatConversation[]> { return chatService.conversations(); },
  async chatRooms(): Promise<ChatRoom[]> {
    const { data, error } = await (v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>).from('chat_rooms').select('id,slug,title,description').order('title', { ascending: true });
    if (error) throw error;
    return (data || []).map((row: any) => ({ id: row.id, title: row.title, topic: row.slug, description: row.description || '', icon: 'chatbubbles-outline', isPrivate: false }));
  },
  async messages(conversationId: string): Promise<ChatMessage[]> { return chatService.messages(conversationId); },
  async sendMessage(conversationId: string, content: string) { return chatService.sendMessage(conversationId, content); },
  async joinChatRoom(_roomId: string) { throw new Error('Public room membership is unavailable until a V2 membership contract is deployed.'); },
  async roomMessages(_roomId: string): Promise<ChatMessage[]> { throw new Error('Public room messages require a V2 message contract.'); },
  async sendRoomMessage(_roomId: string, _content: string) { throw new Error('Public room messages require a V2 message contract.'); },
  subscribeRoomMessages(_roomId: string, _onMessage: () => void, onStatus: (status: string) => void): () => void {
    onStatus('CHANNEL_ERROR');
    return () => {};
  },
};

function ownerColumnFor(entity: Entity): 'author_id' | 'owner_id' { return entity === 'ideas' ? 'author_id' : 'owner_id'; }
