import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { safeBack } from '@/navigation/safeBack';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useApp } from '@/context/AppContext';
import type { NotificationItem } from '@/types/index';
import { formatNotificationTimestamp } from '@/utils/notificationTime';

type Filter = 'all' | 'unread';
const groupName = (timestamp: string) => {
  const date = new Date(timestamp); const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dateDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.floor((day.getTime() - dateDay.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return 'This Week';
  return 'Earlier';
};

export default function NotificationsScreen() {
  const { notifications, notificationsLoading, notificationsError, isLoading, refreshNotifications,
    loadMoreNotifications, hasMoreNotifications, unreadNotifsCount, markNotificationRead, markAllNotificationsRead } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const unread = unreadNotifsCount > 0;
  const visible = filter === 'unread' ? notifications.filter(item => !item.read) : notifications;
  const groups = useMemo(() => {
    const names = ['Today', 'Yesterday', 'This Week', 'Earlier'];
    return names.map(name => ({ name, rows: visible.filter(item => groupName(item.timestamp) === name) })).filter(group => group.rows.length);
  }, [visible]);
  useEffect(() => {
    if (filter !== 'unread' || visible.length || !hasMoreNotifications || notificationsLoading) return;
    void loadMoreNotifications();
  }, [filter, hasMoreNotifications, loadMoreNotifications, notificationsLoading, visible.length]);

  const open = async (item: NotificationItem) => {
    try {
      if (!item.read) await markNotificationRead(item.id);
      const target = item.actionUrl;
      const path = target || '';
      const validPath = path === '/messages' || path === '/notifications'
        || /^\/chat\/[0-9a-f-]{36}$/i.test(path) || /^\/v2-content\/[0-9a-f-]{36}$/i.test(path)
        || /^\/service\/[0-9a-f-]{36}$/i.test(path) || /^\/student\/(real|demo)\/[0-9a-f-]{36}$/i.test(path)
        || /^\/team-opening\/[0-9a-f-]{36}$/i.test(path) || /^\/teams\/[0-9a-f-]{36}$/i.test(path)
        || path === '/teams/mine' || path === '/profile/follow-requests';
      if (validPath) {
        router.push(path as never);
      } else if (/team.*invitation|invitation.*team/i.test(item.entityType || item.eventType || '')) {
        router.push('/teams/mine' as never);
      } else if (/service/i.test(item.entityType || '') && item.contentId && /^[0-9a-f-]{36}$/i.test(item.contentId)) {
        router.push({ pathname: '/service/[id]', params: { id: item.contentId, source: 'v2' } } as never);
      } else if (item.contentId && /^[0-9a-f-]{36}$/i.test(item.contentId)) {
        router.push({ pathname: '/v2-content/[id]', params: { id: item.contentId } } as never);
      } else if (item.actorId) {
        router.push({ pathname: '/student/[type]/[id]', params: { type: 'real', id: item.actorId } } as never);
      } else {
        Alert.alert('Content unavailable', 'This notification’s destination is no longer available.');
      }
    } catch {
      Alert.alert('Could not open notification', 'Please try again.');
    }
  };
  const markAll = async () => {
    if (!unread || markingAll) return;
    setMarkingAll(true);
    try { await markAllNotificationsRead(); }
    catch { Alert.alert('Could not update notifications', 'Please try again.'); }
    finally { setMarkingAll(false); }
  };
  const iconFor = (type?: string) => {
    if (/follow/i.test(type || '')) return 'person-add-outline';
    if (/comment/i.test(type || '')) return 'chatbubble-outline';
    if (/like|reaction|spark|upvote/i.test(type || '')) return 'heart-outline';
    if (/service/i.test(type || '')) return 'briefcase-outline';
    if (/team|role|invitation/i.test(type || '')) return 'people-outline';
    if (/problem/i.test(type || '')) return 'construct-outline';
    if (/idea|collab/i.test(type || '')) return 'bulb-outline';
    return 'notifications-outline';
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
    <View style={styles.content}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => safeBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Notifications</Text>
        {unread ? <Pressable accessibilityRole="button" disabled={markingAll} onPress={() => void markAll()}>
          <Text style={styles.markAll}>{markingAll ? 'Saving…' : 'Mark all read'}</Text>
        </Pressable> : <View style={styles.headerSpacer} />}
      </View>
      <View style={styles.filters}>
        {(['all', 'unread'] as Filter[]).map(value => <Pressable key={value} accessibilityRole="button"
          accessibilityState={{ selected: filter === value }} onPress={() => setFilter(value)}
          style={[styles.filter, filter === value && styles.filterActive]}>
          <Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{value === 'all' ? 'All' : 'Unread'}</Text>
        </Pressable>)}
      </View>
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={notificationsLoading && notifications.length > 0} onRefresh={() => void refreshNotifications()} tintColor={Colors.primary} />}
        onScroll={({ nativeEvent }) => {
          const nearEnd = nativeEvent.layoutMeasurement.height + nativeEvent.contentOffset.y >= nativeEvent.contentSize.height - 180;
          if (nearEnd && hasMoreNotifications && !loadingMore && !notificationsLoading) {
            setLoadingMore(true); void loadMoreNotifications().finally(() => setLoadingMore(false));
          }
        }} scrollEventThrottle={300}>
        {notificationsError ? <View style={styles.state}>
          <Text accessibilityRole="alert" style={styles.error}>Couldn’t load notifications. Please try again.</Text>
          <Button title="Retry" variant="outline" size="sm" onPress={() => void refreshNotifications()} />
        </View> : notificationsLoading && !notifications.length || isLoading ? <View style={styles.state}><Text style={styles.secondary}>Loading notifications…</Text></View>
          : groups.length ? groups.map(group => <View key={group.name}>
            <Text style={styles.groupTitle}>{group.name}</Text>
            {group.rows.map(item => <Pressable key={item.id} accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${item.message}. ${item.read ? 'Read' : 'Unread'}`}
              onPress={() => void open(item)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
              <View style={styles.avatarSlot}>
                <Avatar uri={item.avatar} name={item.title} size={42} />
                <View style={styles.contextIcon}><Ionicons name={iconFor(item.eventType) as never} size={11} color={Colors.textPrimary} /></View>
              </View>
              <View style={styles.copy}>
                <Text style={[styles.sender, !item.read && styles.senderUnread]} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.message}>{item.message}</Text>
                {item.relatedTitle ? <Text style={styles.relatedTitle} numberOfLines={1}>{item.relatedTitle}</Text> : null}
                <Text style={styles.time}>{formatNotificationTimestamp(item.timestamp)}</Text>
              </View>
              {!item.read ? <View accessibilityLabel="Unread" style={styles.dot} /> : null}
            </Pressable>)}
          </View>) : <View style={styles.state}>
            <Ionicons name="notifications-outline" size={28} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>{filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}</Text>
            <Text style={styles.secondary}>{filter === 'unread' ? 'You have read everything in this feed.' : 'Updates will appear here when students interact with you.'}</Text>
          </View>}
        {loadingMore ? <Text style={styles.loadMore}>Loading more…</Text> : null}
      </ScrollView>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { flex: 1, width: '100%', maxWidth: 840, alignSelf: 'center' },
  header: { minHeight: 58, paddingHorizontal: Spacing.lg, flexDirection: 'row', alignItems: 'center', gap: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  back: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: Typography.bold },
  headerSpacer: { width: 30 }, markAll: { color: Colors.primary, fontSize: Typography.caption, fontWeight: Typography.semiBold },
  filters: { flexDirection: 'row', gap: 10, paddingHorizontal: Spacing.lg, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  filter: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, backgroundColor: Colors.surface }, filterActive: { backgroundColor: Colors.primarySubtle },
  filterText: { color: Colors.textSecondary, fontSize: Typography.footnote }, filterTextActive: { color: Colors.primary, fontWeight: Typography.semiBold },
  list: { flex: 1 }, listContent: { paddingHorizontal: Spacing.lg, paddingBottom: 30 }, groupTitle: { marginTop: 17, marginBottom: 4, color: Colors.textMuted, fontSize: Typography.caption, fontWeight: Typography.semiBold },
  row: { minHeight: 73, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.border }, rowPressed: { opacity: 0.75 },
  avatarSlot: { width: 44, height: 44 }, contextIcon: { position: 'absolute', right: -1, bottom: -1, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primary, borderWidth: 2, borderColor: Colors.background },
  copy: { flex: 1, minWidth: 0 }, sender: { color: Colors.textPrimary, fontSize: Typography.footnote, fontWeight: Typography.regular }, senderUnread: { fontWeight: Typography.bold }, message: { marginTop: 2, color: Colors.textSecondary, fontSize: Typography.caption, lineHeight: 17 },
  relatedTitle: { marginTop: 3, color: Colors.textPrimary, fontSize: Typography.caption, fontWeight: Typography.medium }, time: { marginTop: 4, color: Colors.textMuted, fontSize: 10 }, dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.primary }, state: { flex: 1, minHeight: 220, justifyContent: 'center', alignItems: 'center', gap: 11, padding: 24 }, error: { color: Colors.error, textAlign: 'center', fontSize: Typography.footnote }, emptyTitle: { color: Colors.textPrimary, fontSize: Typography.body, fontWeight: Typography.semiBold }, secondary: { color: Colors.textMuted, textAlign: 'center', fontSize: Typography.footnote }, loadMore: { padding: 14, color: Colors.textMuted, textAlign: 'center', fontSize: Typography.caption },
});
