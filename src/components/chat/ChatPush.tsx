import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { requireSupabase } from '../../services/supabase';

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
        const { data: member, error } = await requireSupabase().from('conversation_members').select('conversation_id')
          .eq('user_id', userId).eq('conversation_id', data.conversationId).maybeSingle();
        if (!active) return;
        if (error) { handled = ''; return; }
        notifications.clearLastNotificationResponse();
        if (member) router.navigate({ pathname: '/chat/[id]', params: { id: data.conversationId } });
      };
      listeners.push(notifications.addNotificationResponseReceivedListener((response) => { void open(response); }));
      void open(notifications.getLastNotificationResponse());
      const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
      if (!projectId) return;
      await notifications.setNotificationChannelAsync('messages', { name: 'Messages', importance: notifications.AndroidImportance.HIGH });
      if (!active || !(await import('expo-device')).isDevice) return;
      const permission = await notifications.getPermissionsAsync();
      if (!active || (!permission.granted && !(await notifications.requestPermissionsAsync()).granted)) return;
      const register = async (devicePushToken?: import('expo-notifications').DevicePushToken) => {
        const token = await notifications.getExpoPushTokenAsync({ projectId, devicePushToken });
        if (!active) return;
        const db = requireSupabase();
        const { data } = await db.auth.getSession();
        if (!active || data.session?.user.id !== userId) return;
        const { error } = await db.rpc('register_chat_device', { device_token: token.data });
        if (error) throw error;
      };
      if (!active) return;
      listeners.push(notifications.addPushTokenListener((token) => {
        void register(token).catch(() => console.warn('[STUDOS chat] Device registration unavailable'));
      }));
      await register();
    };
    void run().catch(() => console.warn('[STUDOS chat] Android push unavailable'));
    return () => { active = false; listeners.forEach((listener) => listener.remove()); };
  }, [userId, profileRouteState]);
  return null;
}
