import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { Colors, Typography } from '@/constants/theme';

export type ProfileCardStat = { label: string; value: string | number; onPress?: () => void };
type Props = {
  name: string; avatar?: string; username?: string; bio?: string; college?: string; branch?: string;
  degree?: string; gradYear?: string; openToTeams?: boolean; stats: ProfileCardStat[]; visitorLayout?: boolean;
  actions: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; disabled?: boolean; title?: string }[];
};

export function ProfileIdentityCard({ name, avatar, username, bio, college, branch, degree, gradYear, openToTeams, stats, actions, visitorLayout = false }: Props) {
  const desktop = useWindowDimensions().width >= 768;
  return <View style={styles.card}>
    <View style={styles.banner}><View style={styles.curveOne}/><View style={styles.curveTwo}/><Text style={styles.bannerLabel}>STUDENT PROFILE</Text></View>
    <View style={[styles.identityTop, desktop && styles.identityTopDesktop]}>{!desktop ? <View style={styles.avatarFrame}><Avatar uri={avatar} name={name} size={72}/></View> : null}<View style={styles.actions}>{actions.map((action) => <Pressable key={action.label} accessibilityRole="button" accessibilityLabel={action.label} disabled={action.disabled} onPress={action.onPress} style={({ pressed }) => [styles.action, action.title && styles.actionWithTitle, pressed && { opacity: 0.78 }]}><Ionicons name={action.icon} size={17} color={Colors.textPrimary}/>{action.title ? <Text style={styles.actionTitle}>{action.title}</Text> : null}</Pressable>)}</View></View>
    <View style={[styles.identityBody, desktop && styles.identityBodyDesktop]}><View style={[styles.identity, desktop && styles.identityDesktop]}><View style={styles.nameLine}><Text style={styles.name}>{name}</Text>{(visitorLayout || !desktop) && gradYear ? <View style={styles.badge}><Text style={styles.badgeText}>CLASS OF {gradYear}</Text></View> : null}</View>
      {username ? <Text style={styles.username}>{username}</Text> : null}{bio ? <Text style={styles.bio} numberOfLines={2}>{bio}</Text> : null}
      <View style={styles.academicRow}>
        {college ? <View style={styles.detail}><Ionicons name="school-outline" size={15} color={Colors.textMuted}/><Text style={styles.detailText} numberOfLines={1}>{college}</Text></View> : null}
        {branch || degree ? <View style={styles.detail}><Ionicons name="book-outline" size={15} color={Colors.textMuted}/><Text style={styles.detailText} numberOfLines={1}>{[branch, degree].filter(Boolean).join(' · ')}</Text></View> : null}
      </View>
      {openToTeams ? <View style={styles.team}><Ionicons name="people-outline" size={13} color={Colors.accentGreen}/><Text style={styles.teamText}>Open to Teams</Text></View> : null}
    </View>{desktop ? <View style={styles.desktopAvatar}><Avatar uri={avatar} name={name} size={104}/>{!visitorLayout && gradYear ? <View style={styles.badge}><Text style={styles.badgeText}>CLASS OF {gradYear}</Text></View> : null}</View> : null}</View>
    <View accessibilityLabel="Profile statistics" style={styles.statistics}>{stats.map((stat, index) => <Pressable key={stat.label} accessibilityRole="button" accessibilityLabel={`${stat.value} ${stat.label}`} onPress={stat.onPress} style={[styles.stat, index < stats.length - 1 && styles.statDivider]}><Text style={styles.statNumber}>{stat.value}</Text><Text style={styles.statLabel}>{stat.label}</Text></Pressable>)}</View>
  </View>;
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', paddingBottom: 13, marginTop: 4, borderRadius: 18, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.card },
  banner: { height: 82, overflow: 'hidden', justifyContent: 'flex-start', paddingTop: 14, paddingHorizontal: 15, backgroundColor: Colors.primary }, bannerLabel: { zIndex: 1, color: Colors.textOnPrimary, fontSize: 10, letterSpacing: 1.5, fontWeight: Typography.bold },
  curveOne: { position: 'absolute', width: 220, height: 150, right: -32, top: 24, borderRadius: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', transform: [{ rotate: '-18deg' }] }, curveTwo: { position: 'absolute', width: 170, height: 120, right: 72, top: 43, borderRadius: 90, borderWidth: 1, borderColor: 'rgba(255,255,255,0.11)', transform: [{ rotate: '20deg' }] },
  identityTop: { minHeight: 44, marginTop: -37, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, identityTopDesktop: { justifyContent: 'flex-end', marginTop: -42, paddingRight: 20 }, avatarFrame: { padding: 3, borderRadius: 42, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.card }, actions: { flexDirection: 'row', gap: 7, alignItems: 'center' }, action: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: Colors.borderLight, backgroundColor: Colors.surface }, actionWithTitle: { width: 'auto', flexDirection: 'row', gap: 5, paddingHorizontal: 9 }, actionTitle: { color: Colors.textPrimary, fontSize: 11, fontWeight: Typography.semiBold },
  identityBody: {}, identityBodyDesktop: { flexDirection: 'row', alignItems: 'center', gap: 24, paddingRight: 22 }, identity: { paddingHorizontal: 15, paddingTop: 8, gap: 3 }, identityDesktop: { flex: 1, minWidth: 0, paddingTop: 6 }, desktopAvatar: { width: 116, minHeight: 116, alignItems: 'center', justifyContent: 'center', borderRadius: 60, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface, marginVertical: 14, gap: 4 }, nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 6 }, name: { color: Colors.textPrimary, fontSize: 23, lineHeight: 29, fontWeight: Typography.bold, letterSpacing: -0.35 }, username: { color: Colors.textMuted, fontSize: 12, lineHeight: 17 }, bio: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17, marginTop: 4 }, detail: { minHeight: 21, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5 }, academicRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, marginTop: 2 }, visitorAcademicRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 }, detailText: { flexShrink: 1, color: Colors.textSecondary, fontSize: 12, lineHeight: 16 }, badge: { marginTop: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 7, backgroundColor: Colors.primarySubtle }, badgeText: { color: Colors.primary, fontSize: 9, fontWeight: Typography.bold, letterSpacing: 0.45 }, team: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: Colors.primarySubtle }, teamText: { color: Colors.accentGreen, fontSize: 11, fontWeight: Typography.semiBold },
  statistics: { flexDirection: 'row', alignItems: 'stretch', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: Colors.divider }, stat: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', gap: 2 }, statDivider: { borderRightWidth: 1, borderRightColor: Colors.divider }, statNumber: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.bold, fontVariant: ['tabular-nums'] }, statLabel: { color: Colors.textMuted, fontSize: 11 },
});
