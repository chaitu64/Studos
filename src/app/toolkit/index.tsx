import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../../components/navigation/Header';
import { ToolkitToolCard } from '../../components/toolkit/ToolkitToolCard';
import { Colors, Spacing, Typography, BorderRadius } from '../../constants/theme';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';
import { useV2Toolkit } from '../../hooks/v2/useV2Toolkit';

export default function StudentToolkitScreen() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [pricingModel, setPricingModel] = useState<string | null>(null);
  const [freeOnly, setFreeOnly] = useState(false);
  const [activeOfferOnly, setActiveOfferOnly] = useState(false);
  useEffect(() => { const timeout = setTimeout(() => setSearch(searchInput.trim()), 300); return () => clearTimeout(timeout); }, [searchInput]);
  const filters = useMemo(() => ({ search, categoryId, pricingModel, freeOnly, activeOfferOnly }), [search, categoryId, pricingModel, freeOnly, activeOfferOnly]);
  const { tools, bookmarkedIds, categories, loading, loadingMore, refreshing, error, categoryError, bookmarkError, hasMore, loadMore, refresh } = useV2Toolkit(filters);
  const pricingOptions = useMemo(() => [...new Set(tools.map((tool) => tool.pricing_model?.trim()).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)), [tools]);
  const enabled = isV2Enabled('V2_TOOLKIT');

  const chips = (items: { id: string; label: string; selected: boolean; onPress: () => void }[]) => <View style={styles.chips}>{items.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.selected }} onPress={item.onPress} style={[styles.chip, item.selected && styles.chipSelected]}><Text style={[styles.chipText, item.selected && styles.chipTextSelected]}>{item.label}</Text></Pressable>)}</View>;
  const listHeader = <View style={styles.listHeader}>
    <View style={styles.heading}><View style={{ flex: 1 }}><Text style={styles.title}>Student Toolkit</Text><Text style={styles.subtitle}>Tools and verified student offers in one directory.</Text></View>
      <View style={styles.actions}><Pressable accessibilityRole="button" accessibilityLabel="Saved tools" onPress={() => router.push('/toolkit/saved' as never)} style={styles.iconButton}><Ionicons name="bookmark-outline" size={19} color={Colors.primary}/></Pressable><Pressable accessibilityRole="button" onPress={() => router.push('/toolkit/submit' as never)} style={styles.submitButton}><Ionicons name="add" size={17} color={Colors.textOnPrimary}/><Text style={styles.submitText}>Suggest a tool</Text></Pressable></View>
    </View>
    <Text style={styles.readOnly}>Read-only preview: saving, reviews, reports, and submissions are disabled.</Text>
    <View style={styles.searchBox}><Ionicons name="search-outline" size={18} color={Colors.textMuted}/><TextInput accessibilityLabel="Search tools" placeholder="Search tools and descriptions" placeholderTextColor={Colors.textMuted} value={searchInput} onChangeText={setSearchInput} style={styles.searchInput} returnKeyType="search"/><Pressable accessibilityRole="button" accessibilityLabel="Clear search" disabled={!searchInput} onPress={() => setSearchInput('')}><Ionicons name="close-circle" size={18} color={searchInput ? Colors.textMuted : 'transparent'}/></Pressable></View>
    <Text style={styles.sectionTitle}>Categories</Text>
    {categoryError ? <Text accessibilityRole="alert" style={styles.inlineError}>Categories could not be loaded: {categoryError}</Text> : null}
    {chips([{ id: 'all', label: 'All tools', selected: !categoryId, onPress: () => setCategoryId(null) }, ...categories.map((category) => ({ id: category.id, label: category.name, selected: categoryId === category.id, onPress: () => setCategoryId(categoryId === category.id ? null : category.id) }))])}
    <Text style={styles.sectionTitle}>Browse</Text>
    {chips([
      { id: 'offers', label: 'Student offers', selected: activeOfferOnly, onPress: () => setActiveOfferOnly((value) => !value) },
      { id: 'free', label: 'Free / free tier', selected: freeOnly, onPress: () => { setFreeOnly((value) => !value); setPricingModel(null); } },
      ...pricingOptions.map((price) => ({ id: `pricing:${price}`, label: price, selected: pricingModel === price, onPress: () => { setPricingModel(pricingModel === price ? null : price); setFreeOnly(false); } })),
    ])}
    {search || categoryId || pricingModel || freeOnly || activeOfferOnly ? <Pressable accessibilityRole="button" onPress={() => { setSearchInput(''); setSearch(''); setCategoryId(null); setPricingModel(null); setFreeOnly(false); setActiveOfferOnly(false); }} style={styles.clear}><Text style={styles.clearText}>Clear filters</Text></Pressable> : null}
    {bookmarkError ? <Text style={styles.muted}>Saved status unavailable: {bookmarkError}</Text> : null}
    {error ? <View style={styles.errorBox}><Ionicons name="cloud-offline-outline" size={22} color={Colors.warning}/><Text accessibilityRole="alert" style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
    {!enabled ? <View style={styles.errorBox}><Text style={styles.errorText}>Enable the development-only V2 Toolkit flag to browse this directory.</Text></View> : null}
  </View>;

  return <SafeAreaView style={styles.safe}>
    <Header title="Student Toolkit" hideGreeting searchPosition="right" showSearch={false}/>
    <FlatList
      data={error || !enabled ? [] : tools}
      keyExtractor={(tool) => tool.id}
      renderItem={({ item }) => <ToolkitToolCard tool={item} bookmarked={bookmarkedIds.has(item.id)}/>}
      ItemSeparatorComponent={() => <View style={{ height: 9 }}/>}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={loading ? <View style={styles.empty}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading Toolkit directory…</Text></View> : error || !enabled ? undefined : <View style={styles.empty}><Ionicons name="grid-outline" size={25} color={Colors.textMuted}/><Text style={styles.emptyTitle}>{search || categoryId || activeOfferOnly || freeOnly || pricingModel ? 'No tools match these filters' : 'No verified tools yet'}</Text><Text style={styles.muted}>{search || categoryId || activeOfferOnly || freeOnly || pricingModel ? 'Try clearing a filter or changing your search.' : 'Verified tools will appear here when the directory is populated.'}</Text></View>}
      ListFooterComponent={loadingMore ? <ActivityIndicator style={{ padding: 18 }} color={Colors.primary}/> : error && tools.length > 0 ? <Pressable accessibilityRole="button" onPress={loadMore} style={styles.retry}><Text style={styles.retryText}>Retry loading more</Text></Pressable> : hasMore ? <Pressable accessibilityRole="button" onPress={loadMore} style={styles.loadMore}><Text style={styles.retryText}>Load more tools</Text></Pressable> : <View style={{ height: 16 }}/>}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.primary} colors={[Colors.primary]}/>}
      onEndReached={() => { if (hasMore && !loadingMore && !error) void loadMore(); }} onEndReachedThreshold={0.45}
      keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
    />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { paddingHorizontal: Spacing.screenPadding, paddingBottom: 22 },
  listHeader: { gap: 12, paddingTop: 12, paddingBottom: 14 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: Colors.textPrimary, fontSize: 22, lineHeight: 27, fontWeight: Typography.bold }, subtitle: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 }, iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surface },
  submitButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, submitText: { color: Colors.textOnPrimary, fontSize: 11, fontWeight: Typography.semiBold },
  readOnly: { color: Colors.textMuted, fontSize: 11, lineHeight: 16, padding: 9, borderRadius: 9, backgroundColor: Colors.surface },
  searchBox: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surface }, searchInput: { flex: 1, minWidth: 0, color: Colors.textPrimary, fontSize: 13 },
  sectionTitle: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold, marginTop: 5 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: 33, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 18, backgroundColor: Colors.surface, borderWidth: 1, borderColor: 'transparent' }, chipSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySubtle }, chipText: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.medium }, chipTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  clear: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }, clearText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 9, paddingVertical: 28, paddingHorizontal: 16, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.lg, backgroundColor: Colors.surface }, emptyTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold, textAlign: 'center' }, muted: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 },
  errorBox: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: 11, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surface }, errorText: { flex: 1, minWidth: 180, color: Colors.warning, fontSize: 11, lineHeight: 16 }, inlineError: { color: Colors.warning, fontSize: 11 }, retry: { minHeight: 35, justifyContent: 'center', paddingHorizontal: 8 }, retryText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, loadMore: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
