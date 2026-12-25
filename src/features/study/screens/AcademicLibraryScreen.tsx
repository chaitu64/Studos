import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams, usePathname, useScrollToTop } from 'expo-router';
import { FadeInSlide, ScalePressable } from '@/components/motion/MotionPrimitives';
import { StudyResourceSkeleton } from '@/components/ui/Skeleton';
import { safeBack } from '@/navigation/safeBack';
import { Ionicons } from '@expo/vector-icons';
import { StudyResource, StudyResourceType } from '@/types/index';
import { listStudyHubPdfPage, removeStudyResource, saveResource } from '@/services/resourceApi';
import { ResourceCard } from '@/features/study/components/ResourceCard';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import { Header } from '@/components/navigation/Header';
import { useAuth } from '@/context/AuthContext';
import { resourceReaderRoute } from '@/navigation/resourceReader';
import { subscribeStudyResourceChanges } from '@/services/shared/events/studyResourceEvents';
import { STUDY_RESOURCE_CATEGORIES } from '@/utils/studyResourceCategories';
import { useApp } from '@/context/AppContext';
import { confirmDestructiveAction, showActionError } from '@/utils/confirmDestructiveAction';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { v2AcademicResourceRepository } from '@/services/v2/academic/v2AcademicResourceRepository';
import { v2FeedRepository } from '@/services/v2/content/v2FeedRepository';
import { toV2AcademicResource } from '@/services/v2/academic/v2AcademicResourceAdapter';
import { appAlert } from '@/utils/appAlert';

const PAGE_SIZE = 24;
type Filters = { subject?: string; college?: string; degree?: string; studyYear?: number; semester?: string; category?: string };
type FilterDraft = { studyYear: string; semester: string; subject: string; college: string; branch: string };
const EMPTY_DRAFT: FilterDraft = { studyYear: '', semester: '', subject: '', college: '', branch: '' };
type LibraryRow =
  | { kind: 'branch'; key: string; label: string }
  | { kind: 'year'; key: string; label: string }
  | { kind: 'semester'; key: string; label: string }
  | { kind: 'resource'; key: string; resource: StudyResource };

const cleanGroupValue = (value: string | number | undefined) => String(value ?? '').trim() || 'Unspecified';

function numericPart(value: string) {
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
}

function sortGroupValues(left: string, right: string) {
  const leftNumber = numericPart(left);
  const rightNumber = numericPart(right);
  if (leftNumber !== rightNumber) return leftNumber - rightNumber;
  return left.localeCompare(right, undefined, { sensitivity: 'base', numeric: true });
}

function buildGroupedRows(resources: StudyResource[]): LibraryRow[] {
  const branches = new Map<string, Map<string, Map<string, StudyResource[]>>>();
  resources.forEach((resource) => {
    const branch = cleanGroupValue(resource.degree);
    const year = cleanGroupValue(resource.studyYear);
    const semester = cleanGroupValue(resource.semester);
    const years = branches.get(branch) || new Map<string, Map<string, StudyResource[]>>();
    const semesters = years.get(year) || new Map<string, StudyResource[]>();
    const rows = semesters.get(semester) || [];
    rows.push(resource);
    semesters.set(semester, rows);
    years.set(year, semesters);
    branches.set(branch, years);
  });

  const grouped: LibraryRow[] = [];
  [...branches.keys()].sort(sortGroupValues).forEach((branch) => {
    grouped.push({ kind: 'branch', key: `branch:${branch}`, label: branch === 'Unspecified' ? 'Branch not specified' : branch });
    const years = branches.get(branch) as Map<string, Map<string, StudyResource[]>>;
    [...years.keys()].sort(sortGroupValues).forEach((year) => {
      grouped.push({ kind: 'year', key: `branch:${branch}:year:${year}`, label: year === 'Unspecified' ? 'Year not specified' : `Year ${year.replace(/^year\s*/i, '')}` });
      const semesters = years.get(year) as Map<string, StudyResource[]>;
      [...semesters.keys()].sort(sortGroupValues).forEach((semester) => {
        grouped.push({ kind: 'semester', key: `branch:${branch}:year:${year}:semester:${semester}`, label: semester === 'Unspecified' ? 'Semester not specified' : `Semester ${semester.replace(/^(semester|sem)\s*/i, '')}` });
        (semesters.get(semester) as StudyResource[]).forEach((resource) => grouped.push({ kind: 'resource', key: `resource:${resource.id}`, resource }));
      });
    });
  });
  return grouped;
}

export default function AcademicLibraryScreen() {
  const v2StudyHub = isV2Enabled('V2_ACADEMIC_RESOURCES');
  const listRef = useRef<FlatList<LibraryRow>>(null);
  useScrollToTop(listRef); // tapping the Study tab while on Study scrolls back to the top
  const { session } = useAuth();
  const { user } = useApp();
  const pathname = usePathname();
  const routeParams = useLocalSearchParams<{ sharedResource?: string | string[] }>();
  const [items, setItems] = useState<StudyResource[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [serverTotal, setServerTotal] = useState(0);
  const [countAccurate, setCountAccurate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [subject, setSubject] = useState('');
  const [studyYear, setStudyYear] = useState('');
  const [semester, setSemester] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('');
  const [category, setCategory] = useState<StudyResourceType | 'all'>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState<FilterDraft>(EMPTY_DRAFT);
  const sequence = useRef(0);
  const handledSharedResource = useRef('');
  const focusedBefore = useRef(false);
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const [successNotice, setSuccessNotice] = useState('');
  const [recommendationReasons, setRecommendationReasons] = useState<Record<string, string>>({});
  const [recommendationMode, setRecommendationMode] = useState(false);
  const groupedRows = useMemo(() => buildGroupedRows(items), [items]);

  useEffect(() => {
    const sharedId = Array.isArray(routeParams.sharedResource) ? routeParams.sharedResource[0] : routeParams.sharedResource;
    if (!sharedId || handledSharedResource.current === sharedId) return;
    handledSharedResource.current = sharedId;
    const timer = setTimeout(() => {
      setSubject(''); setStudyYear(''); setSemester(''); setCollege(''); setBranch(''); setCategory('all');
      setSuccessNotice('PDF shared'); setRetry((value) => value + 1);
    }, 0);
    const hide = setTimeout(() => setSuccessNotice(''), 4500);
    return () => { clearTimeout(timer); clearTimeout(hide); };
  }, [routeParams.sharedResource]);

  useEffect(() => subscribeStudyResourceChanges(() => setRetry((value) => value + 1)), []);

  useFocusEffect(useCallback(() => {
    if (focusedBefore.current) setRetry((value) => value + 1);
    focusedBefore.current = true;
    return undefined;
  }, []));

  const requireAuth = useCallback(() => {
    if (session?.user.id) return true;
    appAlert('Sign in to save PDFs', 'Your saved resources stay with your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign in', onPress: () => router.push('/login' as never) },
    ]);
    return false;
  }, [session?.user.id]);

  const toggleBookmark = useCallback(async (resource: StudyResource) => {
    if (savingIds.has(resource.id)) return;
    if (!resource.isBookmarked && !requireAuth()) return;
    const wasSaved = Boolean(resource.isBookmarked);
    setItems((rows) => rows.map((row) => row.id === resource.id ? { ...row, isBookmarked: !wasSaved } : row));
    setSavingIds((ids) => new Set(ids).add(resource.id));
    try {
      await saveResource(resource.id, !wasSaved, resource.source === 'v2' ? 'v2' : 'legacy');
    } catch (cause) {
      setItems((rows) => rows.map((row) => row.id === resource.id ? { ...row, isBookmarked: wasSaved } : row));
      appAlert('Could not update saved resources', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setSavingIds((ids) => { const next = new Set(ids); next.delete(resource.id); return next; });
    }
  }, [requireAuth, savingIds]);

  const confirmDelete = useCallback((resource: StudyResource) => confirmDestructiveAction({
    title: 'Delete this PDF?',
    message: 'This removes the resource from Study Hub.',
    onConfirm: () => {
      void removeStudyResource(resource.id).then(() => {
        setItems((rows) => rows.filter((row) => row.id !== resource.id));
      }).catch((cause) => {
        showActionError('Could not delete PDF', cause instanceof Error ? cause.message : 'Please try again.');
      });
    },
  }), []);

  const filters: Filters = useMemo(() => ({
    subject: subject.trim() || undefined,
    college: college.trim() || undefined,
    degree: branch.trim() || undefined,
    studyYear: /^\d+$/.test(studyYear) ? Number(studyYear) : undefined,
    semester: semester.trim() || undefined,
    category,
  }), [subject, college, branch, studyYear, semester, category]);

  useEffect(() => {
    const current = ++sequence.current;
    let active = true;
    void Promise.resolve().then(async () => {
      setLoading(true); setError(''); setItems([]); setOffset(0); setHasMore(false); setCountAccurate(false); setServerTotal(0);
      try {
        if (v2StudyHub) {
          const hasExplicitFilters = Boolean(filters.subject || filters.college || filters.degree || filters.studyYear || filters.semester || filters.category !== 'all');
          if (!hasExplicitFilters) {
            try {
              const recommended = await v2FeedRepository.recommended({ surface: 'study', kind: 'resource', offset: 0, limit: PAGE_SIZE, refresh: retry > 0 });
              setRecommendationMode(true);
              const ids = recommended.items.filter((item) => item.content.content_type === 'resource').map((item) => item.content.id);
              const ranked = ids.length ? await v2AcademicResourceRepository.page({ ids, limit: PAGE_SIZE }) : null;
              if (!active || current !== sequence.current) return;
              const rows = new Map((ranked?.rows || []).map((row) => [row.content.id, toV2AcademicResource(row)]));
              setItems(ids.flatMap((id) => rows.has(id) ? [rows.get(id)!] : []));
              setRecommendationReasons(Object.fromEntries(recommended.items.filter((item) => item.recommendationReason).map((item) => [item.content.id, item.recommendationReason!])));
              setOffset(recommended.nextOffset); setHasMore(recommended.hasMore); setServerTotal(ids.length); setCountAccurate(false);
              return;
            } catch { setRecommendationReasons({}); setRecommendationMode(false); }
          } else { setRecommendationReasons({}); setRecommendationMode(false); }
          const loaded = await v2AcademicResourceRepository.page({ offset: 0, limit: PAGE_SIZE, subject: filters.subject, institution: filters.college, degree: filters.degree, studyYear: filters.studyYear, semester: filters.semester, resourceType: filters.category === 'all' ? undefined : filters.category });
          if (!active || current !== sequence.current) return;
          const nextItems = loaded.rows.map(toV2AcademicResource);
          setItems(nextItems); setOffset(loaded.rawCount || nextItems.length); setHasMore(loaded.hasMore); setServerTotal(loaded.total);
          setCountAccurate(!loaded.hasMore && loaded.total === nextItems.length && loaded.rawCount === nextItems.length);
        } else {
          const loaded = await listStudyHubPdfPage({ ...filters, offset: 0, limit: PAGE_SIZE });
          if (!active || current !== sequence.current) return;
          const nextItems = loaded.items;
          setItems(nextItems); setOffset(loaded.rawCount || nextItems.length); setHasMore(loaded.hasMore); setServerTotal(loaded.total);
          setCountAccurate(!loaded.hasMore && loaded.total === nextItems.length && (loaded.rawCount ?? nextItems.length) === nextItems.length);
        }
      } catch (cause) {
        if (active && current === sequence.current) setError(cause instanceof Error ? cause.message : 'Could not load study resources. Check your connection and retry.');
      } finally {
        if (active && current === sequence.current) { setLoading(false); setRefreshing(false); }
      }
    });
    return () => { active = false; };
  }, [filters, retry, v2StudyHub]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore || error) return;
    const current = sequence.current;
    setLoadingMore(true);
    try {
      if (v2StudyHub) {
        if (recommendationMode) {
          const recommended = await v2FeedRepository.recommended({ surface: 'study', kind: 'resource', offset, limit: PAGE_SIZE });
          const ids = recommended.items.filter((item) => item.content.content_type === 'resource').map((item) => item.content.id);
          const page = ids.length ? await v2AcademicResourceRepository.page({ ids, limit: PAGE_SIZE }) : null;
          if (current !== sequence.current) return;
          const map = new Map((page?.rows || []).map((row) => [row.content.id, toV2AcademicResource(row)]));
          const appended = ids.flatMap((id) => map.has(id) && !items.some((item) => item.id === id) ? [map.get(id)!] : []);
          setItems((previous) => [...previous, ...appended]); setOffset(recommended.nextOffset); setHasMore(recommended.hasMore);
          setRecommendationReasons((previous) => ({ ...previous, ...Object.fromEntries(recommended.items.filter((item) => item.recommendationReason).map((item) => [item.content.id, item.recommendationReason!])) }));
          return;
        }
        const page = await v2AcademicResourceRepository.page({ offset, limit: PAGE_SIZE, subject: filters.subject, institution: filters.college, degree: filters.degree, studyYear: filters.studyYear, semester: filters.semester, resourceType: filters.category === 'all' ? undefined : filters.category });
        if (current !== sequence.current) return;
        const loadedItems = page.rows.map(toV2AcademicResource);
        const seen = new Set(items.map((item) => item.id));
        const appended = loadedItems.filter((item) => !seen.has(item.id));
        const nextItems = [...items, ...appended];
        setItems(nextItems);
        setServerTotal(page.total);
        setCountAccurate(!page.hasMore && page.total === nextItems.length && page.rawCount === loadedItems.length);
        setOffset((previous) => previous + (page.rawCount || loadedItems.length));
        setHasMore(page.hasMore);
      } else {
        const page = await listStudyHubPdfPage({ ...filters, offset, limit: PAGE_SIZE });
        if (current !== sequence.current) return;
        const loadedItems = page.items;
        const seen = new Set(items.map((item) => item.id));
        const appended = loadedItems.filter((item) => !seen.has(item.id));
        const nextItems = [...items, ...appended];
        setItems(nextItems);
        setServerTotal(page.total);
        setCountAccurate(!page.hasMore && page.total === nextItems.length && (page.rawCount ?? loadedItems.length) === loadedItems.length);
        setOffset((previous) => previous + (page.rawCount || loadedItems.length));
        setHasMore(page.hasMore);
      }
    } catch (cause) {
      if (current === sequence.current) setError(cause instanceof Error ? cause.message : 'Could not load more resources.');
    } finally {
      if (current === sequence.current) setLoadingMore(false);
    }
  }, [filters, offset, loading, loadingMore, hasMore, error, items, recommendationMode, v2StudyHub]);

  const refresh = () => { setRefreshing(true); setRetry((value) => value + 1); };
  const activeFilterCount = [studyYear, semester, subject, college, branch].filter((value) => value.trim()).length + (category !== 'all' ? 1 : 0);
  const openFilterPanel = () => {
    setDraft({ studyYear, semester, subject, college, branch });
    setFiltersOpen(true);
  };
  const applyFilterDraft = () => {
    setStudyYear(draft.studyYear.trim()); setSemester(draft.semester.trim());
    setSubject(draft.subject.trim()); setCollege(draft.college.trim()); setBranch(draft.branch.trim());
    setFiltersOpen(false);
  };
  const resetAcademicDraft = () => setDraft({ ...EMPTY_DRAFT });
  const clearAll = () => { setStudyYear(''); setSemester(''); setSubject(''); setCollege(''); setBranch(''); setCategory('all'); setFiltersOpen(false); };
  const removeAppliedFilter = (key: keyof FilterDraft) => {
    if (key === 'studyYear') setStudyYear('');
    else if (key === 'semester') setSemester('');
    else if (key === 'subject') setSubject('');
    else if (key === 'college') setCollege('');
    else if (key === 'branch') setBranch('');
  };
  const useMyAcademicDetails = () => setDraft((current) => ({
    ...current,
    college: user.college || current.college,
    branch: user.branch || user.degree || current.branch,
    studyYear: user.studyYear || current.studyYear,
  }));

  const renderFilterField = (label: string, value: string, key: keyof FilterDraft, keyboardType?: 'number-pad') => (
    <View style={styles.fieldGroup} key={key}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.fieldInputRow}>
        <TextInput accessibilityLabel={label} value={value} onChangeText={(text) => setDraft((current) => ({ ...current, [key]: text }))} placeholder={`Any ${label.toLowerCase()}`} placeholderTextColor={Colors.textSubtle} keyboardType={keyboardType} style={styles.fieldInput} />
        {value ? <ScalePressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} onPress={() => setDraft((current) => ({ ...current, [key]: '' }))} style={styles.clearField}><Ionicons name="close-circle" size={18} color={Colors.textMuted} /></ScalePressable> : null}
      </View>
    </View>
  );

  const keyExtractor = useCallback((item: LibraryRow) => item.key, []);
  const renderResourceItem = useCallback(
      ({ item, index }: { item: LibraryRow; index: number }) => {
        if (item.kind === 'branch') return <View style={[styles.groupHeader, styles.branchHeader]}><Text style={styles.branchHeaderText}>{item.label}</Text></View>;
        if (item.kind === 'year') return <View style={[styles.groupHeader, styles.yearHeader]}><Text style={styles.yearHeaderText}>{item.label}</Text></View>;
        if (item.kind === 'semester') return <View style={[styles.groupHeader, styles.semesterHeader]}><Text style={styles.semesterHeaderText}>{item.label}</Text></View>;
        const resource = item.resource;
        const card = <View>{recommendationReasons[resource.id] ? <Text style={{ color: Colors.textMuted, fontSize: 10, marginBottom: 3, marginLeft: 4 }}>{recommendationReasons[resource.id]}</Text> : null}<ResourceCard
          compact
          feedRow
          resource={resource}
          onOpen={() => router.push(resourceReaderRoute(resource))}
          onBookmark={() => { void toggleBookmark(resource); }}
          onEdit={!v2StudyHub && resource.uploader.id === session?.user.id ? () => router.push({ pathname: '/share-resource', params: { id: resource.id } } as never) : undefined}
          onDelete={!v2StudyHub && resource.uploader.id === session?.user.id ? () => confirmDelete(resource) : undefined}
        /></View>;
      // Only the first screenful animates in, so long lists stay cheap.
      return index < 6 ? <FadeInSlide delay={index * 45} distance={10}>{card}</FadeInSlide> : card;
    },
    [confirmDelete, recommendationReasons, session?.user.id, toggleBookmark, v2StudyHub],
  );

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Header hideGreeting searchPosition="right" />
    <FlatList
      ref={listRef}
      data={groupedRows}
      keyExtractor={keyExtractor}
      renderItem={renderResourceItem}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      updateCellsBatchingPeriod={40}
      windowSize={5}
      removeClippedSubviews={Platform.OS !== 'web'}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<View style={styles.listHeader}>
        <View style={styles.toolbar}>
          {pathname.includes('academic-library') ? <ScalePressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => safeBack()} style={styles.back}><Ionicons name="arrow-back" size={20} color="#FFFFFF" /></ScalePressable> : null}
          <ScrollView horizontal style={styles.categoryScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryGroup} accessibilityLabel="Resource categories">
            {STUDY_RESOURCE_CATEGORIES.filter((entry) => ['all', 'notes', 'previous_paper', 'important_questions'].includes(entry.value)).map((entry) => {
              const label = entry.value === 'previous_paper' ? 'Past Papers' : entry.label;
              return <ScalePressable key={entry.value} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: category === entry.value }} onPress={() => setCategory(entry.value)} style={[styles.category, category === entry.value && styles.categorySelected]}><Text style={[styles.categoryText, category === entry.value && styles.categoryTextSelected]}>{label}</Text></ScalePressable>;
            })}
          </ScrollView>
          <ScalePressable accessibilityRole="button" accessibilityLabel="Upload study resource" accessibilityHint="Opens the Study PDF upload form" onPress={() => router.push({ pathname: '/share-resource', params: { source: 'v2' } } as never)} style={styles.addButton}><Ionicons name="add" size={21} color={Colors.textOnPrimary}/></ScalePressable>
          <ScalePressable accessibilityRole="button" accessibilityLabel="Open Study Hub" accessibilityHint="Open your private study group" onPress={() => router.push('/study-hub' as never)} style={styles.filterButton}><Ionicons name="people-outline" size={20} color={Colors.textSecondary}/></ScalePressable>
          <ScalePressable accessibilityRole="button" accessibilityLabel={activeFilterCount ? `Filters, ${activeFilterCount} active` : 'Academic filters'} accessibilityHint="Filter by branch, year, semester, subject or college" accessibilityState={{ expanded: filtersOpen }} onPress={openFilterPanel} style={[styles.filterButton, activeFilterCount > 0 && styles.filterButtonActive]}>
            <Ionicons name="options-outline" size={20} color={activeFilterCount ? Colors.textPrimary : Colors.textSecondary} />
          </ScalePressable>
        </View>
        {successNotice ? <View accessibilityRole="status" style={styles.successNotice}><Ionicons name="checkmark-circle" size={16} color={Colors.primary}/><Text style={styles.successNoticeText}>{successNotice}</Text></View> : null}
        {!loading && countAccurate ? <Text accessibilityRole="text" style={styles.countText}>{serverTotal} {serverTotal === 1 ? 'resource' : activeFilterCount ? 'results' : 'resources'}</Text> : null}
        {activeFilterCount > 0 ? <View style={styles.activeFilters}>
          {category !== 'all' ? <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${STUDY_RESOURCE_CATEGORIES.find((entry) => entry.value === category)?.label} category filter`} onPress={() => setCategory('all')} style={styles.appliedChip}><Text style={styles.appliedChipText}>{STUDY_RESOURCE_CATEGORIES.find((entry) => entry.value === category)?.label} ×</Text></Pressable> : null}
          {([['studyYear', studyYear && `Year ${studyYear}`], ['semester', semester && `Semester ${semester}`], ['subject', subject && `Subject: ${subject}`], ['college', college && `College: ${college}`], ['branch', branch && `Branch: ${branch}`]] as const).filter((entry) => Boolean(entry[1])).map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Remove ${label} filter`} onPress={() => removeAppliedFilter(key)} style={styles.appliedChip}><Text numberOfLines={1} style={styles.appliedChipText}>{label} ×</Text></Pressable>)}
          <ScalePressable accessibilityRole="button" onPress={clearAll} style={styles.clearAllButton}><Text style={styles.clearAllText}>Clear all</Text></ScalePressable>
        </View> : null}
        {error && items.length ? <View style={styles.inlineError}><Text accessibilityRole="alert" style={styles.stateText}>{error}</Text><ScalePressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)}><Text style={styles.retryText}>Retry</Text></ScalePressable></View> : null}
      </View>}
      ListEmptyComponent={loading ? <StudyResourceSkeleton count={6} /> : error ? <View style={styles.state}><Ionicons name="cloud-offline-outline" size={30} color={Colors.textMuted} /><Text accessibilityRole="alert" style={styles.stateText}>{error}</Text><ScalePressable accessibilityRole="button" style={styles.retryButton} onPress={() => setRetry((value) => value + 1)}><Text style={styles.retryText}>Retry</Text></ScalePressable></View> : <View style={styles.state}><Text style={styles.stateText}>{activeFilterCount > 0 || category !== 'all' ? 'No matching resources' : 'No study resources yet'}</Text>{activeFilterCount > 0 || category !== 'all' ? <ScalePressable accessibilityRole="button" onPress={clearAll}><Text style={styles.retryText}>Clear all</Text></ScalePressable> : <ScalePressable accessibilityRole="button" style={styles.retryButton} onPress={() => router.push({ pathname: '/share-resource', params: { source: 'v2' } } as never)}><Text style={styles.retryText}>Add study resource</Text></ScalePressable>}</View>}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={Colors.primary} style={{ padding: 20 }} /> : hasMore ? <ScalePressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.loadMore}><Text style={styles.retryText}>Load more resources</Text></ScalePressable> : undefined}
      onEndReached={() => void loadMore()}
      onEndReachedThreshold={0.45}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
    />

    <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}>
      <KeyboardAvoidingView style={styles.sheetScrim} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close filters" style={StyleSheet.absoluteFill} onPress={() => setFiltersOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.panelHeader}><Text style={styles.panelTitle}>Filters</Text><ScalePressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={() => setFiltersOpen(false)} style={styles.closeButton}><Ionicons name="close" size={21} color={Colors.textSecondary} /></ScalePressable></View>
          {user.college || user.branch || user.degree || user.studyYear ? <ScalePressable accessibilityRole="button" onPress={useMyAcademicDetails} style={styles.useProfile}><Ionicons name="person-outline" size={15} color={Colors.primary}/><Text style={styles.useProfileText}>Use my academic details</Text></ScalePressable> : null}
          <ScrollView style={styles.filterFields} keyboardShouldPersistTaps="handled">
            {renderFilterField('Study Year', draft.studyYear, 'studyYear', 'number-pad')}
            {renderFilterField('Semester', draft.semester, 'semester')}
            {renderFilterField('Subject', draft.subject, 'subject')}
            {renderFilterField('College', draft.college, 'college')}
            {renderFilterField('Branch', draft.branch, 'branch')}
          </ScrollView>
          <View style={styles.sheetActions}>
            <ScalePressable accessibilityRole="button" onPress={resetAcademicDraft} style={styles.resetButton}><Text style={styles.resetText}>Reset academic filters</Text></ScalePressable>
            <ScalePressable accessibilityRole="button" onPress={applyFilterDraft} style={styles.applyButton}><Text style={styles.applyText}>Apply Filters</Text></ScalePressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 12, paddingBottom: 112 },
  listHeader: { width: '100%', maxWidth: 816, alignSelf: 'center', paddingHorizontal: 4 },
  groupHeader: { width: '100%', maxWidth: 816, alignSelf: 'center' },
  branchHeader: { marginTop: 18, marginBottom: 5, paddingHorizontal: 14, paddingVertical: 11, borderRadius: BorderRadius.md, backgroundColor: Colors.primarySubtle, borderWidth: 1, borderColor: Colors.primaryBorder },
  branchHeaderText: { color: Colors.primary, fontSize: 16, fontWeight: Typography.bold },
  yearHeader: { marginTop: 9, marginBottom: 3, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  yearHeaderText: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold },
  semesterHeader: { marginTop: 5, marginBottom: 2, paddingHorizontal: 12, paddingVertical: 6 },
  semesterHeaderText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold },
  toolbar: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 8 },
  categoryScroll: { flex: 1, minWidth: 0 },
  successNotice: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8, paddingHorizontal: 11, borderRadius: BorderRadius.md, backgroundColor: Colors.primarySubtle },
  successNoticeText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  addButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.md, backgroundColor: Colors.primary },
  back: { width: 44, height: 44, borderRadius: BorderRadius.md, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  categoryGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12, paddingVertical: 8 },
  category: { flexShrink: 0, minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  categorySelected: { backgroundColor: Colors.white, borderColor: Colors.white },
  categoryText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold },
  categoryTextSelected: { color: Colors.textOnWhite, fontWeight: '700' },
  filterButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surface },
  filterButtonActive: { borderColor: Colors.white, backgroundColor: Colors.surfaceElevated },
  activeFilters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 5, paddingBottom: 3 },
  appliedChip: { maxWidth: '100%', minHeight: 30, justifyContent: 'center', paddingHorizontal: 9, borderRadius: BorderRadius.full, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  appliedChipText: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.medium },
  clearAllButton: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 5 },
  clearAllText: { color: Colors.textPrimary, fontSize: 11, fontWeight: Typography.semiBold },
  countText: { color: Colors.textMuted, fontSize: 11, marginTop: 1, marginBottom: 5 },
  inlineError: { borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.error, backgroundColor: Colors.errorSubtle, padding: 12, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  state: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 36, paddingHorizontal: 24, backgroundColor: Colors.surface, borderRadius: 18, borderWidth: 1, borderColor: Colors.border },
  stateText: { color: Colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 21 },
  retryButton: { backgroundColor: Colors.primary, minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 11 },
  retryText: { color: Colors.textOnPrimary, fontWeight: Typography.bold, fontSize: 13 },
  loadMore: { backgroundColor: Colors.surface, minHeight: 48, padding: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 12, marginTop: 10, borderWidth: 1, borderColor: Colors.border },
  panelHeader: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelTitle: { color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: Typography.semiBold },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.md, backgroundColor: Colors.surfaceElevated },
  useProfile: { minHeight: 38, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: BorderRadius.full, backgroundColor: Colors.primarySubtle },
  useProfileText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold },
  sheetScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay },
  sheet: { maxHeight: '88%', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  sheetHandle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 2, marginBottom: 8, backgroundColor: Colors.borderLight },
  filterFields: { gap: 10, paddingTop: 10 },
  fieldGroup: { gap: 5 },
  fieldLabel: { color: Colors.textSecondary, fontSize: Typography.caption, fontWeight: Typography.semiBold },
  fieldInputRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surfaceElevated },
  fieldInput: { flex: 1, minWidth: 0, minHeight: 44, color: Colors.textPrimary, paddingHorizontal: 12, fontSize: Typography.subhead },
  clearField: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  sheetActions: { flexDirection: 'row', gap: 10, paddingTop: 18 },
  resetButton: { minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surfaceElevated },
  resetText: { color: Colors.textSecondary, fontSize: Typography.subhead, fontWeight: Typography.semiBold },
  applyButton: { minHeight: 48, flex: 1.5, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.primaryBorder, borderRadius: BorderRadius.md, backgroundColor: Colors.primary },
  applyText: { color: Colors.textOnPrimary, fontSize: Typography.subhead, fontWeight: Typography.semiBold },
});
