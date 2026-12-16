import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { ReportIssueModal } from '../feedback/ReportIssueModal';

const HEADER_HORIZONTAL_PADDING = Math.max(10, Spacing.screenPadding - 4);

interface HeaderProps {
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
  const actionCount = (showSearch ? 1 : 0) + (showChats ? 1 : 0) + (onTeammatesPress ? 1 : 0) + (onServicesPress ? 1 : 0) + 1 + (brandAlignment === 'left' ? 1 : 0);
  const actionGap = 4;
  const contentWidth = windowWidth - HEADER_HORIZONTAL_PADDING * 2;
  const availableActionWidth = (contentWidth - brandWidth) / 2 - 8;
  const actionButtonWidth = searchPosition === 'right'
    ? Math.min(44, Math.max(36, Math.floor((availableActionWidth - actionGap * (actionCount - 1)) / actionCount)))
    : 44;
  const actionButtonStyle = searchPosition === 'right' ? { width: actionButtonWidth } : undefined;
  const actionHitSlop = actionButtonWidth < 44
    ? { top: 0, right: Math.ceil((44 - actionButtonWidth) / 2), bottom: 0, left: Math.ceil((44 - actionButtonWidth) / 2) }
    : undefined;
  const searchAction = showSearch ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Search"
      style={[styles.iconBtn, searchPosition === 'right' && actionButtonStyle]}
      hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
      onPress={onSearchPress || (() => router.push('/search' as any))}
    >
      <Ionicons name="search-outline" size={22} color={Colors.textSecondary} />
    </TouchableOpacity>
  ) : null;
  const reportIssueAction = (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Report an issue"
      accessibilityHint="Opens the issue report form"
      style={[styles.iconBtn, brandAlignment === 'left' && styles.reportIssueRight, brandAlignment === 'left' && actionButtonStyle]}
      hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
      onPress={() => setReportIssueOpen(true)}
    >
      <Ionicons name="flag-outline" size={22} color={Colors.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <>
    <View style={[styles.container, hideGreeting && styles.containerCompact]}>
      <View style={[styles.topBar, hideGreeting && styles.topBarCompact]}>
        <View style={styles.actionsLeft}>
          {brandAlignment === 'center' ? reportIssueAction : null}
          {searchPosition === 'left' ? searchAction : null}
        </View>

        <View pointerEvents="box-none" style={[styles.brandOverlay, brandAlignment === 'left' && styles.brandOverlayLeft]}>
          <TouchableOpacity
            style={styles.brandContainer}
            activeOpacity={0.8}
            onPress={() => router.push('/(tabs)')}
            onLayout={(event) => setBrandWidth(event.nativeEvent.layout.width)}
          >
            <Text style={styles.wordmark}>STU<Text style={styles.wordmarkHighlight}>DOS</Text></Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.actionsRight, searchPosition === 'right' && styles.actionsRightSpaced]}>
          {searchPosition === 'right' ? searchAction : null}
          {onTeammatesPress ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open Teammates" style={[styles.iconBtn, actionButtonStyle]} hitSlop={searchPosition === 'right' ? actionHitSlop : undefined} onPress={onTeammatesPress}><Ionicons name="people-outline" size={21} color={Colors.textSecondary}/></TouchableOpacity> : null}
          {onServicesPress ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open student services" style={[styles.iconBtn, actionButtonStyle]} hitSlop={searchPosition === 'right' ? actionHitSlop : undefined} onPress={onServicesPress}><Ionicons name="briefcase-outline" size={21} color={Colors.textSecondary}/></TouchableOpacity> : null}
          {showChats ? <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={unread ? `Chats, ${unread} unread messages` : 'Chats'}
            style={[styles.iconBtn, actionButtonStyle]}
            hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
            onPress={() => router.push('/messages' as never)}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={Colors.textSecondary} />
            {unread > 0 ? <View style={styles.notifBadge}><Text style={styles.notifBadgeText}>{unread}</Text></View> : null}
          </TouchableOpacity> : null}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={[styles.iconBtn, actionButtonStyle]}
            hitSlop={searchPosition === 'right' ? actionHitSlop : undefined}
            onPress={() => router.push('/notifications' as any)}
          >
            <Ionicons name="notifications-outline" size={22} color={Colors.textSecondary} />
            {unreadNotifsCount > 0 ? (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unreadNotifsCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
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
    <ReportIssueModal visible={reportIssueOpen} onClose={() => setReportIssueOpen(false)} />
    </>
  );
};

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
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  wordmark: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: 0,
  },
  wordmarkHighlight: {
    color: Colors.primary,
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
    borderWidth: 0,
    position: 'relative',
  },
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
    fontSize: 9,
    fontWeight: 'bold',
    color: '#FFF',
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
