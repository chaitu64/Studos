import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { ReportIssueModal } from '../feedback/ReportIssueModal';
import { safeBack } from '@/navigation/safeBack';

const HEADER_HORIZONTAL_PADDING = Math.max(10, Spacing.screenPadding - 4);

interface HeaderProps {
  showBack?: boolean;
  showSearch?: boolean;
  showChats?: boolean;
  searchPosition?: 'left' | 'right';
  brandAlignment?: 'center' | 'left';
  title?: string;
  subtitle?: string;
  hideGreeting?: boolean;
  onSearchPress?: () => void;
  onTeammatesPress?: () => void;
  onServicesPress?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  showBack = false,
  showSearch = true,
  showChats = true,
  searchPosition = 'left',
  brandAlignment = 'center',
  title,
  subtitle,
  hideGreeting,
  onSearchPress,
  onTeammatesPress,
  onServicesPress,
}) => {
  const { user, conversations, unreadNotifsCount } = useApp();
  const { width: windowWidth } = useWindowDimensions();
  const [brandWidth, setBrandWidth] = useState(130);
  const [reportIssueOpen, setReportIssueOpen] = useState(false);

  const unread = conversations.reduce((sum, chat) => sum + (chat.unreadCount ?? 0), 0);
  const actionCount = (showBack ? 1 : 0) + (showSearch ? 1 : 0) + (showChats ? 1 : 0) + (onTeammatesPress ? 1 : 0) + (onServicesPress ? 1 : 0) + 1 + (brandAlignment === 'left' ? 1 : 0);
  const actionGap = 4;
  const contentWidth = Math.min(windowWidth, 680) - HEADER_HORIZONTAL_PADDING * 2;
  const availableActionWidth = (contentWidth - brandWidth) / 2 - 8;
  const actionButtonWidth = searchPosition === 'right'
    ? Math.min(44, Math.max(36, Math.floor((availableActionWidth - actionGap * (actionCount - 1)) / actionCount)))
    : 44;
  const actionButtonStyle = searchPosition === 'right' ? { width: actionButtonWidth } : undefined;
  const actionHitSlop = actionButtonWidth < 44
    ? { top: 0, right: Math.ceil((44 - actionButtonWidth) / 2), bottom: 0, left: Math.ceil((44 - actionButtonWidth) / 2) }
    : undefined;
  const iconButtonStateStyle = (state: { pressed: boolean }) => {
    const hovered = 'hovered' in state ? Boolean((state as { hovered?: boolean }).hovered) : false;
    return [styles.iconBtn, Platform.OS === 'web' && styles.iconBtnWeb, hovered && styles.iconBtnHover, state.pressed && styles.iconBtnPressed];
  };
  const searchAction = showSearch ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Search"
      style={(state) => [...iconButtonStateStyle(state), searchPosition === 'right' && actionButtonStyle]}
      hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
      onPress={onSearchPress || (() => router.push('/search' as any))}
    >
      <Ionicons name="search-outline" size={22} color={Colors.textSecondary} />
    </Pressable>
  ) : null;
  const backAction = showBack ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go back"
      style={(state) => [...iconButtonStateStyle(state), searchPosition === 'right' && actionButtonStyle]}
      hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
      onPress={() => safeBack()}
    >
      <Ionicons name="arrow-back" size={22} color={Colors.textSecondary} />
    </Pressable>
  ) : null;
  const reportIssueAction = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Report an issue"
      accessibilityHint="Opens the issue report form"
      style={(state) => [...iconButtonStateStyle(state), brandAlignment === 'left' && styles.reportIssueRight, brandAlignment === 'left' && actionButtonStyle]}
      hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
      onPress={() => setReportIssueOpen(true)}
    >
      <Ionicons name="flag-outline" size={22} color={Colors.textSecondary} />
    </Pressable>
  );

  return (
    <>
    <View style={[styles.container, hideGreeting && styles.containerCompact]}>
      <View style={styles.headerInner}>
      <View style={[styles.topBar, hideGreeting && styles.topBarCompact]}>
        <View style={styles.actionsLeft}>
          {showBack ? backAction : (
            <>
              {brandAlignment === 'center' ? reportIssueAction : null}
              {searchPosition === 'left' ? searchAction : null}
            </>
          )}
        </View>

        <View pointerEvents="box-none" style={[styles.brandOverlay, brandAlignment === 'left' && styles.brandOverlayLeft]}>
          <Pressable
            style={({ pressed }) => [styles.brandContainer, pressed && { opacity: 0.8 }]}
            onPress={() => router.push('/(tabs)')}
            onLayout={(event) => setBrandWidth(event.nativeEvent.layout.width)}
          >
            <BrandWordmark size="md" />
          </Pressable>
        </View>

        <View style={[styles.actionsRight, searchPosition === 'right' && styles.actionsRightSpaced]}>
          {searchPosition === 'right' ? searchAction : null}
          {onTeammatesPress ? <Pressable accessibilityRole="button" accessibilityLabel="Open Teammates" style={(state) => [...iconButtonStateStyle(state), actionButtonStyle]} hitSlop={searchPosition === 'right' ? actionHitSlop : undefined} onPress={onTeammatesPress}><Ionicons name="people-outline" size={21} color={Colors.textSecondary}/></Pressable> : null}
          {onServicesPress ? <Pressable accessibilityRole="button" accessibilityLabel="Open student services" style={(state) => [...iconButtonStateStyle(state), actionButtonStyle]} hitSlop={searchPosition === 'right' ? actionHitSlop : undefined} onPress={onServicesPress}><Ionicons name="briefcase-outline" size={21} color={Colors.textSecondary}/></Pressable> : null}
          {showChats ? <Pressable
            accessibilityRole="button"
            accessibilityLabel={unread ? `Chats, ${unread} unread messages` : 'Chats'}
            style={(state) => [...iconButtonStateStyle(state), actionButtonStyle]}
            hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
            onPress={() => router.push('/messages' as never)}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={Colors.textSecondary} />
            {unread > 0 ? <View style={styles.notifBadge}><Text style={styles.notifBadgeText}>{unread}</Text></View> : null}
          </Pressable> : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={(state) => [...iconButtonStateStyle(state), actionButtonStyle]}
            hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
            onPress={() => router.push('/notifications' as any)}
          >
            <Ionicons name="notifications-outline" size={22} color={Colors.textSecondary} />
            {unreadNotifsCount > 0 ? (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unreadNotifsCount}</Text>
              </View>
            ) : null}
          </Pressable>
          {brandAlignment === 'left' ? reportIssueAction : null}

        </View>
      </View>

      {/* Greeting or Title section */}
      {hideGreeting ? null : title ? (
        <View style={styles.titleSection}>
          <Text style={styles.pageTitle}>{title}</Text>
          {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
        </View>
      ) : (
        <View style={styles.greetingSection}>
          <Text style={styles.greetingGreeting}>Welcome back, {user?.name ? user.name.split(' ')[0] : 'Student'}</Text>
          <Text style={styles.greetingMission}>Build something that matters today.</Text>
        </View>
      )}
      </View>
    </View>
    <ReportIssueModal visible={reportIssueOpen} onClose={() => setReportIssueOpen(false)} />
    </>
  );
};

/** Compact shared header for pushed detail routes. The Home Header remains unchanged. */
export function DetailHeader({ title, rightAccessory }: { title: string; rightAccessory?: React.ReactNode }) {
  return (
    <View style={detailStyles.container}>
      <View style={detailStyles.inner}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => safeBack()} style={detailStyles.back}>
          <Ionicons name="arrow-back" size={21} color={Colors.textPrimary} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={detailStyles.title}>{title}</Text>
        <View style={detailStyles.actions}>{rightAccessory || <View style={detailStyles.placeholder} />}</View>
      </View>
    </View>
  );
}

const detailStyles = StyleSheet.create({
  container: { minHeight: 53, paddingHorizontal: HEADER_HORIZONTAL_PADDING, backgroundColor: Colors.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  inner: { width: '100%', maxWidth: 680, minHeight: 52, alignSelf: 'center', flexDirection: 'row', alignItems: 'center' },
  back: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { flex: 1, fontSize: Typography.body, fontWeight: Typography.semiBold, color: Colors.textPrimary },
  actions: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  placeholder: { width: 44, height: 44 },
});

const styles = StyleSheet.create({
  container: {
    flexShrink: 0,
    paddingHorizontal: HEADER_HORIZONTAL_PADDING,
    paddingTop: 2,
    paddingBottom: 5,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  containerCompact: { paddingTop: 3, paddingBottom: 4 },
  headerInner: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  topBar: {
    minHeight: 44,
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  topBarCompact: { marginBottom: 0 },
  brandOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', zIndex: 0 },
  brandOverlayLeft: { alignItems: 'flex-start', paddingLeft: 2 },
  actionsLeft: { flexDirection: 'row', alignItems: 'center', gap: 4, zIndex: 1 },
  reportIssueRight: { marginTop: 8 },
  brandContainer: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 4,
  },
  actionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    zIndex: 1,
  },
  actionsRightSpaced: { gap: 4 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    position: 'relative',
  },
  iconBtnWeb: { transitionProperty: 'background-color, border-color, transform', transitionDuration: '120ms', cursor: 'pointer' } as any,
  iconBtnHover: { backgroundColor: Colors.surfaceElevated, borderColor: Colors.border },
  iconBtnPressed: { transform: [{ scale: 0.94 }] },
  notifBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: Colors.primary,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  titleSection: {
    marginTop: 4,
    marginBottom: 6,
  },
  pageTitle: {
    fontSize: Typography.title2,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
  },
  pageSubtitle: {
    fontSize: Typography.subhead,
    color: Colors.textMuted,
    marginTop: 2,
  },
  greetingSection: {
    marginBottom: 4,
  },
  greetingGreeting: {
    fontSize: Typography.title3,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
  },
  greetingMission: {
    fontSize: Typography.subhead,
    color: Colors.textMuted,
    marginTop: 2,
  },
});
