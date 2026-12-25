import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header } from '@/components/navigation/Header';
import { HomeFeedItem, type HomeFeedEntry } from '@/features/home/components/HomeFeedItem';
import { FeedLoadingState } from '@/features/home/components/FeedLoadingState';
import { ResourceCard } from '@/features/study/components/ResourceCard';
import { Colors, Typography } from '@/constants/theme';
import { studentProfileRoute } from '@/services/shared/profiles/studentIdentity';
import { toV2HomeEntry } from '@/services/v2/content/v2FeedAdapter';
import { HASHTAG_PAGE_SIZE, v2HashtagRepository } from '@/services/v2/content/v2HashtagRepository';
import { resourceReaderRoute } from '@/navigation/resourceReader';
import type { StudyResource } from '@/types/index';
import { normalizeHashtag } from '@/utils/hashtag';

type HashtagEntry =
  | { kind: 'content'; id: string; entry: HomeFeedEntry }
  | { kind: 'resource'; id: string; resource: StudyResource };

function mergeEntries(previous: HashtagEntry[], next: HashtagEntry[]) {
  const byId = new Map(previous.map((entry) => [entry.id, entry]));
  next.forEach((entry) => byId.set(entry.id, entry));
  return [...byId.values()];
}

export default function HashtagScreen() {
  const params = useLocalSearchParams<{ tag?: string }>();
  const tag = normalizeHashtag(Array.isArray(params.tag) ? params.tag[0] : params.tag || '');
  const [entries, setEntries] = useState<HashtagEntry[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const offset = useRef(0);
  const hasMoreRef = useRef(true);
  const requestInFlight = useRef(false);
  const requestedOffset = useRef<number | null>(null);

  const load = useCallback(async (reset = false) => {
    const requestOffset = reset ? 0 : offset.current;
    if (!tag || requestInFlight.current || (!reset && !hasMoreRef.current) || (!reset && requestedOffset.current === requestOffset)) return;
    requestInFlight.current = true;
    requestedOffset.current = requestOffset;
    if (reset) { setRefreshing(true); setError(''); }
    else if (offset.current === 0) { setInitialLoading(true); setError(''); }
    else setLoadingMore(true);
    try {
      const page = await v2HashtagRepository.page(tag, HASHTAG_PAGE_SIZE, requestOffset);
      const next = page.items.map((item): HashtagEntry => item.kind === 'resource'
        ? { kind: 'resource', id: item.item.id, resource: item.item }
        : { kind: 'content', id: item.item.content.id, entry: toV2HomeEntry(item.item) });
      setEntries((current) => mergeEntries(reset ? [] : current, next));
      offset.current = page.nextOffset;
      const nextHasMore = page.hasMore && page.items.length > 0;
      hasMoreRef.current = nextHasMore;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Hashtag posts could not be loaded.');
      if (reset) requestedOffset.current = null;
    } finally {
      requestInFlight.current = false;
      setInitialLoading(false); setLoadingMore(false); setRefreshing(false);
    }
  }, [tag]);

  useEffect(() => {
    const timer = setTimeout(() => {
      offset.current = 0;
      hasMoreRef.current = true;
      requestedOffset.current = null;
      setEntries([]); setError('');
      void load(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const renderEntry = ({ item }: { item: HashtagEntry }) => {
    if (item.kind === 'resource') {
      return <ResourceCard resource={item.resource} compact feedRow onOpen={() => router.push(resourceReaderRoute(item.resource) as never)} />;
    }
    return <HomeFeedItem
      entry={item.entry}
      onOpen={() => router.push({ pathname: '/v2-content/[id]', params: { id: item.id } } as never)}
      onCardPress={() => router.push({ pathname: '/v2-content/[id]', params: { id: item.id } } as never)}
      onAuthor={() => { if (item.entry.kind === 'post') router.push(studentProfileRoute({ type: 'real', id: item.entry.data.author.id }) as never); }}
    />;
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header showBack showSearch={false} title={tag ? `#${tag}` : 'Hashtag posts'} hideGreeting />
      <FlatList
        data={entries}
        renderItem={renderEntry}
        keyExtractor={(item) => `${item.kind}:${item.id}`}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onEndReached={() => { void load(false); }}
        onEndReachedThreshold={0.55}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { offset.current = 0; hasMoreRef.current = true; void load(true); }} tintColor={Colors.primary} colors={[Colors.primary]} />}
        ListHeaderComponent={<View style={styles.heading}><Text style={styles.title}>Posts with #{tag}</Text></View>}
        ListEmptyComponent={initialLoading ? <FeedLoadingState /> : error ? <View style={styles.empty}><Ionicons name="cloud-offline-outline" size={28} color={Colors.textMuted}/><Text accessibilityRole="alert" style={styles.emptyText}>{error}</Text></View> : <View style={styles.empty}><Ionicons name="pricetag-outline" size={28} color={Colors.primary}/><Text style={styles.emptyTitle}>No posts found</Text><Text style={styles.emptyText}>There are no posts with this hashtag yet.</Text></View>}
        ListFooterComponent={loadingMore ? <View style={styles.footer}><ActivityIndicator color={Colors.primary}/></View> : <View style={styles.footer}/>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { width: '100%', maxWidth: 840, alignSelf: 'center', paddingBottom: 32 },
  heading: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 },
  title: { color: Colors.textPrimary, fontSize: 20, lineHeight: 26, fontWeight: Typography.bold },
  empty: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
  emptyTitle: { color: Colors.textSecondary, fontSize: 16, fontWeight: Typography.semiBold },
  emptyText: { color: Colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  footer: { height: 28, alignItems: 'center', justifyContent: 'center' },
});
