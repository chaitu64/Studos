import React from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../../components/navigation/Header';
import { ToolkitToolCard } from '../../components/toolkit/ToolkitToolCard';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { useV2SavedTools } from '../../hooks/v2/useV2Toolkit';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';

export default function SavedToolkitScreen() {
  const { tools, loading, loadingMore, error, hasMore, load, loadMore } = useV2SavedTools();
  const enabled = isV2Enabled('V2_TOOLKIT');
  const header = <View style={styles.header}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={18} color={Colors.primary}/><Text style={styles.backText}>Toolkit</Text></Pressable>
    <Text style={styles.title}>Saved tools</Text>
    <Text style={styles.muted}>Saved-tool bookmarks are private to your signed-in account. Bookmark changes are disabled in this preview.</Text>
    {error ? <View style={styles.error}><Text accessibilityRole="alert" style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.backText}>Retry</Text></Pressable></View> : null}
    {!enabled ? <Text style={styles.errorText}>The development-only Toolkit preview is disabled.</Text> : null}
  </View>;
  return <SafeAreaView style={styles.safe}>
    <Header title="Saved tools" hideGreeting searchPosition="right" showSearch={false}/>
    <FlatList
      data={error || !enabled ? [] : tools}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ToolkitToolCard tool={item} bookmarked/>}
      ItemSeparatorComponent={() => <View style={{ height: 9 }}/>}
      ListHeaderComponent={header}
      ListEmptyComponent={loading ? <View style={styles.empty}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading saved tools…</Text></View> : error || !enabled ? undefined : <View style={styles.empty}><Ionicons name="bookmark-outline" size={24} color={Colors.textMuted}/><Text style={styles.muted}>No saved tools are visible for this account.</Text></View>}
      ListFooterComponent={loadingMore ? <ActivityIndicator style={{ padding: 18 }} color={Colors.primary}/> : hasMore ? <Pressable accessibilityRole="button" onPress={loadMore} style={styles.loadMore}><Text style={styles.backText}>Load more saved tools</Text></Pressable> : undefined}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} tintColor={Colors.primary} colors={[Colors.primary]}/>}
      onEndReached={() => { if (hasMore && !loadingMore && !error) void loadMore(); }} onEndReachedThreshold={0.45}
      showsVerticalScrollIndicator={false}
    />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { paddingHorizontal: Spacing.screenPadding, paddingBottom: 24 }, header: { gap: 10, paddingTop: 10, paddingBottom: 14 },
  back: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 4 }, backText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  title: { color: Colors.textPrimary, fontSize: 21, fontWeight: Typography.bold }, muted: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 },
  error: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, errorText: { flex: 1, color: Colors.warning, fontSize: 11 },
  empty: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 }, loadMore: { minHeight: 46, alignItems: 'center', justifyContent: 'center' },
});
