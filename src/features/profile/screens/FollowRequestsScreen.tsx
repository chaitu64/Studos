import React, { useCallback, useEffect, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui/Avatar';
import { ListRowSkeleton } from '@/components/ui/Skeleton';
import { Colors, Typography } from '@/constants/theme';
import { studentProfileRoute } from '@/services/shared/profiles/studentIdentity';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { appAlert } from '@/utils/appAlert';

type RequestRow = { requester_id: string; first_name: string; middle_name: string | null; last_name: string; college: string | null; branch: string | null; degree: string | null; avatar_url: string | null; created_at: string };

export default function FollowRequestsScreen() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { const { data, error: queryError } = await v2ReadRepository.schema().rpc('list_my_follow_requests'); if (queryError) throw queryError; setRows(data || []); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Follow requests could not be loaded.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  const respond = async (row: RequestRow, accept: boolean) => {
    setBusy(row.requester_id);
    try {
      const { error: responseError } = await v2ReadRepository.schema().rpc('respond_to_follow_request', { p_requester_id: row.requester_id, p_accept: accept });
      if (responseError) throw responseError;
      setRows(current => current.filter(item => item.requester_id !== row.requester_id));
    } catch (cause) { appAlert('Request not updated', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(null); }
  };
  const render = ({ item }: { item: RequestRow }) => {
    const name = [item.first_name, item.middle_name, item.last_name].filter(Boolean).join(' ') || 'StudOS student';
    return <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}'s profile`} onPress={() => router.push(studentProfileRoute({ type: 'real', id: item.requester_id }) as never)}><Avatar uri={item.avatar_url || undefined} name={name} size={46}/></Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push(studentProfileRoute({ type: 'real', id: item.requester_id }) as never)} style={styles.person}>
        <Text style={styles.name}>{name}</Text><Text numberOfLines={1} style={styles.detail}>{formatAcademicInfo({ college: item.college, degree: item.degree, branch: item.branch }) || 'StudOS student'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Accept ${name}'s follow request`} disabled={busy === item.requester_id} onPress={() => void respond(item, true)} style={styles.accept}><Ionicons name="checkmark" size={18} color={Colors.textOnPrimary}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${name}'s follow request`} disabled={busy === item.requester_id} onPress={() => void respond(item, false)} style={styles.decline}><Ionicons name="close" size={18} color={Colors.textSecondary}/></Pressable>
    </View>;
  };
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={10}><Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/></Pressable><Text style={styles.title}>Follow Requests</Text><View style={{ width: 22 }}/></View>
    {error ? <View style={styles.empty}><Text style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }}><Text style={styles.action}>Retry</Text></Pressable></View> : loading ? <ListRowSkeleton count={4} avatarSize={46} lines={2} showTrailing trailingWidth={80} trailingHeight={36} trailingRadius={9} maxWidth={760} padded /> : <FlatList data={rows} keyExtractor={item => item.requester_id} renderItem={render} contentContainerStyle={rows.length ? styles.list : styles.empty} ItemSeparatorComponent={() => <View style={styles.separator}/>} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={Colors.primary}/>} ListEmptyComponent={<View style={styles.empty}><Ionicons name="people-outline" size={24} color={Colors.textMuted}/><Text style={styles.emptyTitle}>No follow requests</Text><Text style={styles.detail}>New requests from private accounts will appear here.</Text></View>}/>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, header: { width: '100%', maxWidth: 760, alignSelf: 'center', minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }, title: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.semiBold }, list: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24 }, row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10 }, person: { flex: 1, minWidth: 0, gap: 3 }, name: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold }, detail: { color: Colors.textMuted, fontSize: 11 }, separator: { height: 1, marginLeft: 56, backgroundColor: Colors.divider }, accept: { width: 38, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: Colors.primary }, decline: { width: 38, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: 9, backgroundColor: Colors.surface }, empty: { flexGrow: 1, width: '100%', maxWidth: 760, alignSelf: 'center', justifyContent: 'center', alignItems: 'center', gap: 9, padding: 24 }, emptyTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold }, error: { color: Colors.warning, fontSize: 12, textAlign: 'center' }, action: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
});
