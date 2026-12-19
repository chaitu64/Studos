import type { NotificationItem } from '../../../types/index';
import { requireSupabase } from '../supabase';
import { v2ReadRepository } from '../../v2/core/v2ReadRepository';
import { V2_NOTIFICATION_DATABASE_WRITES_APPROVED } from '../../v2/core/v2WriteAuthority';

const typeFor = (value: string): NotificationItem['type'] => {
  const supported: NotificationItem['type'][] = ['match', 'team_application', 'team_invite', 'message', 'idea_collab', 'content_reaction', 'content_comment', 'comment_reaction', 'collaboration_request', 'deadline', 'achievement'];
  return supported.includes(value as NotificationItem['type']) ? value as NotificationItem['type'] : 'general';
};

function requireReadWriteApproval() {
  if (!V2_NOTIFICATION_DATABASE_WRITES_APPROVED) {
    throw new Error('Notification read-state updates are unavailable until V2 notification ownership policies are verified in a nonproduction environment.');
  }
}

export const notificationService = {
  subscribe(userId: string, refresh: () => void) {
    const db = requireSupabase();
    let active = true;
    let fallback: ReturnType<typeof setInterval> | undefined;
    const startFallback = () => { if (!fallback) fallback = setInterval(() => { if (active) refresh(); }, 15000); };
    const stopFallback = () => { if (fallback) clearInterval(fallback); fallback = undefined; };
    const channel = db.channel(`notifications:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'studos_v2', table: 'notifications', filter: `recipient_id=eq.${userId}` }, () => { if (active) refresh(); })
      .subscribe((status, error) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') { stopFallback(); refresh(); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { startFallback(); if (__DEV__) console.warn('[STUDOS notifications] Realtime unavailable; using periodic refresh.', error); }
      });
    return () => { active = false; stopFallback(); void db.removeChannel(channel); };
  },

  async list(): Promise<NotificationItem[]> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) return [];
    const v2 = v2ReadRepository.schema();
    const [notificationRows, preferenceRow] = await Promise.all([
      v2.from('notifications').select('id,recipient_id,event_type,title,body,target_path,is_read,created_at')
        .eq('recipient_id', user.id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100),
      v2.from('my_profile_preferences').select('preferences').maybeSingle(),
    ]);
    const { data, error } = notificationRows;
    if (error) {
      if (__DEV__) console.warn('[Supabase query failed]', { feature: 'load notifications', schema: 'studos_v2', relation: 'notifications', code: error.code, message: error.message });
      throw error;
    }
    if (preferenceRow.error) throw preferenceRow.error;
    const preferences = preferenceRow.data?.preferences as Record<string, unknown> | null;
    if (preferences?.in_app_notifications === false) return [];
    return (data || []).filter(row => row.event_type !== 'message' || preferences?.notify_messages !== false).map((row) => ({
      id: row.id, type: typeFor(row.event_type), title: row.title, message: row.body,
      timestamp: row.created_at, read: row.is_read, actionUrl: row.target_path || undefined,
    }));
  },

  async markRead(id: string) {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to update notifications.');
    requireReadWriteApproval();
    const { data, error } = await v2ReadRepository.schema().from('notifications').update({ is_read: true })
      .eq('id', id).eq('recipient_id', user.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('The notification was not found or is not available to this account.');
  },

  async markAllRead() {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to update notifications.');
    requireReadWriteApproval();
    const { error } = await v2ReadRepository.schema().from('notifications').update({ is_read: true })
      .eq('recipient_id', user.id).eq('is_read', false);
    if (error) throw error;
  },
};
