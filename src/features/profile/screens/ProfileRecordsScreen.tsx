import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SearchField } from '@/components/ui/SearchField';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography } from '@/constants/theme';
import { ListRowSkeleton } from '@/components/ui/Skeleton';
import { v2ProfileManagementRepository, type ProfileRecord, type RecordKind } from '@/services/v2/profile/v2ProfileManagementRepository';
import { appAlert } from '@/utils/appAlert';

const labels: Record<RecordKind, string> = { activity: 'All Activity', likes: 'Liked Posts', upvotes: 'Upvoted Posts', comments: 'Comments', 'poll-votes': 'Poll Votes', solutions: 'Problem Solutions', 'tool-reviews': 'Toolkit Reviews', recent: 'Recently Viewed', searches: 'Search History', saved: 'Saved Items', published: 'Published Content', drafts: 'Drafts', archived: 'Archived Content', deleted: 'Recently Deleted', reports: 'Report History', 'issue-reports': 'My Reports', collaborations: 'Workspace Activity', 'service-requests': 'Service Requests', blocked: 'Blocked Accounts', muted: 'Muted Accounts', hidden: 'Hidden Posts', collections: 'Collections' };
const validKinds = new Set(Object.keys(labels));

export default function ProfileRecordsScreen() {
  const params = useLocalSearchParams<{ kind?: string; filter?: string }>();
  const itemFilter = Array.isArray(params.filter) ? params.filter[0] : params.filter;
  const paramKind = Array.isArray(params.kind) ? params.kind[0] : params.kind || 'activity';
  const kind = (validKinds.has(paramKind) ? paramKind : 'activity') as RecordKind;
  const [rows, setRows] = useState<ProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [selectedCollection, setSelectedCollection] = useState<{ id: string; name: string } | null>(null);
  const [collectionItems, setCollectionItems] = useState<Record<string, unknown>[]>([]);
  const [addItems, setAddItems] = useState<ProfileRecord[]>([]);
  const [showAddItems, setShowAddItems] = useState(false);
  const [collectionModal, setCollectionModal] = useState<{ id?: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  const offsetRef = React.useRef(0);
  const previousKind = React.useRef(kind);
  const load = useCallback(async (reset = true) => {
    if (kind === 'collections' && selectedCollection) {
      setLoading(true); setError('');
      try { setCollectionItems(await v2ProfileManagementRepository.collectionItems(selectedCollection.id)); }
      catch (cause) { if (__DEV__) console.warn('[Settings records] Collection load failed.', cause); setError('This collection could not be loaded. Please try again.'); }
      finally { setLoading(false); setRefreshing(false); }
      return;
    }
    const nextOffset = reset ? 0 : offsetRef.current;
    setError(''); if (reset) setLoading(true);
    try {
      const result = await v2ProfileManagementRepository.list(kind, nextOffset, query, itemFilter);
      setRows(current => reset ? result.rows : [...current, ...result.rows.filter(row => !current.some(existing => existing.key === row.key))]);
      setHasMore(result.hasMore); offsetRef.current = nextOffset + result.rows.length;
    } catch (cause) { if (__DEV__) console.warn('[Settings records] List load failed.', { kind, cause }); setError(`${labels[kind]} could not be loaded. Please try again.`); }
    finally { setLoading(false); setRefreshing(false); }
  }, [kind, query, selectedCollection, itemFilter]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (previousKind.current !== kind) { previousKind.current = kind; setSelectedCollection(null); }
      setRows([]); offsetRef.current = 0;
      void load(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [kind, query, selectedCollection?.id, load]);

  const runAction = async (record: ProfileRecord, action: string) => {
    const id = ['blocked', 'muted', 'hidden'].includes(kind) ? record.key : String(record.raw.item_id || record.raw.target_id || record.raw.id || record.key);
    const type = String(record.raw.item_kind || record.raw.activity_type || record.raw.content_type || record.kind);
    setActionBusy(record.key);
    try {
      if (action === 'unblock') await v2ProfileManagementRepository.unblock(id);
      else if (action === 'unmute') await v2ProfileManagementRepository.setMute(id, false);
      else if (action === 'unhide') await v2ProfileManagementRepository.setHidden(id, false);
      else if (action === 'unbookmark') {
        if (type === 'tool') await v2ProfileManagementRepository.setToolBookmark(id, false);
        else await v2ProfileManagementRepository.setBookmark(id, false);
      } else if (action === 'unlike') {
        if (type === 'comment_reaction') await v2ProfileManagementRepository.setCommentReaction(id, false);
        else await v2ProfileManagementRepository.setReaction(id, false);
      }
      else if (action === 'delete-comment') await v2ProfileManagementRepository.removeComment(id);
      else if (action === 'restore') await v2ProfileManagementRepository.changeContentState(id, 'restore');
      else if (action === 'archive' || action === 'trash') await v2ProfileManagementRepository.changeContentState(id, action);
      else return;
      setRows(current => current.filter(item => item.key !== record.key));
      if (selectedCollection) await load(true);
    } catch (cause) { if (__DEV__) console.warn('[Settings records] Record action failed.', { action, cause }); appAlert('Action not completed', 'Please check your connection and try again.'); }
    finally { setActionBusy(null); }
  };

  const actionFor = (record: ProfileRecord): { label: string; action: string; destructive?: boolean }[] => {
    if (kind === 'blocked') return [{ label: 'Unblock', action: 'unblock' }];
    if (kind === 'muted') return [{ label: 'Unmute', action: 'unmute' }];
    if (kind === 'hidden') return [{ label: 'Unhide', action: 'unhide' }];
    if (kind === 'saved') return [{ label: 'Remove', action: 'unbookmark', destructive: true }];
    if (kind === 'likes' || record.raw.activity_type === 'content_reaction' || record.raw.activity_type === 'comment_reaction') return [{ label: 'Unlike', action: 'unlike', destructive: true }];
    if (kind === 'comments') return [{ label: 'Delete', action: 'delete-comment', destructive: true }];
    if (kind === 'deleted') return record.raw.action === 'archive' || record.raw.action === 'trash' ? [{ label: 'Restore', action: 'restore' }] : [];
    if (kind === 'published' && record.raw.status === 'published') return [{ label: 'Archive', action: 'archive' }, { label: 'Move to Recently Deleted', action: 'trash', destructive: true }];
    if ((kind === 'drafts' || kind === 'archived') && record.raw.status !== 'removed') return [{ label: 'Move to Recently Deleted', action: 'trash', destructive: true }];
    return [];
  };

  const openCollection = async (record: ProfileRecord) => {
    const collectionId = String(record.raw.id);
    setSelectedCollection({ id: collectionId, name: record.title });
    try {
      const [items, saved] = await Promise.all([v2ProfileManagementRepository.collectionItems(collectionId), v2ProfileManagementRepository.list('saved')]);
      setCollectionItems(items);
      const current = new Set(items.map(item => `${item.item_kind}:${item.item_id}`));
      setAddItems(saved.rows.filter(item => !current.has(`${item.raw.item_kind}:${item.raw.item_id}`)));
    } catch (cause) {
      if (__DEV__) console.warn('[Settings records] Collection details failed to load.', cause);
      setError('This collection could not be loaded. Please try again.');
    }
  };
  const saveCollection = async () => {
    if (!collectionModal || !collectionModal.name.trim()) return;
    setBusy(true);
    try {
      if (collectionModal.id) await v2ProfileManagementRepository.renameCollection(collectionModal.id, collectionModal.name);
      else await v2ProfileManagementRepository.createCollection(collectionModal.name);
      setCollectionModal(null); await load(true);
    } catch (cause) { if (__DEV__) console.warn('[Settings records] Collection save failed.', cause); appAlert('Collection not saved', 'Please check your connection and try again.'); }
    finally { setBusy(false); }
  };
  const deleteCollection = (record: ProfileRecord) => appAlert('Delete collection?', 'Saved items will remain saved to your account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void v2ProfileManagementRepository.deleteCollection(record.key).then(() => { setRows(current => current.filter(item => item.key !== record.key)); }).catch(cause => { if (__DEV__) console.warn('[Settings records] Collection delete failed.', cause); appAlert('Collection not deleted', 'Please check your connection and try again.'); }); } }]);
  const addToCollection = async (record: ProfileRecord) => {
    if (!selectedCollection) return;
    setBusy(true);
    try {
      await v2ProfileManagementRepository.addCollectionItem(selectedCollection.id, String(record.raw.item_id), record.raw.item_kind === 'tool' ? 'tool' : 'content');
      setAddItems(current => current.filter(item => item.key !== record.key));
      setCollectionItems(await v2ProfileManagementRepository.collectionItems(selectedCollection.id));
    } catch (cause) { if (__DEV__) console.warn('[Settings records] Collection add failed.', cause); appAlert('Item not added', 'Please check your connection and try again.'); }
    finally { setBusy(false); }
  };
  const removeFromCollection = async (item: Record<string, any>) => {
    if (!selectedCollection) return;
    setActionBusy(String(item.item_id));
    try { await v2ProfileManagementRepository.removeCollectionItem(selectedCollection.id, String(item.item_id), item.item_kind === 'tool' ? 'tool' : 'content'); setCollectionItems(current => current.filter(row => row.item_id !== item.item_id)); }
    catch (cause) { if (__DEV__) console.warn('[Settings records] Collection remove failed.', cause); appAlert('Item not removed', 'Please check your connection and try again.'); }
    finally { setActionBusy(null); }
  };

  const title = selectedCollection?.name || labels[kind];
  const clearHistory = kind === 'recent' || kind === 'searches';
  const clearAll = () => appAlert('Clear history?', 'This removes the history recorded for this account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: () => { void v2ProfileManagementRepository.clearHistory(kind === 'recent' ? 'views' : 'searches').then(() => { setRows([]); }).catch(cause => { if (__DEV__) console.warn('[Settings records] History clear failed.', cause); appAlert('History not cleared', 'Please check your connection and try again.'); }); } }]);
  const collectionItemRows = useMemo(() => collectionItems.map(item => {
    const itemId = String(item.item_id);
    const itemKind = String(item.item_kind);
    const contentType = String(item.content_type || '');
    const route = itemKind === 'tool' ? `/toolkit/${itemId}` : contentType === 'resource' ? `/resource/${itemId}?source=v2` : `/v2-content/${itemId}`;
    return { key: `${itemKind}:${itemId}`, itemId, title: String(item.title || (itemKind === 'tool' ? 'Saved tool' : 'Saved content')), subtitle: String(item.description || item.website_url || ''), kind: itemKind, route };
  }), [collectionItems]);

  const renderRecord = ({ item }: { item: ProfileRecord }) => {
    const actions = actionFor(item);
    const isCollection = kind === 'collections' && !selectedCollection;
    return <View style={styles.record}>
      <Pressable accessibilityRole={item.route ? 'button' : undefined} disabled={!item.route} onPress={() => item.route && router.push(item.route as never)} style={styles.recordCopy}>
        <Text numberOfLines={1} style={styles.recordTitle}>{item.title}</Text>
        {item.subtitle ? <Text numberOfLines={2} style={styles.recordSubtitle}>{String(item.subtitle)}</Text> : null}
        {kind === 'drafts' ? <Text style={styles.recordSubtitle}>Draft editing is not available here yet.</Text> : null}
        {kind === 'archived' ? <Text style={styles.recordSubtitle}>This archived item has no available detail screen.</Text> : null}
        {kind === 'deleted' ? <Text style={styles.recordSubtitle}>Restore this item before opening it.</Text> : null}
        {kind === 'collaborations' && !item.route ? <Text style={styles.recordSubtitle}>This activity has no available detail destination.</Text> : null}
        {kind === 'service-requests' && !item.route ? <Text style={styles.recordSubtitle}>The associated service is no longer available.</Text> : null}
        {item.createdAt ? <Text style={styles.recordDate}>{new Date(item.createdAt).toLocaleDateString()}</Text> : null}
      </Pressable>
      {isCollection ? <View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={() => setCollectionModal({ id: item.key, name: item.title })} style={styles.action}><Text style={styles.actionText}>Rename</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void openCollection(item)} style={styles.action}><Text style={styles.actionText}>Open</Text></Pressable><Pressable accessibilityRole="button" onPress={() => deleteCollection(item)} style={styles.action}><Text style={[styles.actionText, styles.destructive]}>Delete</Text></Pressable></View> : actions.length ? <View style={styles.actionRow}>{actions.map(action => <Pressable key={action.action} accessibilityRole="button" disabled={actionBusy === item.key} onPress={() => void runAction(item, action.action)} style={styles.action}><Text style={[styles.actionText, action.destructive && styles.destructive]}>{actionBusy === item.key ? 'Saving…' : action.label}</Text></Pressable>)}</View> : null}
    </View>;
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => selectedCollection ? setSelectedCollection(null) : router.back()} hitSlop={10}><Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/></Pressable><Text style={styles.title} numberOfLines={1}>{title}</Text>{kind === 'collections' && !selectedCollection ? <Pressable accessibilityRole="button" accessibilityLabel="Create collection" onPress={() => setCollectionModal({ name: '' })} style={styles.headerAction}><Ionicons name="add" size={22} color={Colors.primary}/></Pressable> : clearHistory ? <Pressable accessibilityRole="button" onPress={clearAll} style={styles.headerAction}><Text style={styles.actionText}>Clear</Text></Pressable> : <View style={styles.headerAction}/>}</View>
    {!selectedCollection && !['blocked', 'muted', 'hidden', 'deleted', 'collections'].includes(kind) ? <SearchField accessibilityLabel={`Search ${title}`} value={search} onChangeText={setSearch} placeholder={`Search ${title.toLowerCase()}`} autoCapitalize="none" style={styles.search}/> : null}
    {selectedCollection ? <View style={styles.collectionTools}><Pressable accessibilityRole="button" onPress={() => setShowAddItems(true)} style={styles.addItemButton}><Ionicons name="add" size={16} color={Colors.textOnPrimary}/><Text style={styles.addItemText}>Add saved item</Text></Pressable></View> : null}
    {error ? <View accessibilityRole="alert" style={styles.error}><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load(true)}><Text style={styles.actionText}>Retry</Text></Pressable></View> : null}
    {loading ? <ListRowSkeleton count={6} showAvatar={false} lines={2} showTrailing={false} maxWidth={760} padded /> : selectedCollection ? <FlatList data={collectionItemRows} keyExtractor={item => item.key} renderItem={({ item }) => <View style={styles.record}><Pressable accessibilityRole="button" onPress={() => router.push(item.route as never)} style={styles.recordCopy}><Text style={styles.recordTitle}>{item.title}</Text><Text style={styles.recordSubtitle}>{item.subtitle}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => { const target = collectionItems.find(row => String(row.item_id) === item.itemId && String(row.item_kind) === item.kind); if (target) void removeFromCollection(target); }} style={styles.action}><Text style={[styles.actionText, styles.destructive]}>Remove from collection</Text></Pressable></View>} contentContainerStyle={collectionItemRows.length ? styles.list : styles.emptyList} ListEmptyComponent={<Empty title="No items in this collection" message="Add saved content or tools to organize them here."/>} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={Colors.primary}/>}/> : <FlatList data={rows} keyExtractor={item => item.key} renderItem={renderRecord} contentContainerStyle={rows.length ? styles.list : styles.emptyList} onEndReachedThreshold={0.4} onEndReached={() => { if (hasMore && !loading) void load(false); }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={Colors.primary}/>} ListFooterComponent={hasMore ? <ActivityIndicator color={Colors.primary} style={{ padding: 14 }}/> : undefined} ListEmptyComponent={<Empty title={`No ${title.toLowerCase()}`} message={kind === 'deleted' ? 'There is no content currently eligible for restoration.' : 'Items will appear here when you use this part of StudOS.'}/>} />}

    <Modal visible={Boolean(collectionModal)} transparent animationType="fade" onRequestClose={() => setCollectionModal(null)}><View style={styles.scrim}><View style={styles.modal}><Text style={styles.modalTitle}>{collectionModal?.id ? 'Rename collection' : 'New collection'}</Text><TextInput accessibilityLabel="Collection name" value={collectionModal?.name || ''} onChangeText={name => setCollectionModal(current => current ? { ...current, name } : current)} maxLength={80} placeholder="Collection name" placeholderTextColor={Colors.textMuted} style={styles.modalInput}/><View style={styles.modalActions}><Pressable accessibilityRole="button" onPress={() => setCollectionModal(null)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={busy || !collectionModal?.name.trim()} onPress={() => void saveCollection()} style={styles.addItemButton}><Text style={styles.addItemText}>{busy ? 'Saving…' : 'Save'}</Text></Pressable></View></View></View></Modal>
    <Modal visible={showAddItems} transparent animationType="slide" onRequestClose={() => setShowAddItems(false)}><View style={styles.scrim}><View style={styles.addSheet}><View style={styles.sheetHeader}><Text style={styles.modalTitle}>Add a saved item</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShowAddItems(false)}><Ionicons name="close" size={22} color={Colors.textPrimary}/></Pressable></View><FlatList data={addItems} keyExtractor={item => item.key} renderItem={({ item }) => <View style={styles.addRow}><View style={styles.recordCopy}><Text style={styles.recordTitle}>{item.title}</Text><Text style={styles.recordSubtitle}>{item.kind}</Text></View><Pressable accessibilityRole="button" disabled={busy} onPress={() => void addToCollection(item)} style={styles.action}><Text style={styles.actionText}>Add</Text></Pressable></View>} ListEmptyComponent={<Empty title="No saved items to add" message="Save a post, resource or tool first."/>}/></View></View></Modal>
  </SafeAreaView>;
}

function Empty({ title, message }: { title: string; message: string }) { return <View style={styles.empty}><Ionicons name="file-tray-outline" size={25} color={Colors.textMuted}/><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.recordSubtitle}>{message}</Text></View>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, header: { width: '100%', maxWidth: 760, alignSelf: 'center', minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }, title: { flex: 1, marginHorizontal: 14, color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold, textAlign: 'center' }, headerAction: { minWidth: 30, alignItems: 'flex-end', justifyContent: 'center' }, search: { width: '100%', maxWidth: 728, alignSelf: 'center', marginHorizontal: 16, marginVertical: 9 }, collectionTools: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 8 }, addItemButton: { minHeight: 36, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 12, borderRadius: 9, backgroundColor: Colors.primary }, addItemText: { color: Colors.textOnPrimary, fontSize: 11, fontWeight: Typography.semiBold }, list: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 30 }, record: { paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Colors.divider }, recordCopy: { flex: 1, gap: 3 }, recordTitle: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold }, recordSubtitle: { color: Colors.textMuted, fontSize: 11, lineHeight: 15 }, recordDate: { color: Colors.textSubtle, fontSize: 11, marginTop: 2 }, actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6, marginTop: 5 }, action: { minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9 }, actionText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }, destructive: { color: Colors.error }, emptyList: { flexGrow: 1, justifyContent: 'center', padding: 24 }, empty: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 }, emptyTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, error: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: 16, padding: 12, borderRadius: 10, backgroundColor: Colors.surface }, errorText: { flex: 1, color: Colors.warning, fontSize: 11 }, scrim: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: Colors.overlay }, modal: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 12, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface }, modalTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.semiBold }, modalInput: { minHeight: 44, paddingHorizontal: 11, color: Colors.textPrimary, borderRadius: 9, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background }, modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 9 }, cancel: { minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }, cancelText: { color: Colors.textMuted, fontSize: 11 }, addSheet: { width: '100%', maxWidth: 680, alignSelf: 'center', maxHeight: '80%', padding: 16, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface }, sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12 }, addRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: Colors.divider },
});
