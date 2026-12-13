import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { requireSupabase } from '../../services/shared/supabase';
import { v2ReadRepository } from '../../services/v2/core/v2ReadRepository';

/**
 * Handles already-delivered push navigation only. V2 device registration is
 * intentionally absent until an authorized V2 registration contract exists.
 */
export function ChatPush() {
  const { session, profileRouteState } = useAuth();
  const userId = session?.user.id;
  useEffect(() => {
    if (Platform.OS !== 'android' || !userId || profileRouteState !== 'complete') return;
    let active = true;
    const listeners: { remove(): void }[] = [];
    const run = async () => {
      const notifications = await import('expo-notifications');
      if (!active) return;
      let handled = '';
      const open = async (response: import('expo-notifications').NotificationResponse | null) => {
        const notification = response?.notification.request;
        const data = notification?.content.data;
        if (!notification || !data || data.type !== 'chat' || data.recipientId !== userId ||
            typeof data.conversationId !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(data.conversationId) ||
            handled === notification.identifier) return;
        handled = notification.identifier;
        const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
        if (authError || !active || user?.id !== userId) { handled = ''; return; }
        const membership = await v2ReadRepository.schema().from('conversation_members').select('conversation_id')
          .eq('user_id', userId).eq('conversation_id', data.conversationId).maybeSingle();
        if (!active) return;
        if (membership.error) { handled = ''; return; }
        notifications.clearLastNotificationResponse();
        if (membership.data) router.navigate({ pathname: '/chat/[id]', params: { id: data.conversationId } });
      };
      listeners.push(notifications.addNotificationResponseReceivedListener((response) => { void open(response); }));
      void open(notifications.getLastNotificationResponse());
    };
    void run().catch(() => console.warn('[STUDOS chat] Push navigation unavailable'));
    return () => { active = false; listeners.forEach((listener) => listener.remove()); };
  }, [userId, profileRouteState]);
  return null;
}
