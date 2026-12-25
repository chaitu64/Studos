import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SearchField } from '@/components/ui/SearchField';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui/Avatar';
import { ListRowSkeleton } from '@/components/ui/Skeleton';
import { Colors, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { studentProfileRoute } from '@/services/shared/profiles/studentIdentity';
import { v2ConnectionsService, type ConnectionPage, type ConnectionRow, type ConnectionTab } from '@/services/v2/profile/v2ConnectionsService';
import { v2FollowService } from '@/services/v2/profile/v2FollowService';

export default function ConnectionsScreen() {
  const params = useLocalSearchParams<{ userId?: string; tab?: string }>();
  const targetUserId = Array.isArray(params.userId) ? params.userId[0] : params.userId || '';
  const initialTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const { session } = useAuth();
  const [tab, setTab] = useState<ConnectionTab>(initialTab === 'following' ? 'following' : 'followers');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [rows, setRows] = useState<ConnectionRow[]>([]);
  const [count, setCount] = useState(0);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const offset = useRef(0);
  const generation = useRef(0);
  const loadingMore = useRef(false);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300); return () => clearTimeout(timer); }, [search]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { void v2FollowService.state(targetUserId).then(value => { if (active) setCounts({ followers: value.followerCount, following: value.followingCount }); }).catch(() => undefined); }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [targetUserId]);

  const load = useCallback(async (reset = false) => {
    if (!targetUserId || loadingMore.current) return;
    if (!reset && !hasMore) return;
    loadingMore.current = true;
    const currentGeneration = reset ? ++generation.current : generation.current;
    const pageOffset = reset ? 0 : offset.current;
    setError('');
    if (reset) setLoading(true);
    try {
      const page: ConnectionPage = await v2ConnectionsService.list(targetUserId, tab, pageOffset, debouncedSearch);
      if (currentGeneration !== generation.current) return;
      setRows(current => reset ? page.rows : [...current, ...page.rows.filter(row => !current.some(existing => existing.auth_user_id === row.auth_user_id))]);
      setCount(page.count); setHasMore(page.hasMore); offset.current = page.nextOffset;
    } catch (cause) {
      if (currentGeneration === generation.current) setError(cause instanceof Error ? cause.message : 'Connections could not be loaded.');
    } finally {
      loadingMore.current = false;
      if (currentGeneration === generation.current) { setLoading(false); setRefreshing(false); }
    }
  }, [debouncedSearch, hasMore, tab, targetUserId]);

  useEffect(() => { const timer = setTimeout(() => { void load(true); }, 0); return () => clearTimeout(timer); }, [load]);

  const toggleFollow = async (row: ConnectionRow) => {
    if (busyIds.has(row.auth_user_id) || row.auth_user_id === session?.user.id) return;
    const previous = rows;
    const nextState = !row.isFollowing;
    setBusyIds(current => new Set(current).add(row.auth_user_id));
    setRows(current => current.map(item => item.auth_user_id === row.auth_user_id ? { ...item, isFollowing: nextState } : item));
    try {
      await v2ConnectionsService.setFollowing(row.auth_user_id, nextState);
      const refreshedCounts = await v2FollowService.state(targetUserId);
      setCounts({ followers: refreshedCounts.followerCount, following: refreshedCounts.followingCount });
      if (!nextState && tab === 'following') setRows(current => current.filter(item => item.auth_user_id !== row.auth_user_id));
      void load(true);
    } catch (cause) {
      setRows(previous);
      setError(cause instanceof Error ? cause.message : 'Follow status could not be updated.');
    } finally { setBusyIds(current => { const updated = new Set(current); updated.delete(row.auth_user_id); return updated; }); }
  };

  const renderRow = ({ item }: { item: ConnectionRow }) => {
    const name = [item.first_name, item.middle_name, item.last_name].filter(Boolean).join(' ').trim() || 'STUDOS member';
    const buttonLabel = item.isFollowing ? 'Following' : item.followsViewer ? 'Follow Back' : 'Follow';
    return <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}'s profile`} onPress={() => router.push(studentProfileRoute({ type: 'real', id: item.auth_user_id }) as never)}>
        <Avatar uri={item.avatar_url || undefined} name={name} size={44}/>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push(studentProfileRoute({ type: 'real', id: item.auth_user_id }) as never)} style={styles.person}>
        <Text numberOfLines={1} style={styles.name}>{name}</Text>
        {item.username ? <Text numberOfLines={1} style={{ color: Colors.textMuted, fontSize: 11 }}>@{item.username}</Text> : null}
        <Text numberOfLines={1} style={styles.detail}>{formatAcademicInfo({ college: item.college, degree: item.degree, branch: item.branch }) || 'StudOS student'}</Text>
        {item.mutualCount ? <Text numberOfLines={1} style={styles.mutual}>{item.mutualNames.length ? `Followed by ${item.mutualNames[0]}${item.mutualCount > 1 ? ` and ${item.mutualCount - 1} others` : ''}` : `${item.mutualCount} mutual connections`}</Text> : null}
      </Pressable>
      {item.auth_user_id !== session?.user.id ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: busyIds.has(item.auth_user_id) }} disabled={busyIds.has(item.auth_user_id)} onPress={() => void toggleFollow(item)} style={[styles.followButton, item.isFollowing && styles.followingButton]}><Text style={[styles.followText, item.isFollowing && styles.followingText]}>{busyIds.has(item.auth_user_id) ? 'Saving…' : buttonLabel}</Text></Pressable> : null}
    </View>;
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.topbar}><Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/></Pressable><Text style={styles.title}>Connections</Text><View style={styles.back}/></View>
    <View style={styles.tabs}>
      {(['followers', 'following'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.activeTab]}><Text style={[styles.tabText, tab === value && styles.activeTabText]}>{value === 'followers' ? `Followers  ${counts.followers || (value === tab ? count : 0)}` : `Following  ${counts.following || (value === tab ? count : 0)}`}</Text></Pressable>)}
    </View>
    <SearchField accessibilityLabel="Search connections" value={search} onChangeText={setSearch} placeholder="Search connections" autoCapitalize="none" style={styles.search}/>
    {error ? <View accessibilityRole="alert" style={styles.error}><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load(true)}><Text style={styles.retry}>Retry</Text></Pressable></View> : null}
    {loading && rows.length === 0 ? <ListRowSkeleton count={5} avatarSize={44} lines={2} showTrailing trailingWidth={88} trailingHeight={34} trailingRadius={9} maxWidth={760} padded /> : <FlatList data={rows} keyExtractor={item => item.auth_user_id} renderItem={renderRow} contentContainerStyle={rows.length ? styles.list : styles.emptyList} ItemSeparatorComponent={() => <View style={styles.separator}/>} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={Colors.primary}/>} onEndReachedThreshold={0.4} onEndReached={() => { if (hasMore && !loadingMore.current) void load(false); }} ListEmptyComponent={!loading && !error ? <View style={styles.empty}><Ionicons name="people-outline" size={24} color={Colors.textMuted}/><Text style={styles.emptyTitle}>No {tab} yet</Text><Text style={styles.detail}>{debouncedSearch ? 'No matching students found.' : 'Your connections will appear here.'}</Text></View> : undefined} ListFooterComponent={hasMore ? <ActivityIndicator color={Colors.primary} style={{ padding: 16 }}/> : undefined}/>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, topbar: { width: '100%', maxWidth: 760, alignSelf: 'center', minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }, back: { width: 36, height: 40, justifyContent: 'center' }, title: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.semiBold }, tabs: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: Colors.border }, tab: { minHeight: 43, flex: 1, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' }, activeTab: { borderBottomColor: Colors.primary }, tabText: { color: Colors.textMuted, fontSize: 13, fontWeight: Typography.medium }, activeTabText: { color: Colors.textPrimary, fontWeight: Typography.semiBold }, search: { width: '100%', maxWidth: 728, alignSelf: 'center', marginHorizontal: 16, marginVertical: 12 }, list: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24 }, row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8 }, person: { flex: 1, minWidth: 0, gap: 2 }, name: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold }, detail: { color: Colors.textMuted, fontSize: 11 }, mutual: { color: Colors.textSecondary, fontSize: 11 }, followButton: { minWidth: 88, minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 9, backgroundColor: Colors.primary }, followText: { color: Colors.textOnPrimary, fontSize: 11, fontWeight: Typography.semiBold }, followingButton: { borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface }, followingText: { color: Colors.textPrimary }, separator: { height: 1, backgroundColor: Colors.divider, marginLeft: 54 }, emptyList: { flexGrow: 1, justifyContent: 'center', padding: 24 }, empty: { alignItems: 'center', gap: 8 }, emptyTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold }, loading: { flex: 1, alignItems: 'center', justifyContent: 'center' }, error: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginHorizontal: 16, padding: 12, borderRadius: 10, backgroundColor: Colors.surface }, errorText: { flex: 1, color: Colors.warning, fontSize: 12 }, retry: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
});
