import type { ChatConversation, ChatMessage } from '../../../types/index';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabase } from '../supabase';
import { v2ReadRepository } from '../../v2/core/v2ReadRepository';
import { v2ProfileDirectoryRepository, type V2DirectoryProfile } from '../../v2/profile/v2ProfileDirectoryRepository';

export type ChatRequest = {
  id: string; requester_id: string; recipient_id: string; introductory_message: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'; created_at: string; conversation_id: string | null;
};

// Request mutations are guarded by authenticated V2 RPCs. Keep this single
// capability flag so the UI cannot offer an operation before the contract is
// available in the connected database.
export const chatRequestsEnabled = true;

function displayName(profile?: Partial<V2DirectoryProfile>) {
  return [profile?.first_name, profile?.middle_name, profile?.last_name]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(' ') || 'STUDOS student';
}

function summarizeReactions(rows: { message_id: string; user_id: string; reaction: string }[], messageId: string, userId: string) {
  const forMessage = rows.filter((row) => row.message_id === messageId);
  return [...new Set(forMessage.map((row) => row.reaction))].map((reaction) => {
    const matching = forMessage.filter((row) => row.reaction === reaction);
    return { reaction, count: matching.length, reacted: matching.some((row) => row.user_id === userId) };
  });
}

async function currentUser() {
  const db = requireSupabase();
  const { data: { user }, error } = await db.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to use Messages.');
  return { db, user, v2: v2ReadRepository.schema() };
}

async function requireMembership(v2: ReturnType<typeof v2ReadRepository.schema>, userId: string, conversationId: string) {
  const { data, error } = await v2.from('conversation_members').select('conversation_id')
    .eq('user_id', userId).eq('conversation_id', conversationId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This conversation is unavailable to your account.');
}

export const chatService = {
  async conversations(): Promise<ChatConversation[]> {
    const { user, v2 } = await currentUser();
    const memberships = await v2.from('conversation_members').select('conversation_id')
      .eq('user_id', user.id).order('joined_at', { ascending: false }).limit(200);
    if (memberships.error) throw memberships.error;
    const ids = [...new Set((memberships.data || []).map((row) => row.conversation_id))];
    if (!ids.length) return [];
    const [conversationRows, memberRows] = await Promise.all([
      v2.from('conversations').select('id,kind,conversation_type,title,created_at,last_message_at,last_message_preview,direct_member_low,direct_member_high')
        .in('id', ids).order('last_message_at', { ascending: false, nullsFirst: false }).limit(200),
      v2.from('conversation_members').select('conversation_id,user_id').in('conversation_id', ids).limit(1000),
    ]);
    if (conversationRows.error) throw conversationRows.error;
    if (memberRows.error) throw memberRows.error;
    const rows = conversationRows.data || [];
    const members = memberRows.data || [];
    const directPeerIds = rows
      .filter((row) => (row.conversation_type || row.kind) === 'direct')
      .flatMap((row) => [row.direct_member_low, row.direct_member_high])
      .filter((id): id is string => Boolean(id && id !== user.id));
    const profileIds = [...new Set([
      ...members.map((row) => row.user_id).filter((id) => id !== user.id),
      ...directPeerIds,
    ])];
    const profiles = await v2ProfileDirectoryRepository.byAuthOrProfileIds(profileIds);
    return rows.map((row) => {
      const otherIds = members.filter((member) => member.conversation_id === row.id && member.user_id !== user.id).map((member) => member.user_id);
      const isDirect = (row.conversation_type || row.kind) === 'direct';
      const peerId = isDirect ? otherIds[0] || (row.direct_member_low === user.id ? row.direct_member_high : row.direct_member_low) || undefined : undefined;
      const peer = peerId ? profiles.get(peerId) : undefined;
      return {
        id: row.id,
        name: isDirect ? displayName(peer) : row.title || 'Group conversation',
        avatar: peer?.avatar_url || '',
        type: isDirect ? 'direct' as const : 'team' as const,
        peerId,
        lastMessage: row.last_message_preview || '',
        lastMessageTime: row.last_message_at || row.created_at,
        // The V2 contract does not provide a verified unread aggregate.
        subtitle: isDirect ? [peer?.username ? `@${peer.username}` : '', peer?.branch, peer?.college].filter(Boolean).join(' · ') : `${otherIds.length + 1} members`,
        membersCount: isDirect ? undefined : otherIds.length + 1,
      };
    });
  },

  async messageRecipients(query = '', page = 0): Promise<{ items: { id: string; name: string; username: string | null; avatar: string; college: string; branch: string; degree: string }[]; hasMore: boolean }> {
    const { user, v2 } = await currentUser();
    const cleaned = query.trim().replace(/[%(),.*]/g, ' ').replace(/\s+/g, ' ').slice(0, 80);
    const usernameSearch = cleaned.startsWith('@');
    let request = v2.from('profiles')
      .select('id,auth_user_id,username,first_name,middle_name,last_name,college,branch,degree,avatar_url,onboarding_completed')
      .neq('auth_user_id', user.id).eq('onboarding_completed', true);
    for (const term of (usernameSearch ? [cleaned.slice(1)] : cleaned.split(' ')).filter(Boolean).slice(0, 5)) {
      const pattern = `%${term}%`;
      request = request.or((usernameSearch ? ['username'] : ['first_name', 'middle_name', 'last_name', 'username', 'college', 'branch', 'degree']).map((field) => `${field}.ilike.${pattern}`).join(','));
    }
    const result = await request.order('first_name').order('auth_user_id').range(Math.max(0, page) * 30, Math.max(0, page) * 30 + 29);
    if (result.error) throw result.error;
    const rows = result.data || [];
    return { items: rows.map((profile) => ({
      id: profile.auth_user_id, name: displayName(profile), username: profile.username || null, avatar: profile.avatar_url || '',
      college: profile.college || '', branch: profile.branch || '', degree: profile.degree || '',
    })), hasMore: rows.length === 30 };
  },

  async messageRecipientsByIds(ids: string[]) {
    const profiles = await v2ProfileDirectoryRepository.byAuthOrProfileIds(ids);
    return Object.fromEntries([...profiles].map(([id, profile]) => [id, {
      id, name: displayName(profile), username: profile.username || null, avatar: profile.avatar_url || '',
      college: profile.college || '', branch: profile.branch || '', degree: profile.degree || '',
    }]));
  },

  async requestStatus(_otherAuthId: string): Promise<'conversation' | 'pending' | 'available' | 'unavailable'> {
    const otherAuthId = _otherAuthId;
    const { user, v2 } = await currentUser();
    if (!otherAuthId || otherAuthId === user.id) return 'unavailable';
    if (await this.existingConversation(otherAuthId)) return 'conversation';
    const { data, error } = await v2.from('conversation_requests').select('id')
      .eq('status', 'pending').or(`and(requester_id.eq.${user.id},recipient_id.eq.${otherAuthId}),and(requester_id.eq.${otherAuthId},recipient_id.eq.${user.id})`).limit(1);
    if (error) throw error;
    return data?.length ? 'pending' : 'available';
  },

  async existingConversation(otherAuthId: string): Promise<string | null> {
    const { user, v2 } = await currentUser();
    if (!otherAuthId || otherAuthId === user.id) return null;
    const [low, high] = [user.id, otherAuthId].sort();
    const match = await v2.from('conversations').select('id').eq('kind', 'direct')
      .eq('direct_member_low', low).eq('direct_member_high', high).maybeSingle();
    if (match.error) throw match.error;
    if (match.data) await requireMembership(v2, user.id, match.data.id);
    return match.data?.id ?? null;
  },

  async startOrRequest(otherAuthId: string, message: string): Promise<{ kind: 'conversation'; conversationId: string } | { kind: 'pending' } | { kind: 'request'; requestId: string }> {
    const existing = await this.existingConversation(otherAuthId);
    if (existing) return { kind: 'conversation', conversationId: existing };
    const pending = await this.pendingRequestWith(otherAuthId);
    if (pending) return { kind: 'pending' };
    return { kind: 'request', requestId: await this.createRequest(otherAuthId, message) };
  },
  async createRequest(otherAuthId: string, message: string): Promise<string> {
    const { v2 } = await currentUser();
    const { data, error } = await v2.rpc('create_message_request', { p_recipient_id: otherAuthId, p_introductory_message: message.trim() || undefined });
    if (error) throw error;
    if (typeof data !== 'string') throw new Error('The database did not confirm the message request.');
    return data;
  },
  async requests(): Promise<{ received: ChatRequest[]; sent: ChatRequest[] }> {
    const { user, v2 } = await currentUser();
    const { data, error } = await v2.from('conversation_requests')
      .select('id,requester_id,recipient_id,introductory_message,status,created_at,conversation_id')
      .eq('status', 'pending').or(`requester_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    const rows = (data || []).map((row): ChatRequest => ({
      ...row,
      status: row.status === 'accepted' || row.status === 'declined' || row.status === 'cancelled' ? row.status : 'pending',
    }));
    return { received: rows.filter((row) => row.recipient_id === user.id), sent: rows.filter((row) => row.requester_id === user.id) };
  },
  async pendingRequestWith(otherAuthId: string): Promise<ChatRequest | null> {
    const { user, v2 } = await currentUser();
    const { data, error } = await v2.from('conversation_requests')
      .select('id,requester_id,recipient_id,introductory_message,status,created_at,conversation_id')
      .eq('status', 'pending')
      .or(`and(requester_id.eq.${user.id},recipient_id.eq.${otherAuthId}),and(requester_id.eq.${otherAuthId},recipient_id.eq.${user.id})`)
      .limit(1).maybeSingle();
    if (error) throw error;
    return data ? { ...data, status: 'pending' } : null;
  },

  async acceptedIntroduction(conversationId: string): Promise<string | null> {
    const { user, v2 } = await currentUser();
    await requireMembership(v2, user.id, conversationId);
    const { data, error } = await v2.from('conversation_requests').select('introductory_message')
      .eq('conversation_id', conversationId).eq('status', 'accepted').limit(1).maybeSingle();
    if (error) throw error;
    return data?.introductory_message || null;
  },

  async respond(requestId: string, decision: 'accepted' | 'declined'): Promise<string | null> {
    const { v2 } = await currentUser();
    const { data, error } = await v2.rpc('review_message_request', { p_request_id: requestId, p_accept: decision === 'accepted' });
    if (error) throw error;
    if (decision === 'accepted' && typeof data !== 'string') throw new Error('The request was not accepted by the database. Please refresh and try again.');
    return decision === 'accepted' ? data : null;
  },
  async cancelRequest(requestId: string): Promise<void> {
    const { v2 } = await currentUser();
    const { data, error } = await v2.rpc('cancel_message_request', { p_request_id: requestId });
    if (error) throw error;
    if (data !== true) throw new Error('This message request is no longer pending.');
  },
  async requestPreference(): Promise<boolean> {
    const { v2 } = await currentUser();
    const { data, error } = await v2.rpc('get_chat_request_preference');
    if (error) throw error;
    return data !== false;
  },
  async setRequestPreference(enabled: boolean): Promise<void> {
    const { v2 } = await currentUser();
    const { error } = await v2.rpc('set_chat_request_preference', { p_enabled: enabled });
    if (error) throw error;
  },
  async blockUser(targetUserId: string): Promise<void> {
    const { v2 } = await currentUser();
    const { error } = await v2.rpc('block_user', { p_blocked_id: targetUserId });
    if (error) throw error;
  },
  async reportUser(targetUserId: string, reason: 'spam' | 'harassment' | 'impersonation' | 'inappropriate' | 'other' = 'other'): Promise<void> {
    const { v2 } = await currentUser();
    const { error } = await v2.rpc('submit_report', {
      p_target_type: 'user',
      p_target_id: targetUserId,
      p_reason: reason,
    });
    if (error) throw error;
  },

  async members(conversationId: string): Promise<{ id: string; name: string; avatar: string }[]> {
    const { user, v2 } = await currentUser();
    await requireMembership(v2, user.id, conversationId);
    const [memberResult, convResult] = await Promise.all([
      v2.from('conversation_members').select('user_id').eq('conversation_id', conversationId).limit(100),
      v2.from('conversations').select('kind,conversation_type,direct_member_low,direct_member_high').eq('id', conversationId).maybeSingle(),
    ]);
    if (memberResult.error) throw memberResult.error;
    if (convResult.error) throw convResult.error;
    const isDirect = convResult.data && (convResult.data.conversation_type || convResult.data.kind) === 'direct';
    const directIds = isDirect ? [convResult.data?.direct_member_low, convResult.data?.direct_member_high].filter((value): value is string => Boolean(value)) : [];
    const ids = [...new Set([...(memberResult.data || []).map((row) => row.user_id), ...directIds])];
    const profiles = await v2ProfileDirectoryRepository.byAuthOrProfileIds(ids);
    return ids.map((id) => ({ id, name: displayName(profiles.get(id)), avatar: profiles.get(id)?.avatar_url || '' }));
  },

  async messages(conversationId: string, before?: { createdAt: string; id: string }): Promise<ChatMessage[]> {
    const { user, v2 } = await currentUser();
    await requireMembership(v2, user.id, conversationId);
    let query = v2.from('messages').select('id,conversation_id,sender_id,body,created_at,edited_at,deleted_at')
      .eq('conversation_id', conversationId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50);
    if (before) query = query.or(`created_at.lt.${before.createdAt},and(created_at.eq.${before.createdAt},id.lt.${before.id})`);
    const { data, error } = await query;
    if (error) throw error;
    const rows = [...(data || [])].reverse();
    const actionDb = v2 as unknown as SupabaseClient;
    const messageIds = rows.map((row) => row.id);
    const [profiles, hidden, stars, pins, reactions] = await Promise.all([
      v2ProfileDirectoryRepository.byAuthOrProfileIds([...new Set(rows.map((row) => row.sender_id))]),
      messageIds.length ? actionDb.from('message_user_deletions').select('message_id').eq('user_id', user.id).in('message_id', messageIds) : Promise.resolve({ data: [], error: null }),
      messageIds.length ? actionDb.from('message_stars').select('message_id').eq('user_id', user.id).in('message_id', messageIds) : Promise.resolve({ data: [], error: null }),
      messageIds.length ? actionDb.from('message_pins').select('message_id').in('message_id', messageIds) : Promise.resolve({ data: [], error: null }),
      messageIds.length ? actionDb.from('message_reactions').select('message_id,user_id,reaction').in('message_id', messageIds) : Promise.resolve({ data: [], error: null }),
    ]);
    for (const result of [hidden, stars, pins, reactions]) if (result.error) throw result.error;
    const hiddenIds = new Set((hidden.data || []).map((row: { message_id: string }) => row.message_id));
    const starredIds = new Set((stars.data || []).map((row: { message_id: string }) => row.message_id));
    const pinnedIds = new Set((pins.data || []).map((row: { message_id: string }) => row.message_id));
    const reactionRows = reactions.data || [];
    return rows.map((row) => ({
      id: row.id, conversationId: row.conversation_id, senderId: row.sender_id,
      senderName: displayName(profiles.get(row.sender_id)), senderUsername: profiles.get(row.sender_id)?.username || null, senderAvatar: profiles.get(row.sender_id)?.avatar_url || '',
      text: hiddenIds.has(row.id) ? 'Message deleted for you' : row.deleted_at ? 'This message was deleted' : row.body,
      timestamp: row.created_at, isCurrentUser: row.sender_id === user.id,
      editedAt: row.edited_at || undefined, deletedAt: row.deleted_at || undefined, isDeleted: Boolean(row.deleted_at),
      isStarred: starredIds.has(row.id), isPinned: pinnedIds.has(row.id),
      reactions: summarizeReactions(reactionRows, row.id, user.id),
    })).filter((message) => !hiddenIds.has(message.id));
  },

  async editMessage(messageId: string, body: string): Promise<void> {
    const { v2 } = await currentUser();
    const actionDb = v2 as unknown as SupabaseClient;
    const { data, error } = await actionDb.rpc('edit_message', { p_message_id: messageId, p_body: body.trim() });
    if (error) throw error;
    if (data !== true) throw new Error('This message could not be edited.');
  },
  async deleteMessageForEveryone(messageId: string): Promise<void> {
    const { v2 } = await currentUser();
    const actionDb = v2 as unknown as SupabaseClient;
    const { data, error } = await actionDb.rpc('delete_message_for_everyone', { p_message_id: messageId });
    if (error) throw error;
    if (data !== true) throw new Error('This message could not be deleted for everyone.');
  },
  async deleteMessageForMe(messageId: string): Promise<void> {
    const { v2 } = await currentUser();
    const actionDb = v2 as unknown as SupabaseClient;
    const { data, error } = await actionDb.rpc('delete_message_for_me', { p_message_id: messageId });
    if (error) throw error;
    if (data !== true) throw new Error('This message could not be deleted for you.');
  },
  async toggleMessageStar(messageId: string): Promise<boolean> {
    const { v2 } = await currentUser();
    const actionDb = v2 as unknown as SupabaseClient;
    const { data, error } = await actionDb.rpc('toggle_message_star', { p_message_id: messageId });
    if (error) throw error;
    return data === true;
  },
  async toggleMessagePin(messageId: string): Promise<boolean> {
    const { v2 } = await currentUser();
    const actionDb = v2 as unknown as SupabaseClient;
    const { data, error } = await actionDb.rpc('toggle_message_pin', { p_message_id: messageId });
    if (error) throw error;
    return data === true;
  },
  async toggleMessageReaction(messageId: string, reaction: string): Promise<boolean> {
    const { v2 } = await currentUser();
    const actionDb = v2 as unknown as SupabaseClient;
    const { data, error } = await actionDb.rpc('toggle_message_reaction', { p_message_id: messageId, p_reaction: reaction });
    if (error) throw error;
    return data === true;
  },

  async sendMessage(conversationId: string, body: string, clientMessageId?: string): Promise<{ id: string; timestamp: string }> {
    const { user, v2 } = await currentUser();
    if (!conversationId || conversationId === user.id) throw new Error('Choose a valid conversation.');
    const clean = body.trim();
    if (!clean || clean.length > 4000) throw new Error('Messages must be between 1 and 4000 characters.');
    if (clientMessageId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientMessageId)) throw new Error('Invalid client message ID.');
    await requireMembership(v2, user.id, conversationId);
    const { data, error } = await v2.rpc('send_conversation_message', {
      p_conversation_id: conversationId, p_body: clean, p_client_message_id: clientMessageId,
    });
    if (error) throw error;
    const result = data as { id?: unknown; created_at?: unknown } | null;
    if (typeof result?.id !== 'string' || typeof result.created_at !== 'string') throw new Error('The database did not confirm the message.');
    return { id: result.id, timestamp: result.created_at };
  },
  async markRead(conversationId: string, messageId: string): Promise<void> {
    const { v2 } = await currentUser();
    const { data, error } = await v2.rpc('mark_conversation_read', { p_conversation_id: conversationId, p_message_id: messageId });
    if (error) throw error;
    if (data !== true) throw new Error('This conversation is unavailable to your account.');
  },

  async readReceipts(conversationId: string) {
    const { user, v2 } = await currentUser();
    await requireMembership(v2, user.id, conversationId);
    const { data, error } = await v2.from('conversation_members').select('last_read_at,last_read_message_id')
      .eq('conversation_id', conversationId).neq('user_id', user.id).limit(100);
    if (error) throw error;
    return (data || []).map((row) => ({ at: String(row.last_read_at || ''), id: String(row.last_read_message_id || '') }));
  },

  subscribeInbox(userId: string, refresh: () => void) {
    const db = requireSupabase();
    let active = true;
    let generation = 0;
    let channel: ReturnType<typeof db.channel> | undefined;
    let fallback: ReturnType<typeof setInterval> | undefined;
    const startFallback = () => {
      if (!fallback) fallback = setInterval(() => { if (active) refresh(); }, 15000);
    };
    const stopFallback = () => {
      if (fallback) clearInterval(fallback);
      fallback = undefined;
    };
    const subscribe = async () => {
      const request = ++generation;
      try {
        const { user, v2 } = await currentUser();
        if (user.id !== userId) throw new Error('The active account changed while opening Messages.');
        const { data, error } = await v2.from('conversation_members').select('conversation_id')
          .eq('user_id', userId).limit(200);
        if (error) throw error;
        if (!active || request !== generation) return;
        if (channel) void db.removeChannel(channel);
        let next = db.channel(`chat-inbox:${userId}:${request}`);
        const conversationIds = [...new Set((data || []).map((row) => row.conversation_id))];
        for (const conversationId of conversationIds) {
          next = next.on('postgres_changes', {
            event: 'INSERT', schema: 'studos_v2', table: 'messages', filter: `conversation_id=eq.${conversationId}`,
          }, () => { if (active) refresh(); });
        }
        next = next.on('postgres_changes', {
          event: 'INSERT', schema: 'studos_v2', table: 'conversation_members', filter: `user_id=eq.${userId}`,
        }, () => { if (active) { refresh(); void subscribe(); } });
        channel = next;
        next.subscribe((status, error) => {
          if (!active || request !== generation) return;
          if (status === 'SUBSCRIBED') {
            stopFallback();
            refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            startFallback();
            if (__DEV__) console.warn('[STUDOS chat] Inbox realtime unavailable; using periodic refresh.', error ?? '');
          }
        });
      } catch (cause) {
        if (active && request === generation) {
          startFallback();
          if (__DEV__) console.warn('[STUDOS chat] Could not subscribe to inbox updates; using periodic refresh.', cause);
        }
      }
    };
    void subscribe();
    return () => {
      active = false;
      generation += 1;
      stopFallback();
      if (channel) void db.removeChannel(channel);
    };
  },
  subscribeRequests(userId: string, refresh: () => void) {
    const db = requireSupabase();
    let active = true;
    let fallback: ReturnType<typeof setInterval> | undefined;
    const startFallback = () => { if (!fallback) fallback = setInterval(() => { if (active) refresh(); }, 15000); };
    const stopFallback = () => { if (fallback) clearInterval(fallback); fallback = undefined; };
    const channel = db.channel(`chat-requests:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'studos_v2', table: 'conversation_requests', filter: `recipient_id=eq.${userId}` }, () => { if (active) refresh(); })
      .on('postgres_changes', { event: '*', schema: 'studos_v2', table: 'conversation_requests', filter: `requester_id=eq.${userId}` }, () => { if (active) refresh(); })
      .subscribe((status, error) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') { stopFallback(); refresh(); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { startFallback(); if (__DEV__) console.warn('[STUDOS chat] Request realtime unavailable; using periodic refresh.', error ?? ''); }
      });
    return () => { active = false; stopFallback(); void db.removeChannel(channel); };
  },
  subscribeMessages(conversationId: string, onMessage: () => void, onStatus?: (status: string, error?: Error) => void, onReceipt?: () => void) {
    const db = requireSupabase();
    let active = true;
    let channel: ReturnType<typeof db.channel> | undefined;
    void currentUser().then(async ({ user, v2 }) => {
      if (!conversationId) throw new Error('Choose a valid conversation.');
      await requireMembership(v2, user.id, conversationId);
      if (!active) return;
      channel = db.channel(`chat-thread:${user.id}:${conversationId}`)
        .on('postgres_changes', {
          event: 'INSERT', schema: 'studos_v2', table: 'messages', filter: `conversation_id=eq.${conversationId}`,
        }, () => { if (active) onMessage(); })
        .on('postgres_changes', {
          event: 'UPDATE', schema: 'studos_v2', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}`,
        }, () => { if (active) onReceipt?.(); })
        .on('postgres_changes', {
          // Reactions do not carry conversation_id. Membership/RLS on the
          // underlying message keeps this subscription scoped to accessible data.
          event: '*', schema: 'studos_v2', table: 'message_reactions',
        }, () => { if (active) onMessage(); })
        .subscribe((status, error) => {
          if (active) onStatus?.(status, error ? new Error(error.message) : undefined);
        });
    }).catch((cause) => {
      if (active) onStatus?.('CHANNEL_ERROR', cause instanceof Error ? cause : new Error('Could not subscribe to conversation updates.'));
    });
    return () => {
      active = false;
      if (channel) void db.removeChannel(channel);
    };
  },
};
