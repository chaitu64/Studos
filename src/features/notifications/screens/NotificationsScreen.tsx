import React, { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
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
import { appAlert } from '@/utils/appAlert';

export default function NotificationsScreen() {
  const {
    notifications,
    notificationsLoading,
    notificationsError,
    isLoading,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();
  const [markAllLoading, setMarkAllLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [focusedNotificationId, setFocusedNotificationId] = useState<string | null>(null);
  const [backHovered, setBackHovered] = useState(false);
  const [backFocused, setBackFocused] = useState(false);
  const markAllInFlight = useRef(false);
  const hasUnreadNotifications = notifications.some((item) => !item.read);

  const openAllowedTarget = (target?: string) => {
    if (!target || !target.startsWith('/') || target.startsWith('//') || target.includes('..')) return;
    const normalized = target === '/(tabs)/index' ? '/(tabs)' : target.replace(/^\/\(tabs\)\/index(?=$|\?)/, '/(tabs)');
    const allowed = normalized === '/messages' || normalized === '/notifications' || normalized === '/search' || normalized === '/(tabs)'
      || normalized === '/open-to-teams' || normalized === '/chat-rooms' || normalized === '/teams/mine'
      || normalized === '/profile/connections' || normalized === '/profile/follow-requests'
      || /^\/\(tabs\)\/(study|explore|swipe|profile|toolkit)$/.test(normalized)
      || /^\/(chat|ideahub|problem|help|teams|post|opportunities|service|team-opening|v2-content|toolkit|academic-library|resource)\/[0-9a-zA-Z_-]{4,}$/i.test(normalized)
      || /^\/community\/(problem|help)\/[0-9a-zA-Z_-]{4,}$/i.test(normalized)
      || /^\/student\/(real|demo)\/[0-9a-zA-Z_-]{2,}$/i.test(normalized)
      || /^\/chat\/room\/[0-9a-zA-Z_-]{4,}$/i.test(normalized)
      || /^\/academic-library\/viewer\/[0-9a-zA-Z_-]{4,}$/i.test(normalized);
    if (allowed) router.push(normalized as never);
  };

  const handleNotificationPress = async (item: NotificationItem) => {
    try {
      if (!item.read) await markNotificationRead(item.id);
      openAllowedTarget(item.actionUrl);
    } catch (cause) {
      appAlert('Could not update notification', cause instanceof Error ? cause.message : 'Please try again.');
    }
  };

  const handleMarkAll = async () => {
    if (!hasUnreadNotifications || markAllInFlight.current) return;
    markAllInFlight.current = true;
    setActionFeedback(null);
    setMarkAllLoading(true);
    try {
      await markAllNotificationsRead();
      setActionFeedback({ kind: 'success', message: 'All notifications marked as read.' });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Please try again.';
      setActionFeedback({ kind: 'error', message: `Could not mark notifications as read. ${message}` });
    } finally {
      markAllInFlight.current = false;
      setMarkAllLoading(false);
    }
  };

  const getIconForType = (type: NotificationItem['type']) => {
    switch (type) {
      case 'message':
        return <Ionicons name="chatbubble-ellipses-outline" size={20} color={Colors.textPrimary} />;
      case 'match':
        return <Ionicons name="flash-outline" size={20} color={Colors.primary} />;
      case 'team_application':
        return <Ionicons name="people-outline" size={20} color={Colors.textPrimary} />;
      case 'team_invite':
        return <Ionicons name="person-add-outline" size={20} color={Colors.textPrimary} />;
      case 'idea_collab':
        return <Ionicons name="bulb-outline" size={20} color={Colors.primary} />;
      case 'deadline':
        return <Ionicons name="time-outline" size={20} color={Colors.textSecondary} />;
      case 'achievement':
        return <Ionicons name="trophy-outline" size={20} color={Colors.textPrimary} />;
      default:
        return <Ionicons name="notifications-outline" size={20} color={Colors.textSecondary} />;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <View style={styles.headerTopRow}>
              <View style={styles.headerHeading}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                  hitSlop={4}
                  onHoverIn={() => setBackHovered(true)}
                  onHoverOut={() => setBackHovered(false)}
                  onFocus={() => setBackFocused(true)}
                  onBlur={() => setBackFocused(false)}
                  onPress={() => safeBack()}
                  style={({ pressed }) => [
                    styles.backButton,
                    (backHovered || backFocused) && styles.backButtonHighlighted,
                    pressed && styles.backButtonPressed,
                  ]}
                >
                  <Ionicons name="arrow-back" size={21} color={Colors.textPrimary} />
                </Pressable>
                <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>Activity</Text>
              </View>
              {hasUnreadNotifications ? (
                <Button
                  accessibilityLabel="Mark all notifications as read"
                  title="Mark all as read"
                  variant="outline"
                  size="sm"
                  icon={<Ionicons name="checkmark-done-outline" size={17} color={Colors.primary} />}
                  style={styles.markAllButton}
                  textStyle={styles.markAllButtonText}
                  loading={markAllLoading}
                  disabled={markAllLoading}
                  onPress={() => { void handleMarkAll(); }}
                />
              ) : null}
            </View>
            <Text style={styles.subtitle}>Your notifications and updates.</Text>
          </View>
        </View>

        {actionFeedback ? (
          <Text
            accessibilityLiveRegion="polite"
            accessibilityRole={actionFeedback.kind === 'error' ? 'alert' : 'text'}
            style={actionFeedback.kind === 'error' ? styles.feedbackError : styles.feedbackSuccess}
          >
            {actionFeedback.message}
          </Text>
        ) : null}

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
        >
          {notificationsError ? (
            <View style={styles.errorState}>
              <Text accessibilityRole="alert" style={styles.errorText}>
                  Notifications could not be loaded. {notificationsError}
              </Text>
              <Button
                title="Retry"
                variant="outline"
                size="sm"
                onPress={() => { void refreshNotifications(); }}
              />
            </View>
          ) : notificationsLoading || isLoading ? (
            <View accessibilityLabel="Loading notifications" accessibilityRole="progressbar">
              {[0, 1, 2].map((row) => (
                <View key={row} style={styles.skeletonRow} accessible={false}>
                  <View style={styles.skeletonIcon} />
                  <View style={styles.skeletonCopy}>
                    <View style={[styles.skeletonLine, styles.skeletonTitle]} />
                    <View style={[styles.skeletonLine, styles.skeletonMessage]} />
                    <View style={[styles.skeletonLine, styles.skeletonTime]} />
                  </View>
                </View>
              ))}
            </View>
          ) : notifications.length > 0 ? (
            <>
              {!hasUnreadNotifications ? (
                <View style={styles.allReadMessage}>
                  <Ionicons name="checkmark-circle-outline" size={17} color={Colors.success} />
                  <Text style={styles.allReadText}>You&apos;re all caught up.</Text>
                </View>
              ) : null}
              {notifications.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title}${item.isDemo ? ', Demo' : ''}. ${item.message} ${item.read ? 'Read' : 'Unread'}; ${formatNotificationTimestamp(item.timestamp)}`}
                  accessibilityHint={item.read ? 'Opens this notification.' : 'Marks this notification as read and opens it.'}
                  activeOpacity={0.76}
                  style={[
                    styles.notificationRow,
                    focusedNotificationId === item.id && styles.notificationFocused,
                  ]}
                  onFocus={() => setFocusedNotificationId(item.id)}
                  onBlur={() => setFocusedNotificationId(null)}
                  onPress={() => { void handleNotificationPress(item); }}
                >
                  <View style={styles.iconSlot}>
                    {item.avatar
                      ? <Avatar uri={item.avatar} name={item.title} size={40} />
                      : getIconForType(item.type)}
                  </View>

                  <View style={styles.notificationCopy}>
                    <Text style={[styles.notificationTitle, !item.read && styles.notificationTitleUnread]}>
                      {item.title}{item.isDemo ? ' · Demo' : ''}
                    </Text>
                    <Text style={styles.notificationMessage}>{item.message}</Text>
                    <Text style={styles.notificationTime}>{formatNotificationTimestamp(item.timestamp)}</Text>
                  </View>

                  {!item.read ? <View accessibilityLabel="Unread" style={styles.unreadDot} /> : null}
                </TouchableOpacity>
              ))}
            </>
          ) : (
            <View style={styles.emptyState}>
              <View style={styles.emptyIcon}>
                <Ionicons name="notifications-outline" size={23} color={Colors.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>Nothing here yet.</Text>
              <Text style={styles.emptyDescription}>
                New notifications will appear here when something happens.
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
  },
  header: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xxl,
    paddingBottom: Spacing.lg,
  },
  headerCopy: {
    width: '100%',
    minWidth: 0,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
    rowGap: Spacing.sm,
  },
  headerHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexShrink: 0,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  backButtonHighlighted: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surfaceHighlight,
  },
  backButtonPressed: {
    opacity: 0.76,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: Typography.title2,
    lineHeight: 29,
    fontWeight: Typography.bold,
    flexShrink: 1,
  },
  subtitle: {
    color: Colors.textMuted,
    fontSize: Typography.footnote,
    lineHeight: 19,
    marginTop: 2,
  },
  markAllButton: {
    minHeight: 44,
    flexShrink: 0,
    marginLeft: 'auto',
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  markAllButtonText: {
    fontSize: Typography.caption,
    color: Colors.textPrimary,
  },
  feedbackSuccess: {
    color: Colors.success,
    fontSize: Typography.caption,
    lineHeight: 18,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.sm,
  },
  feedbackError: {
    color: Colors.error,
    fontSize: Typography.caption,
    lineHeight: 18,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.sm,
  },
  list: {
    flex: 1,
    width: '100%',
  },
  listContainer: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingVertical: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  notificationFocused: {
    backgroundColor: Colors.surfaceHighlight,
  },
  allReadMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  allReadText: {
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
  },
  iconSlot: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationCopy: {
    flex: 1,
    minWidth: 0,
  },
  notificationTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.subhead,
    lineHeight: 20,
    fontWeight: Typography.regular,
  },
  notificationTitleUnread: {
    fontWeight: Typography.semiBold,
  },
  notificationMessage: {
    maxWidth: 680,
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
    lineHeight: 20,
    marginTop: 3,
  },
  notificationTime: {
    color: Colors.textMuted,
    fontSize: Typography.caption,
    lineHeight: 18,
    marginTop: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
    marginTop: 6,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingVertical: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  skeletonIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.skeleton,
  },
  skeletonCopy: {
    flex: 1,
    gap: 8,
    paddingTop: 2,
  },
  skeletonLine: {
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.skeleton,
  },
  skeletonTitle: {
    width: '38%',
  },
  skeletonMessage: {
    width: '82%',
  },
  skeletonTime: {
    width: '24%',
  },
  errorState: {
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingTop: Spacing.xxl,
  },
  errorText: {
    color: Colors.error,
    fontSize: Typography.body,
    lineHeight: 22,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 220,
    paddingHorizontal: Spacing.xl,
  },
  emptyIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.headline,
    lineHeight: 23,
    fontWeight: Typography.semiBold,
  },
  emptyDescription: {
    maxWidth: 300,
    color: Colors.textMuted,
    fontSize: Typography.footnote,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 5,
  },
});
