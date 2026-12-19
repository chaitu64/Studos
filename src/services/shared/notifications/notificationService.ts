import type { NotificationItem } from '../../../types/index';
import { requireSupabase } from '../supabase';
import { v2ReadRepository } from '../../v2/core/v2ReadRepository';
import { V2_NOTIFICATION_DATABASE_WRITES_APPROVED } from '../../v2/core/v2WriteAuthority';

const typeFor = (value: string): NotificationItem['type'] => {
  if (value === 'team_invitation') return 'team_invite';
  const supported: NotificationItem['type'][] = ['match', 'team_application', 'team_invite', 'message', 'idea_collab', 'content_reaction', 'content_comment', 'comment_reaction', 'collaboration_request', 'deadline', 'achievement'];
  return supported.includes(value as NotificationItem['type']) ? value as NotificationItem['type'] : 'general';
};

function requireReadWriteApproval() {
  if (!V2_NOTIFICATION_DATABASE_WRITES_APPROVED) {
    throw new Error('Notification read-state updates are unavailable until V2 notification ownership policies are verified in a nonproduction environment.');
  }
}
const PAGE_SIZE = 40;

export const notificationService = {
  subscribe(userId: string, refresh: () => void) {
    const db = requireSupabase();
    let active = true;
    let fallback: ReturnType<typeof setInterval> | undefined;
    const startFallback = () => { if (!fallback) fallback = setInterval(() => { if (active) refresh(); }, 15000); };
    const stopFallback = () => { if (fallback) clearInterval(fallback); fallback = undefined; };
    const channel = db.channel(`activity-notifications:${userId}`)
      // The activity view contains contextual actor/content data; realtime is
      // subscribed on its source table because Postgres changes cannot target views.
      .on('postgres_changes', { event: '*', schema: 'studos_v2', table: 'notifications', filter: `recipient_id=eq.${userId}` }, payload => {
        if (active && (payload.new as { event_type?: string } | undefined)?.event_type !== 'message') refresh();
      })
      .subscribe((status, error) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') { stopFallback(); refresh(); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          startFallback();
          if (__DEV__) console.warn('[STUDOS notifications] Realtime unavailable; using periodic refresh.', error);
        }
      });
    return () => { active = false; stopFallback(); void db.removeChannel(channel); };
  },

  async list(offset = 0): Promise<{ items: NotificationItem[]; hasMore: boolean; unreadCount: number }> {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) return { items: [], hasMore: false, unreadCount: 0 };
    const v2 = v2ReadRepository.schema();
    const [notificationRows, preferenceRow, unreadResult] = await Promise.all([
      v2.from('my_activity_notifications')
        .select('id,recipient_id,actor_id,actor_name,actor_avatar_url,event_type,entity_type,entity_id,content_id,title,body,target_path,is_read,created_at')
        .eq('recipient_id', user.id).order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1),
      v2.from('my_profile_preferences').select('preferences').maybeSingle(),
      v2.from('notifications').select('id', { count: 'exact', head: true }).eq('recipient_id', user.id).eq('is_read', false).neq('event_type', 'message'),
    ]);
    if (notificationRows.error) {
      if (__DEV__) console.warn('[STUDOS notifications] Activity feed query failed.', { code: notificationRows.error.code, message: notificationRows.error.message });
      throw notificationRows.error;
    }
    if (preferenceRow.error) throw preferenceRow.error;
    if (unreadResult.error) throw unreadResult.error;
    const count = unreadResult.count;
    const preferences = preferenceRow.data?.preferences as Record<string, unknown> | null;
    if (preferences?.in_app_notifications === false) return { items: [], hasMore: false, unreadCount: 0 };
    const rows = notificationRows.data || [];
    return {
      items: rows.filter(row => row.event_type !== 'message' || preferences?.notify_messages !== false).map(row => ({
        id: row.id || '',
        type: typeFor(row.event_type || ''),
        title: row.actor_name || 'StudOS',
        message: row.body || row.title || '',
        relatedTitle: row.title && row.title !== row.actor_name ? row.title : undefined,
        timestamp: row.created_at || '',
        read: row.is_read === true,
        actionUrl: row.target_path || undefined,
        avatar: row.actor_avatar_url || undefined,
        actorId: row.actor_id || undefined,
        eventType: row.event_type || undefined,
        entityType: row.entity_type || undefined,
        entityId: row.entity_id || undefined,
        contentId: row.content_id || undefined,
      })),
      hasMore: rows.length === PAGE_SIZE,
      unreadCount: count || 0,
    };
  },

  async markRead(id: string) {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to update notifications.');
    requireReadWriteApproval();
    const { data, error } = await v2ReadRepository.schema().from('notifications').update({ is_read: true })
      .eq('id', id).eq('recipient_id', user.id).neq('event_type', 'message').select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Notification is unavailable.');
  },

  async markAllRead() {
    const db = requireSupabase();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to update notifications.');
    requireReadWriteApproval();
    const { error } = await v2ReadRepository.schema().from('notifications').update({ is_read: true })
      .eq('recipient_id', user.id).eq('is_read', false).neq('event_type', 'message');
    if (error) throw error;
  },
};
