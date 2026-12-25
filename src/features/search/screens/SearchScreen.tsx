import React, { useEffect, useRef, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography, BorderRadius } from '@/constants/theme';
import { Avatar } from '@/components/ui/Avatar';
import { SearchField } from '@/components/ui/SearchField';
import { ListRowSkeleton } from '@/components/ui/Skeleton';
import { useApp } from '@/context/AppContext';
import { studentDirectoryService } from '@/services/studentDirectoryService';
import { sharedContentService } from '@/services/sharedContentService';
import { supabaseConfigured } from '@/services/shared/supabase';
import { ChatRoom, StudentDirectoryProfile, StudyResource } from '@/types/index';
import { studentCommunityService, StudentHelpRequest, StudentProblem, StudentTeamOpening } from '@/services/studentCommunityService';
import { studentServicesService } from '@/services/studentServicesService';
import type { StudentService } from '@/services/homeDiscoveryData';
import { listStudyResources } from '@/services/resourceApi';
import { subscribeStudyResourceChanges } from '@/services/shared/events/studyResourceEvents';
import { visibleSearchResultCount } from '@/utils/globalSearch';
import { v2ProfileHistoryService } from '@/services/v2/profile/v2ProfileHistoryService';
import { resourceReaderRoute } from '@/navigation/resourceReader';
import { HashtagText } from '@/components/ui/HashtagText';
import { normalizeHashtag, normalizeHashtagList } from '@/utils/hashtag';

const SEARCH_TABS = ['All', 'Students', 'Ideas', 'Problems', 'Help requests', 'Openings', 'Services', 'Study resources', 'Posts', 'Teams', 'Rooms'];

type SearchResultRowProps = {
  title: string;
  subtitle?: string;
  onPress: () => void;
  avatar?: { uri?: string; name: string; isVerified?: boolean };
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  metadata?: string;
};

function SearchResultRow({ title, subtitle, onPress, avatar, icon, metadata }: SearchResultRowProps) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.72}
      style={styles.resultRow}
      onPress={onPress}
    >
      {avatar ? (
        <Avatar uri={avatar.uri} name={avatar.name} size={38} isVerified={avatar.isVerified} />
      ) : (
        <View style={styles.resultIcon}>
          <Ionicons name={icon || 'search-outline'} size={20} color={Colors.primary} />
        </View>
      )}
      <View style={styles.resultInfo}>
        <HashtagText style={styles.resultName} numberOfLines={2}>{title}</HashtagText>
        {subtitle ? <HashtagText style={styles.resultSub} numberOfLines={2}>{subtitle}</HashtagText> : null}
      </View>
      {metadata ? <Text style={styles.resultMeta} numberOfLines={1}>{metadata}</Text> : null}
      <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
    </TouchableOpacity>
  );
}

export default function GlobalSearchScreen() {
  const { user, ideas, communityPosts, teams, dataErrors, isLoading: appLoading } = useApp();
  const params = useLocalSearchParams<{ q?: string; tab?: string }>();
  const paramQuery = Array.isArray(params.q) ? params.q[0] : params.q || '';
  const rawParamTab = Array.isArray(params.tab) ? params.tab[0] : params.tab || '';
  const paramTab = SEARCH_TABS.includes(rawParamTab) ? rawParamTab : '';
  const initialParamRef = useRef(paramQuery);
  const initialTabRef = useRef(paramTab);
  const [students, setStudents] = useState<StudentDirectoryProfile[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentOpenOnly, setStudentOpenOnly] = useState(false);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loadErrorDetails, setLoadErrorDetails] = useState<Record<string, string>>({});
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    const loadingTimer = setTimeout(() => { if (active) setStudentsLoading(true); }, 0);
    void Promise.allSettled([
      studentDirectoryService.list({ limit: 500, completedOnly: true, excludeAuthUserId: user?.id || undefined }),
      supabaseConfigured ? sharedContentService.chatRooms() : Promise.resolve([]),
    ]).then((results) => {
      if (!active) return;
      clearTimeout(loadingTimer);
      setStudentsLoading(false);
      if (results[0].status === 'fulfilled') setStudents(results[0].value.students);
      else setStudents([]);
      if (results[1].status === 'fulfilled') setRooms(results[1].value);
      else setRooms([]);
      const failures: string[] = [];
      const details: Record<string, string> = {};
      results.forEach((result, index) => {
        if (result.status !== 'rejected') return;
        const source = index === 0 ? 'Students' : 'Rooms';
        const reason = result.reason as { code?: string; message?: string } | null;
        failures.push(source);
        details[source] = [reason?.message, reason?.code ? `Supabase ${reason.code}` : ''].filter(Boolean).join(' · ') || 'Request failed.';
        if (__DEV__) console.warn('[Global search] Source failed to load.', { source, code: reason?.code || 'unknown' });
      });
      setLoadError(failures.join(', '));
      setLoadErrorDetails(details);
    });
    return () => { active = false; clearTimeout(loadingTimer); };
  }, [reload, user?.id]);
  const [query, setQuery] = useState(paramQuery);
  useEffect(() => {
    if (!paramQuery || paramQuery === initialParamRef.current) return;
    initialParamRef.current = paramQuery;
    const timer = setTimeout(() => setQuery(paramQuery), 0);
    return () => clearTimeout(timer);
  }, [paramQuery]);
  const [selectedTab, setSelectedTab] = useState(paramTab || 'All');
  useEffect(() => {
    if (!paramTab || paramTab === initialTabRef.current) return;
    initialTabRef.current = paramTab;
    const timer = setTimeout(() => setSelectedTab(paramTab), 0);
    return () => clearTimeout(timer);
  }, [paramTab]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [problems, setProblems] = useState<StudentProblem[]>([]);
  const [helpRequests, setHelpRequests] = useState<StudentHelpRequest[]>([]);
  const [openings, setOpenings] = useState<StudentTeamOpening[]>([]);
  const [serviceRows, setServiceRows] = useState<StudentService[]>([]);
  const [resources, setResources] = useState<StudyResource[]>([]);
  const [sourceErrors, setSourceErrors] = useState<string[]>([]);
  const [sourceErrorDetails, setSourceErrorDetails] = useState<Record<string, string>>({});
  const [searchingSources, setSearchingSources] = useState(false);
  // These lists do not depend on the query, so one fetch serves every search until a reload.
  const sharedSources = useRef<{ reload: number; lists: Promise<PromiseSettledResult<unknown>[]> } | null>(null);

  const q = query.trim().toLowerCase();
  const hashtagQuery = query.trim().startsWith('#') ? normalizeHashtag(query).toLowerCase() : '';

  useEffect(() => subscribeStudyResourceChanges(() => {
    setLoadError('');
    setLoadErrorDetails({});
    setSourceErrors([]);
    setSourceErrorDetails({});
    setSearchingSources(Boolean(q));
    setReload((value) => value + 1);
  }), [q]);

  useEffect(() => {
    let active = true;
    if (!q) return () => { active = false; };

    const requestTimer = setTimeout(() => {
      if (sharedSources.current?.reload !== reload) {
        sharedSources.current = { reload, lists: Promise.allSettled([
          studentCommunityService.problems(), studentCommunityService.helpRequests(), studentCommunityService.teamOpenings(),
          studentServicesService.listDiscoverable(),
        ]) };
      }
      void Promise.all([
        sharedSources.current.lists, Promise.allSettled([listStudyResources({ search: q, limit: 30 })]),
      ]).then(([lists, resourceResults]) => {
        // Do not keep a failed load: the next search tries again.
        if (lists.some((result) => result.status === 'rejected')) sharedSources.current = null;
        if (!active) return;
        const results = [...lists, ...resourceResults];
        const names = ['Problems', 'Help requests', 'Team openings', 'Services', 'Study resources'];
        const errors: string[] = [];
        const details: Record<string, string> = {};
        const value = <T,>(index: number): T[] => {
          const result = results[index];
          if (result.status === 'rejected') {
            errors.push(names[index]);
            const reason = result.reason as { code?: string; message?: string } | null;
            details[names[index]] = [reason?.message, reason?.code ? `Supabase ${reason.code}` : ''].filter(Boolean).join(' · ') || 'Request failed.';
            if (__DEV__) {
              console.warn('[Global search] Source failed to search.', { source: names[index], code: reason?.code || 'unknown' });
            }
            return [];
          }
          return result.value as T[];
        };
        setProblems(value<StudentProblem>(0)); setHelpRequests(value<StudentHelpRequest>(1)); setOpenings(value<StudentTeamOpening>(2)); setServiceRows(value<StudentService>(3)); setResources(value<StudyResource>(4));
        setSourceErrors(errors); setSourceErrorDetails(details); setSearchingSources(false);
      });
    }, 280);
    return () => { active = false; clearTimeout(requestTimer); };
  }, [q, reload]);

  // Search Results
  const matchedStudents = students.filter((s) => {
    if (selectedTab === 'Students' && studentOpenOnly && !s.openToTeams) return false;
    if (!q) return true;
    const usernameTerm = q.replace(/^@/, '');
    return (
      s.name.toLowerCase().includes(q) ||
      Boolean(s.username?.toLowerCase().includes(usernameTerm)) ||
      s.college.toLowerCase().includes(q) ||
      (s.branch || '').toLowerCase().includes(q) ||
      formatAcademicInfo({ branch: s.branch, degree: s.degree }).toLowerCase().includes(q) ||
      (s.studyYear || '').toLowerCase().includes(q) ||
      s.skills.some((sk) => sk.toLowerCase().includes(q)) ||
      s.interests.some((item) => item.toLowerCase().includes(q))
    );
  });

  const matchedIdeas = ideas.filter(
    (i) =>
      i.title.toLowerCase().includes(q) ||
      i.tagline.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q)
  );

  const matchedPosts = communityPosts.filter((post) => {
    const tags = normalizeHashtagList(post.tags || []);
    if (hashtagQuery) return tags.some((tag) => tag.toLowerCase() === hashtagQuery);
    return `${post.title} ${post.content} ${post.author.name} ${post.category || ''} ${tags.join(' ')}`.toLowerCase().includes(q);
  });

  const matchedTeams = teams.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.tagline.toLowerCase().includes(q) ||
      t.projectDomain.toLowerCase().includes(q)
  );

  const matchedRooms = rooms.filter(
    (r) =>
      r.title.toLowerCase().includes(q) ||
      r.topic.toLowerCase().includes(q)
  );
  const matchedProblems = q ? problems.filter((item) => `${item.title} ${item.description} ${item.category} ${item.tags.join(' ')} ${item.author.name}`.toLowerCase().includes(q)) : [];
  const matchedHelp = q ? helpRequests.filter((item) => `${item.title} ${item.description} ${item.category} ${item.helpType} ${item.skillsNeeded.join(' ')} ${item.author.name}`.toLowerCase().includes(q)) : [];
  const matchedOpenings = q ? openings.filter((item) => `${item.eventName} ${item.roleTitle} ${item.description} ${item.skillsNeeded.join(' ')} ${item.author.name}`.toLowerCase().includes(q)) : [];
  const matchedServices = q ? serviceRows.filter((item) => `${item.title} ${item.description} ${item.category} ${item.provider.name}`.toLowerCase().includes(q)) : [];
  const matchedResources = q ? resources.filter((item) => `${item.title} ${item.subject} ${item.description} ${item.type}`.toLowerCase().includes(q)) : [];

  const totalResults =
    (q ? matchedStudents.length : 0) +
    (q ? matchedPosts.length : 0) +
    (q ? matchedIdeas.length : 0) +
    (q ? matchedTeams.length : 0) +
    (q ? matchedRooms.length : 0) + matchedProblems.length + matchedHelp.length + matchedOpenings.length + matchedServices.length + matchedResources.length;
  const appSourceErrors = ['students', 'ideas', 'teams', 'posts'].filter((key) => dataErrors[key]);
  const unavailableSources = [...new Set([...sourceErrors, ...loadError.split(', ').filter(Boolean), ...appSourceErrors.map((key) => `${key} data`)])];
  const categoryErrorSources: Record<string, string[]> = {
    Students: ['Students', 'students data'],
    Ideas: ['ideas data'],
    Problems: ['Problems'],
    'Help requests': ['Help requests'],
    Openings: ['Team openings'],
    Services: ['Services'],
    'Study resources': ['Study resources'],
    Posts: ['posts data'],
    Teams: ['teams data'],
    Rooms: ['Rooms'],
  };
  const selectedSourceErrors = selectedTab === 'All'
    ? unavailableSources
    : unavailableSources.filter((source) => categoryErrorSources[selectedTab]?.includes(source));
  const selectedSourceErrorDetails = selectedSourceErrors.map((source) => {
    if (sourceErrorDetails[source]) return `${source}: ${sourceErrorDetails[source]}`;
    if (loadErrorDetails[source]) return `${source}: ${loadErrorDetails[source]}`;
    const dataKey = source.endsWith(' data') ? source.slice(0, -5) : '';
    return dataKey && dataErrors[dataKey] ? `${source}: ${dataErrors[dataKey]}` : '';
  }).filter(Boolean);
  const visibleResultCount = visibleSearchResultCount(selectedTab, {
    Students: matchedStudents.length,
    Posts: matchedPosts.length,
    Ideas: matchedIdeas.length,
    Teams: matchedTeams.length,
    Problems: matchedProblems.length,
    'Help requests': matchedHelp.length,
    Openings: matchedOpenings.length,
    Services: matchedServices.length,
    'Study resources': matchedResources.length,
    Rooms: matchedRooms.length,
  }, totalResults);
  const isSearchLoading = selectedTab === 'Students'
    ? studentsLoading && matchedStudents.length === 0
    : searchingSources || (appLoading && totalResults === 0);

  const updateQuery = (value: string) => {
    setQuery(value);
    setSearchingSources(Boolean(value.trim()));
    setSourceErrors([]);
    setSourceErrorDetails({});
  };
  const retrySearch = () => {
    setStudentsLoading(true);
    setLoadError('');
    setLoadErrorDetails({});
    setSourceErrors([]);
    setSourceErrorDetails({});
    setSearchingSources(Boolean(q));
    setReload((value) => value + 1);
  };
  const rememberRecentSearch = (term: string) => {
    const normalizedTerm = term.trim();
    if (!normalizedTerm) return;
    void v2ProfileHistoryService.recordSearch(normalizedTerm).catch(() => undefined);
    setRecentSearches((previous) => [
      normalizedTerm,
      ...previous.filter((item) => item.toLowerCase() !== normalizedTerm.toLowerCase()),
    ].slice(0, 5));
  };
  const handleSelectKeyword = (kw: string) => {
    updateQuery(kw);
    rememberRecentSearch(kw);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.searchBarRow}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.backBtn}
          onPress={() => safeBack()}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>

        <SearchField
          accessibilityLabel={selectedTab === 'Students' ? 'Search profiles' : 'Search STUDOS'}
          autoFocus={paramTab !== 'Students'}
          placeholder={selectedTab === 'Students' ? 'Search profiles by name, college, skills...' : 'Search people, ideas, services...'}
          value={query}
          onChangeText={updateQuery}
          onSubmitEditing={() => rememberRecentSearch(query)}
          style={styles.searchField}
        />
      </View>

      <View style={styles.tabsRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScroll}
        >
          {SEARCH_TABS.map((tab) => (
            <TouchableOpacity
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: selectedTab === tab }}
              aria-selected={selectedTab === tab}
              style={[styles.segment, selectedTab === tab && styles.segmentActive]}
              onPress={() => setSelectedTab(tab)}
            >
              <Text style={[styles.segmentText, selectedTab === tab && styles.segmentTextActive]}>{tab}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {q && !isSearchLoading && visibleResultCount > 0 && selectedSourceErrors.length > 0 ? (
          <View style={styles.partialNotice}>
            <Ionicons name="cloud-offline-outline" size={17} color={Colors.textMuted} />
            <View style={styles.partialCopy}>
              <Text style={styles.partialText}>
                Some sources could not be searched ({selectedSourceErrors.join(', ')}). Other results are shown from available sources.
              </Text>
              {selectedSourceErrorDetails.length ? <Text style={styles.partialDetails}>{selectedSourceErrorDetails.join('\n')}</Text> : null}
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Retry search"
              style={styles.retryAction}
              onPress={retrySearch}
            >
              <Text style={styles.loadErrorAction}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {selectedTab === 'Students' ? (
          <View style={styles.studentFilterBar}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: !studentOpenOnly }}
              style={[styles.studentFilterPill, !studentOpenOnly && styles.studentFilterPillActive]}
              onPress={() => setStudentOpenOnly(false)}
            >
              <Text style={[styles.studentFilterText, !studentOpenOnly && styles.studentFilterTextActive]}>All profiles</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: studentOpenOnly }}
              style={[styles.studentFilterPill, studentOpenOnly && styles.studentFilterPillActive]}
              onPress={() => setStudentOpenOnly(true)}
            >
              <Text style={[styles.studentFilterText, studentOpenOnly && styles.studentFilterTextActive]}>Open to teams</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {!q && selectedTab !== 'Students' ? (
          <View style={styles.emptyStateContainer}>
            {recentSearches.length > 0 ? (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionHeaderTitle}>Recent searches</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.clearRecentButton}
                    onPress={() => setRecentSearches([])}
                  >
                    <Text style={styles.clearBtnText}>Clear</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.keywordsWrap}>
                  {recentSearches.map((kw) => (
                    <TouchableOpacity
                      key={kw}
                      accessibilityRole="button"
                      accessibilityLabel={`Search ${kw}`}
                      style={styles.recentItem}
                      onPress={() => handleSelectKeyword(kw)}
                    >
                      <Ionicons name="time-outline" size={14} color={Colors.textMuted} />
                      <Text style={styles.recentItemText}>{kw}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.searchHint}>
              <Ionicons name="search-outline" size={21} color={Colors.primary} />
              <View style={styles.searchHintCopy}>
                <Text style={styles.searchHintTitle}>Search your campus</Text>
                <Text style={styles.searchHintText}>
                  Find classmates, projects, study resources, services, and more.
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.browseProfilesButton}
                  onPress={() => setSelectedTab('Students')}
                >
                  <Ionicons name="people-outline" size={15} color={Colors.primary} />
                  <Text style={styles.browseProfilesText}>Browse available profiles</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : isSearchLoading ? (
          <ListRowSkeleton count={5} avatarSize={38} lines={2} showTrailing trailingWidth={54} />
        ) : visibleResultCount === 0 ? (
          selectedSourceErrors.length > 0 ? (
            <View style={styles.searchState}>
              <Ionicons name="cloud-offline-outline" size={24} color={Colors.textMuted} />
              <Text style={styles.searchStateTitle}>
                {selectedTab === 'All' ? 'Some sources could not be searched' : `${selectedTab} could not be loaded`}
              </Text>
              <Text style={styles.searchStateDescription}>
                {selectedTab === 'All'
                  ? `No matches were found in available sources. We could not search ${selectedSourceErrors.join(', ')}.`
                  : `We could not load ${selectedSourceErrors.join(', ')}. Check your connection and try again.`}
              </Text>
              <View style={styles.emptyActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.retryButton}
                  onPress={retrySearch}
                >
                  <Ionicons name="refresh-outline" size={17} color={Colors.textPrimary} />
                  <Text style={styles.retryButtonText}>Try again</Text>
                </TouchableOpacity>
                {q ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.emptyAction}
                    onPress={() => selectedTab === 'All' ? updateQuery('') : setSelectedTab('All')}
                  >
                    <Text style={styles.emptyActionText}>
                      {selectedTab === 'All' ? 'Clear search' : 'Search all categories'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.searchState}>
              <Ionicons name={q ? 'search-outline' : 'people-outline'} size={24} color={Colors.textMuted} />
              <Text style={styles.searchStateTitle}>
                {!q && selectedTab === 'Students'
                  ? studentOpenOnly ? 'No students open to teams' : 'No available profiles yet'
                  : `No ${selectedTab === 'All' ? 'results' : selectedTab.toLowerCase()} found`}
              </Text>
              <Text style={styles.searchStateDescription}>
                {!q && selectedTab === 'Students'
                  ? studentOpenOnly
                    ? 'Switch to All profiles to browse every student on StudOS.'
                    : 'Student profiles will appear here as members complete onboarding.'
                  : `Nothing matches "${query}". Try another term or browse a different category.`}
              </Text>
              <View style={styles.emptyActions}>
                {q ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.emptyAction}
                    onPress={() => updateQuery('')}
                  >
                    <Text style={styles.emptyActionText}>Clear search</Text>
                  </TouchableOpacity>
                ) : null}
                {selectedTab === 'Students' && studentOpenOnly ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.emptyAction}
                    onPress={() => setStudentOpenOnly(false)}
                  >
                    <Text style={styles.emptyActionText}>Show all profiles</Text>
                  </TouchableOpacity>
                ) : null}
                {selectedTab !== 'All' && q ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.emptyAction}
                    onPress={() => setSelectedTab('All')}
                  >
                    <Text style={styles.emptyActionText}>Search all categories</Text>
                  </TouchableOpacity>
                ) : !q && selectedTab === 'Students' && !studentOpenOnly ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.retryButton}
                    onPress={retrySearch}
                  >
                    <Ionicons name="refresh-outline" size={17} color={Colors.textPrimary} />
                    <Text style={styles.retryButtonText}>Refresh</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          )
        ) : (
          <View style={styles.resultsContainer}>
            {selectedTab !== 'All' ? (
              <Text style={styles.resultCount}>
                {selectedTab === 'Students' && !q
                  ? `${visibleResultCount} available ${visibleResultCount === 1 ? 'profile' : 'profiles'}`
                  : `${visibleResultCount} ${visibleResultCount === 1 ? 'result' : 'results'}`}
              </Text>
            ) : null}
            {(selectedTab === 'All' || selectedTab === 'Students') && matchedStudents.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Students · {matchedStudents.length}</Text> : null}
                {matchedStudents.map((s) => {
                  const academic = formatAcademicInfo({ college: s.college, branch: s.branch, degree: s.degree }) || 'Student';
                  const skills = s.skills.length ? s.skills.slice(0, 3).join(' · ') : '';
                  const subtitle = [s.username ? `@${s.username}` : '', academic, skills].filter(Boolean).join('\n');
                  const metadata = s.openToTeams ? 'Open to teams' : s.studyYear ? `Year ${s.studyYear}` : undefined;
                  return (
                    <SearchResultRow
                      key={s.id}
                      title={`${s.name}${s.isDemo ? ' · Demo profile' : ''}`}
                      subtitle={subtitle}
                      avatar={{ uri: s.avatar, name: s.name, isVerified: s.isVerified }}
                      metadata={metadata}
                      onPress={() => router.push(`/student/${s.identity.type}/${s.id}` as any)}
                    />
                  );
                })}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Posts') && matchedPosts.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Posts · {matchedPosts.length}</Text> : null}
                {matchedPosts.map((post) => (
                  <SearchResultRow
                    key={post.id}
                    title={post.title}
                    subtitle={`${post.author.name} · ${post.content}`}
                    avatar={{ uri: post.author.avatar, name: post.author.name }}
                    onPress={() => router.push(`/v2-content/${post.id}` as never)}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Ideas') && matchedIdeas.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Ideas · {matchedIdeas.length}</Text> : null}
                {matchedIdeas.map((idea) => (
                  <SearchResultRow
                    key={idea.id}
                    title={idea.title}
                    subtitle={idea.tagline}
                    icon="bulb-outline"
                    metadata={idea.category}
                    onPress={() => idea.source === 'v2'
                      ? router.push({ pathname: '/v2-content/[id]', params: { id: idea.id } } as never)
                      : router.push({ pathname: '/ideahub/[id]', params: { id: idea.id } } as never)}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Problems') && matchedProblems.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Problems · {matchedProblems.length}</Text> : null}
                {matchedProblems.map((problem) => (
                  <SearchResultRow
                    key={problem.id}
                    title={problem.title}
                    subtitle={`${problem.category} · ${problem.description}`}
                    avatar={{ uri: problem.author.avatar, name: problem.author.name }}
                    onPress={() => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'problem', id: problem.id } } as never)}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Help requests') && matchedHelp.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Help requests · {matchedHelp.length}</Text> : null}
                {matchedHelp.map((help) => (
                  <SearchResultRow
                    key={help.id}
                    title={help.title}
                    subtitle={`${help.helpType} · ${help.skillsNeeded.join(', ')}`}
                    avatar={{ uri: help.author.avatar, name: help.author.name }}
                    onPress={() => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'help', id: help.id } } as never)}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Openings') && matchedOpenings.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Team openings · {matchedOpenings.length}</Text> : null}
                {matchedOpenings.map((opening) => (
                  <SearchResultRow
                    key={opening.id}
                    title={opening.roleTitle}
                    subtitle={`${opening.eventName} · ${opening.skillsNeeded.join(', ')}`}
                    avatar={{ uri: opening.author.avatar, name: opening.author.name }}
                    onPress={() => router.push({ pathname: '/(tabs)/swipe', params: { section: 'teammates', search: opening.roleTitle } } as never)}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Services') && matchedServices.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Student services · {matchedServices.length}</Text> : null}
                {matchedServices.map((service) => (
                  <SearchResultRow
                    key={service.id}
                    title={service.title}
                    subtitle={[service.category, service.provider.name].filter(Boolean).join(' · ')}
                    avatar={{ uri: service.provider.avatar, name: service.provider.name }}
                    metadata={service.startingPrice != null ? `From ${service.startingPrice}` : undefined}
                    onPress={() => router.push({ pathname: '/service/[id]', params: { id: service.id, source: service.source === 'v2' ? 'v2' : 'legacy' } } as never)}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Study resources') && matchedResources.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Study resources · {matchedResources.length}</Text> : null}
                {matchedResources.map((resource) => (
                  <SearchResultRow
                    key={resource.id}
                    title={resource.title}
                    subtitle={[resource.subject, resource.studyYear ? `Year ${resource.studyYear}` : null, resource.semester ? `Semester ${resource.semester}` : null].filter(Boolean).join(' · ')}
                    icon="document-text-outline"
                    metadata={resource.type}
                    onPress={() => router.push(resourceReaderRoute(resource))}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Teams') && matchedTeams.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Teams · {matchedTeams.length}</Text> : null}
                {matchedTeams.map((t) => (
                  <SearchResultRow
                    key={t.id}
                    title={t.name}
                    subtitle={t.tagline}
                    icon="people-outline"
                    metadata={t.stage}
                    onPress={() => router.push(`/teams/${t.id}` as any)}
                  />
                ))}
              </View>
            ) : null}

            {(selectedTab === 'All' || selectedTab === 'Rooms') && matchedRooms.length > 0 ? (
              <View style={styles.resultGroup}>
                {selectedTab === 'All' ? <Text style={styles.groupHeader}>Chat rooms · {matchedRooms.length}</Text> : null}
                {matchedRooms.map((r) => (
                  <SearchResultRow
                    key={r.id}
                    title={r.title}
                    subtitle={r.topic}
                    icon="chatbubbles-outline"
                    metadata={r.membersCount !== undefined ? `${r.membersCount} students` : undefined}
                    onPress={() => router.push('/chat-rooms' as any)}
                  />
                ))}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  searchBarRow: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchField: {
    flex: 1,
  },
  tabsRow: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    marginBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  tabsScroll: {
    paddingHorizontal: 16,
    gap: 22,
  },
  segment: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  segmentActive: {
    borderBottomColor: Colors.primary,
  },
  segmentText: {
    color: Colors.textMuted,
    fontSize: Typography.caption,
    fontWeight: Typography.medium,
  },
  segmentTextActive: {
    color: Colors.textPrimary,
    fontWeight: Typography.semiBold,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 48,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  partialNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 16,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  partialCopy: { flex: 1, minWidth: 0 },
  partialText: {
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
    lineHeight: 18,
  },
  partialDetails: { color: Colors.textMuted, fontSize: Typography.caption, lineHeight: 16, marginTop: 4 },
  retryAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  loadErrorAction: {
    color: Colors.primary,
    fontSize: Typography.caption,
    fontWeight: Typography.semiBold,
  },
  studentFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  studentFilterPill: {
    minHeight: 34,
    paddingHorizontal: 13,
    borderRadius: 999,
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  studentFilterPillActive: {
    backgroundColor: Colors.white,
    borderColor: Colors.white,
  },
  studentFilterText: {
    color: Colors.textSecondary,
    fontSize: Typography.caption,
    fontWeight: Typography.semiBold,
  },
  studentFilterTextActive: {
    color: Colors.textOnWhite,
    fontWeight: Typography.bold,
  },
  browseProfilesButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  browseProfilesText: {
    color: Colors.textPrimary,
    fontSize: Typography.footnote,
    fontWeight: Typography.semiBold,
  },
  emptyStateContainer: {
    flex: 1,
    gap: 28,
    paddingTop: 12,
  },
  searchHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 4,
    marginTop: 8,
  },
  searchHintCopy: {
    flex: 1,
    minWidth: 0,
  },
  searchHintTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.headline,
    fontWeight: Typography.semiBold,
  },
  searchHintText: {
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
    lineHeight: 20,
    marginTop: 4,
  },
  sectionBlock: {
    marginBottom: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  clearRecentButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  sectionHeaderTitle: {
    fontSize: Typography.body,
    fontWeight: Typography.semiBold,
    color: Colors.textPrimary,
  },
  clearBtnText: {
    fontSize: Typography.caption,
    color: Colors.primary,
  },
  keywordsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  recentItemText: {
    fontSize: Typography.footnote,
    color: Colors.textSecondary,
  },
  resultsContainer: {
    gap: 24,
  },
  resultCount: {
    color: Colors.textMuted,
    fontSize: Typography.footnote,
    marginBottom: -12,
  },
  resultGroup: {
    gap: 0,
  },
  groupHeader: {
    fontSize: Typography.caption,
    fontWeight: Typography.semiBold,
    color: Colors.textMuted,
    marginBottom: 2,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  resultIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultInfo: {
    flex: 1,
    minWidth: 0,
  },
  resultName: {
    fontSize: Typography.body,
    fontWeight: Typography.semiBold,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  resultSub: {
    fontSize: Typography.footnote,
    color: Colors.textSecondary,
    marginTop: 3,
    lineHeight: 18,
  },
  resultMeta: {
    maxWidth: 108,
    flexShrink: 1,
    color: Colors.textMuted,
    fontSize: Typography.caption,
    textAlign: 'right',
  },
  skeletonGroup: {
    width: '100%',
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  skeletonAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surfaceElevated,
  },
  skeletonCopy: {
    flex: 1,
    gap: 8,
  },
  skeletonTitle: {
    width: '55%',
    height: 13,
    borderRadius: 4,
    backgroundColor: Colors.surfaceElevated,
  },
  skeletonSubtitle: {
    width: '76%',
    height: 10,
    borderRadius: 4,
    backgroundColor: Colors.surfaceElevated,
  },
  searchState: {
    alignItems: 'flex-start',
    gap: 10,
    maxWidth: 520,
    paddingTop: 28,
  },
  searchStateTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.headline,
    fontWeight: Typography.semiBold,
  },
  searchStateDescription: {
    color: Colors.textSecondary,
    fontSize: Typography.footnote,
    lineHeight: 20,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 4,
  },
  retryButtonText: {
    color: Colors.textPrimary,
    fontSize: Typography.footnote,
    fontWeight: Typography.semiBold,
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  emptyAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyActionText: {
    color: Colors.primary,
    fontSize: Typography.footnote,
    fontWeight: Typography.semiBold,
  },
});
