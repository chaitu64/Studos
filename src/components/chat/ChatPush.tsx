import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import { router, usePathname } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { requireSupabase } from '../../services/shared/supabase';
import { v2ReadRepository } from '../../services/v2/core/v2ReadRepository';

/**
 * Registers this authenticated device through the session-bound V2 RPC and
 * routes delivered chat pushes only after verifying conversation membership.
 */
export function ChatPush() {
  const { session, profileRouteState } = useAuth();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const userId = session?.user.id;
  useEffect(() => { pathnameRef.current = pathname; }, [pathname]);
  useEffect(() => {
    if (Platform.OS === 'web' || isRunningInExpoGo() || !userId || profileRouteState !== 'complete') return;
    let active = true;
    const listeners: { remove(): void }[] = [];
    const run = async () => {
      const notifications = await import('expo-notifications');
      if (!active) return;
      notifications.setNotificationHandler({ handleNotification: async notification => {
        const data = notification.request.content.data;
        const alreadyViewing = data?.type === 'chat' && typeof data.conversationId === 'string'
          && pathnameRef.current === `/chat/${data.conversationId}`;
        return { shouldShowBanner: !alreadyViewing, shouldShowList: !alreadyViewing,
          shouldPlaySound: !alreadyViewing, shouldSetBadge: false };
      } });
      try {
        const current = await notifications.getPermissionsAsync();
        const permission = current.granted ? current : await notifications.requestPermissionsAsync();
        const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId || process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
        if (permission.granted && projectId) {
          if (Platform.OS === 'android') await notifications.setNotificationChannelAsync('messages', {
            name: 'Messages', importance: notifications.AndroidImportance.DEFAULT,
          });
          const pushToken = await notifications.getExpoPushTokenAsync({ projectId });
          const { error } = await requireSupabase().rpc('register_chat_device', { device_token: pushToken.data });
          if (error) throw error;
        } else if (__DEV__ && permission.granted && !projectId) {
          console.warn('[STUDOS chat] Push registration skipped: EAS projectId is missing.');
        }
      } catch (error) {
        if (__DEV__) console.warn('[STUDOS chat] Device registration failed.', error);
      }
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
