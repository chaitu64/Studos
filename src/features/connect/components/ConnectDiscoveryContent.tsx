import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchField } from '@/components/ui/SearchField';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui/Avatar';
import { CardSkeleton, CompactCardSkeleton, SwipeCardContentSkeleton } from '@/components/ui/Skeleton';
import { ScalePressable } from '@/components/motion/MotionPrimitives';
import { Colors, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import type { StudentService } from '@/services/homeDiscoveryData';
import type { V2ServiceRequest } from '@/services/v2/services/v2StudentServicesRepository';
import { studentServicesService } from '@/services/studentServicesService';
import { TeamMatchExperience } from '@/features/connect/components/TeamMatchExperience';
import { FindTalentExperience } from '@/features/connect/components/FindTalentExperience';
import { ConnectSwipeCardLayout } from '@/features/connect/components/ConnectSwipeCardLayout';
import { IdeasDiscovery } from '@/features/ideas/components/IdeasDiscovery';
import { ProblemSwipeExperience } from '@/features/connect/components/ProblemSwipeExperience';
import { appAlert } from '@/utils/appAlert';
import { TrustScore } from '@/features/profile/components/TrustScore';
import { rankByProfile } from '@/features/connect/utils/profileRelevance';
import { v2FeedRepository } from '@/services/v2/content/v2FeedRepository';
import type { V2FeedItem } from '@/services/v2/content/v2FeedRepository';

type Tab = 'ideas' | 'problems' | 'roles' | 'talent' | 'find' | 'projects' | 'help' | 'mine' | 'requests';
type Direction = 'received' | 'sent';
type Props = {
  initialCategory?: 'ideas' | 'find' | 'roles' | 'talent';
  initialSearch?: string;
  requestedIds?: string[];
  requestPending?: boolean;
  services: StudentService[];
  savedIds: Set<string>;
  onAdd: () => void;
  onEdit: (service: StudentService) => void;
  onDelete: (service: StudentService) => void;
  onToggleAvailability: (service: StudentService) => Promise<void>;
  onToggleSave: (service: StudentService) => void;
  onInterest: (service: StudentService) => void;
  onContentInterest: (item: V2FeedItem) => void;
  onRefresh: () => Promise<void>;
  loading: boolean;
  error: string;
  onRetry: () => void;
};

const safeExternalUrl = (value: string) => {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.toString() : null;
  } catch { return null; }
};
const deliveryDays = (service: StudentService) => {
  const min = service.deliveryDaysMin;
  const max = service.deliveryDaysMax;
  if (min == null && max == null) return null;
  if (min != null && max != null && min !== max) return `${min}–${max} days`;
  return `${min ?? max} day${(min ?? max) === 1 ? '' : 's'}`;
};
const priceLabel = (service: StudentService) => {
  if (service.pricingType === 'negotiable') return 'Negotiable';
  if (service.pricingType === 'free' || service.startingPrice === 0) return 'Free';
  if (service.startingPrice == null) return null;
  const currency = service.currency;
  const amount = currency === 'INR'
    ? `₹${service.startingPrice.toLocaleString('en-IN')}`
    : currency ? `${currency} ${service.startingPrice.toLocaleString()}` : service.startingPrice.toLocaleString();
  return `${amount}${service.pricingType === 'hourly' ? ' / hour' : ''}`;
};

export function ConnectDiscoveryContent({ initialCategory = 'ideas', initialSearch = '', requestedIds = [], requestPending = false, services, savedIds, onAdd, onEdit, onDelete, onToggleAvailability, onToggleSave, onInterest, onContentInterest, onRefresh, loading, error, onRetry }: Props) {
  const { user } = useApp();
  const recommendationProfile = useMemo(() => ({
    skills: user.skills,
    interests: user.interests,
    shortBio: user.shortBio,
    goals: user.goals,
  }), [user.skills, user.interests, user.shortBio, user.goals]);
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>(initialCategory);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState('All');
  const [ideaCategory, setIdeaCategory] = useState('All');
  const [problemCategory, setProblemCategory] = useState('All');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [myServices, setMyServices] = useState<StudentService[]>([]);
  const [myLoading, setMyLoading] = useState(false);
  const [myError, setMyError] = useState('');
  const [direction, setDirection] = useState<Direction>('received');
  const [requests, setRequests] = useState<V2ServiceRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [passedDeck, setPassedDeck] = useState<{ scope: string; ids: Set<string> }>({ scope: '', ids: new Set() });
  const [ideaCategories, setIdeaCategories] = useState<string[]>([]);
  const [problemCategories, setProblemCategories] = useState<string[]>([]);
  const [problemCreateTrigger, setProblemCreateTrigger] = useState(0);
  const [recommendedContentIds, setRecommendedContentIds] = useState<string[]>([]);
  const [recommendedContent, setRecommendedContent] = useState<V2FeedItem[]>([]);
  const [recommendationLoading, setRecommendationLoading] = useState(false);
  const [recommendationError, setRecommendationError] = useState('');

  useEffect(() => {
    const kind = tab === 'find' ? 'service' : tab === 'roles' ? 'team_opening' : tab === 'ideas' ? 'idea' : tab === 'problems' ? 'problem' : tab === 'projects' ? 'project' : tab === 'help' ? 'help_request' : null;
    if (!kind || tab === 'talent') return;
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      setRecommendationLoading(true);
      setRecommendationError('');
      void v2FeedRepository.recommended({ surface: 'connect', kind, limit: 20 }).then((page) => {
        if (active) { setRecommendedContentIds(page.items.map((item) => item.content.id)); setRecommendedContent(page.items); }
      }).catch((cause) => { if (active) { setRecommendedContentIds([]); setRecommendationError(cause instanceof Error ? cause.message : 'Recommended content could not be loaded.'); } })
        .finally(() => { if (active) setRecommendationLoading(false); });
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [tab, user.id]);

  useEffect(() => { const timer = setTimeout(() => setTab(initialCategory), 0); return () => clearTimeout(timer); }, [initialCategory]);

  const loadMine = useCallback(async () => {
    setMyLoading(true); setMyError('');
    try { setMyServices(await studentServicesService.myServices()); }
    catch (cause) { setMyError(cause instanceof Error ? cause.message : 'Your services could not be loaded.'); }
    finally { setMyLoading(false); }
  }, []);
  const loadRequests = useCallback(async (nextDirection = direction) => {
    setRequestsLoading(true); setRequestsError('');
    try { setRequests(await studentServicesService.requests(nextDirection)); }
    catch (cause) { setRequestsError(cause instanceof Error ? cause.message : 'Service requests could not be loaded.'); }
    finally { setRequestsLoading(false); }
  }, [direction]);

  useEffect(() => { if (tab !== 'mine') return; const timer = setTimeout(() => { void loadMine(); }, 0); return () => clearTimeout(timer); }, [tab, user.id, loadMine]);
  useEffect(() => { if (tab !== 'requests') return; const timer = setTimeout(() => { void loadRequests(direction); }, 0); return () => clearTimeout(timer); }, [tab, direction, loadRequests]);

  const categories = useMemo(() => ['All', ...new Set(services.map((service) => service.category?.trim()).filter((value): value is string => Boolean(value)))], [services]);
  const mergeCategoryList = useCallback((setter: React.Dispatch<React.SetStateAction<string[]>>) => (incoming: string[]) => setter((current) => {
    const next = [...new Set([...current, ...incoming])].sort((a, b) => a.localeCompare(b));
    return next.length === current.length && next.every((value, index) => value === current[index]) ? current : next;
  }), []);
  const updateIdeaCategories = useMemo(() => mergeCategoryList(setIdeaCategories), [mergeCategoryList]);
  const updateProblemCategories = useMemo(() => mergeCategoryList(setProblemCategories), [mergeCategoryList]);
  const eligibleServices = useMemo(() => services.filter((service) =>
    service.provider.id !== user.id && service.visibility === 'public' && service.isActive === true
  ), [services, user.id]);
  const requestableServices = useMemo(() => eligibleServices.filter((service) => !requestedIds.includes(`service:${service.id}`)), [eligibleServices, requestedIds]);
  const rows = useMemo(() => {
    const ownRows = [...services.filter((service) => service.provider.id === user.id), ...myServices.filter((service) => !services.some((row) => row.id === service.id))];
    const source = tab === 'mine' ? ownRows : tab === 'find' ? requestableServices : [];
    const query = search.trim().toLocaleLowerCase();
    const minimum = minPrice.trim() ? Number(minPrice) : null;
    const maximum = maxPrice.trim() ? Number(maxPrice) : null;
    const filtered = source.filter((service) => {
      if (category !== 'All' && service.category !== category) return false;
      if (query && ![service.title, service.description, service.category, service.provider.name, service.provider.college, service.provider.branch, formatAcademicInfo({ college: service.provider.college, branch: service.provider.branch }), ...service.skills, ...(service.portfolioEvidence || []).map((work) => work.title)].join(' ').toLocaleLowerCase().includes(query)) return false;
      if (minimum != null && (!Number.isFinite(minimum) || service.startingPrice == null || service.startingPrice < minimum)) return false;
      if (maximum != null && (!Number.isFinite(maximum) || service.startingPrice == null || service.startingPrice > maximum)) return false;
      return true;
    });
    const profileRanked = tab === 'find' ? rankByProfile(filtered, recommendationProfile, (service) => ({
      skills: [...service.skills, ...service.provider.skills],
      tags: [service.category || ''],
      text: [service.title, service.description, service.provider.role, service.provider.intro, ...(service.portfolioEvidence || []).map((work) => `${work.title} ${work.description}`)],
    })) : filtered;
    if (tab !== 'find' || !recommendedContentIds.length) return profileRanked;
    const order = new Map(recommendedContentIds.map((id, index) => [id, index]));
    return [...profileRanked].sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  }, [category, maxPrice, minPrice, myServices, recommendationProfile, recommendedContentIds, requestableServices, search, services, tab, user.id]);

  const deckScope = `${tab}|${search}|${category}|${minPrice}|${maxPrice}`;
  const passedIds = passedDeck.scope === deckScope ? passedDeck.ids : new Set<string>();

  const swipeContent = useMemo(() => {
    if (tab !== 'projects' && tab !== 'help') return [];
    const kind = tab === 'projects' ? 'project' : 'help_request';
    const query = search.trim().toLocaleLowerCase();
    return recommendedContent.filter((item) => item.content.content_type === kind && (!query || [item.content.title, item.content.description, item.author.name, item.author.username, ...item.tags, ...item.skills].filter(Boolean).join(' ').toLocaleLowerCase().includes(query)));
  }, [recommendedContent, search, tab]);
  const currentSwipeContent = swipeContent.find((item) => !passedIds.has(item.content.id));
  const passedSwipeCount = swipeContent.filter((item) => passedIds.has(item.content.id)).length;
  const passSwipeContent = (item: V2FeedItem) => setPassedDeck((prior) => ({ scope: deckScope, ids: new Set([...(prior.scope === deckScope ? prior.ids : []), item.content.id]) }));
  const refreshSwipeContent = async (kind: 'project' | 'help_request') => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const page = await v2FeedRepository.recommended({ surface: 'connect', kind, limit: 20, refresh: true });
      setRecommendedContentIds(page.items.map((item) => item.content.id));
      setRecommendedContent(page.items);
      setRecommendationError('');
      setPassedDeck({ scope: deckScope, ids: new Set() });
    } catch (cause) {
      setRecommendationError(cause instanceof Error ? cause.message : 'Recommended content could not be refreshed.');
    } finally { setRefreshing(false); }
  };

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    if (tab === 'find') setPassedDeck({ scope: deckScope, ids: new Set() });
    try { await onRefresh(); if (tab === 'mine') await loadMine(); if (tab === 'requests') await loadRequests(); }
    finally { setRefreshing(false); }
  };
  const transitionRequest = async (request: V2ServiceRequest, status: 'accepted' | 'declined' | 'cancelled') => {
    if (busyId) return;
    setBusyId(request.id);
    try { await studentServicesService.respondToRequest(request.id, status); await loadRequests(); }
    catch (cause) { appAlert('Could not update request', cause instanceof Error ? cause.message : 'Refresh and retry.'); }
    finally { setBusyId(null); }
  };
  const openChat = async (request: V2ServiceRequest) => {
    setBusyId(request.id);
    try {
      const id = await studentServicesService.openAcceptedConversation(request.id);
      router.push({ pathname: '/chat/[id]', params: { id } } as never);
    } catch (cause) { appAlert('Could not open conversation', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyId(null); }
  };
  const openWork = (service: StudentService) => {
    const firstUrl = service.portfolioEvidence?.flatMap((work) => work.links.map((url) => ({ url: safeExternalUrl(url), workId: work.id }))).find((entry) => entry.url)?.url;
    if (firstUrl) void Linking.openURL(firstUrl);
    else router.push({ pathname: '/service/[id]', params: { id: service.id, source: service.source || 'v2' } } as never);
  };
  const filteredRequests = requests;
  const passedServiceCount = rows.filter((service) => passedIds.has(service.id)).length;
  const currentService = rows.find((service) => !passedIds.has(service.id));
  const selectTab = (next: Tab) => {
    if (next !== tab) setPassedDeck({ scope: `${next}|${search}|${category}|${minPrice}|${maxPrice}`, ids: new Set() });
    if (next === 'mine') { setSearch(''); setCategory('All'); setMinPrice(''); setMaxPrice(''); }
    setTab(next);
  };
  const clearDeckFilters = () => { setPassedDeck({ scope: '', ids: new Set() }); setSearch(''); setCategory('All'); setMinPrice(''); setMaxPrice(''); };
  const createForTab = () => {
    if (tab === 'ideas') { router.push({ pathname: '/ideahub/submit', params: { source: 'v2' } } as never); return; }
    if (tab === 'problems') { setProblemCreateTrigger((count) => count + 1); return; }
    if (tab === 'roles') { router.push('/teams/create' as never); return; }
    if (tab === 'talent') { router.push('/open-to-teams' as never); return; }
    onAdd();
  };
  const startAgain = async () => {
    setPassedDeck({ scope: deckScope, ids: new Set() });
    setRefreshing(true);
    try { await onRefresh(); }
    finally { setRefreshing(false); }
  };
  return <View style={[styles.root, { paddingBottom: Math.max(insets.bottom, 10) + 74 }]}>
    <View style={styles.toolbar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs} accessibilityLabel="Service sections">
        {([['ideas', 'Ideas'], ['problems', 'Challenges'], ['projects', 'Projects'], ['help', 'Help'], ['roles', 'Find Teams'], ['talent', 'Find Members'], ['find', 'Services']] as const).map(([value, label]) => <ScalePressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => selectTab(value)} style={[styles.tab, tab === value && styles.tabActive]}><Text numberOfLines={1} style={[styles.tabText, tab === value && styles.tabTextActive]}>{label}</Text></ScalePressable>)}
      </ScrollView>
      <View style={styles.toolbarActions}>
        <ScalePressable accessibilityRole="button" accessibilityLabel={`Search ${tab === 'roles' ? 'open roles' : tab === 'talent' ? 'students' : tab === 'ideas' ? 'ideas' : tab === 'problems' ? 'problems' : 'services'}`} onPress={() => setSearchOpen(true)} style={styles.toolbarIcon}><Ionicons name="search-outline" size={20} color={Colors.textSecondary}/></ScalePressable>
        <ScalePressable accessibilityRole="button" accessibilityLabel={tab === 'ideas' ? 'Create Idea' : tab === 'problems' ? 'Post a Challenge' : tab === 'roles' ? 'Create Team' : tab === 'talent' ? 'Open to Teams profile form' : 'Offer a Service'} onPress={createForTab} style={[styles.toolbarIcon, styles.addIcon]}><Ionicons name="add" size={23} color={Colors.textOnPrimary}/></ScalePressable>
      </View>
    </View>

    <View style={[styles.categoryDeck, tab !== 'ideas' && styles.hidden]}><IdeasDiscovery search={search} category={ideaCategory} onCategoriesChange={updateIdeaCategories} onOpenCreate={() => router.push({ pathname: '/ideahub/submit', params: { source: 'v2' } } as never)}/></View>
    <View style={[styles.categoryDeck, tab !== 'problems' && styles.hidden]}><ProblemSwipeExperience search={search} category={problemCategory} onCategoryChange={setProblemCategory} onCategoriesChange={updateProblemCategories} createTrigger={problemCreateTrigger}/></View>
    <View style={[styles.categoryDeck, tab !== 'projects' && styles.hidden]}>
      <ConnectSwipeCardLayout
        completed={passedSwipeCount}
        total={swipeContent.length}
        progressText={swipeContent.length ? `${Math.min(passedSwipeCount + 1, swipeContent.length)} of ${swipeContent.length} projects` : 'No projects available'}
        refreshing={refreshing}
        onRefresh={() => { void refreshSwipeContent('project'); }}
        interaction={currentSwipeContent ? {
          itemKey: currentSwipeContent.content.id,
          onPass: () => passSwipeContent(currentSwipeContent),
          onInterested: () => onContentInterest(currentSwipeContent),
          passLabel: 'Skip', interestedLabel: currentSwipeContent.author.id === user.id ? 'Manage' : 'Connect',
          canSwipeRight: currentSwipeContent.author.id !== user.id, showDisabledRightAction: true,
          rightDisabledReason: 'This is your project',
          onView: () => router.push({ pathname: '/post/[id]', params: { id: currentSwipeContent.content.id } } as never),
          viewLabel: currentSwipeContent.author.id === user.id ? 'Manage' : 'Details', viewIcon: 'document-text-outline', rightIcon: 'chatbubble-ellipses-outline', equalActions: true,
        } : undefined}
      >
        {recommendationLoading ? <SwipeCardContentSkeleton variant="project"/> : recommendationError && !swipeContent.length ? <EmptyPanel title="Projects could not be loaded" message={recommendationError} actionLabel="Retry" onAction={() => { void refreshSwipeContent('project'); }}/> : currentSwipeContent ? <RecommendedSwipeCard item={currentSwipeContent} kind="project"/> : <EmptyPanel title={swipeContent.length ? 'You have reviewed these projects' : 'No public projects yet'} message={swipeContent.length ? 'Start again to review the recommended projects.' : 'Public projects will appear here when students share them.'} actionLabel={swipeContent.length ? 'Start again' : 'Refresh'} onAction={() => swipeContent.length ? setPassedDeck({ scope: deckScope, ids: new Set() }) : void refreshSwipeContent('project')}/>}
      </ConnectSwipeCardLayout>
    </View>
    <View style={[styles.categoryDeck, tab !== 'help' && styles.hidden]}>
      <ConnectSwipeCardLayout
        completed={passedSwipeCount}
        total={swipeContent.length}
        progressText={swipeContent.length ? `${Math.min(passedSwipeCount + 1, swipeContent.length)} of ${swipeContent.length} help requests` : 'No help requests available'}
        refreshing={refreshing}
        onRefresh={() => { void refreshSwipeContent('help_request'); }}
        interaction={currentSwipeContent ? {
          itemKey: currentSwipeContent.content.id,
          onPass: () => passSwipeContent(currentSwipeContent),
          onInterested: () => onContentInterest(currentSwipeContent),
          passLabel: 'Skip', interestedLabel: currentSwipeContent.author.id === user.id ? 'Manage' : 'Offer help',
          canSwipeRight: currentSwipeContent.author.id !== user.id, showDisabledRightAction: true,
          rightDisabledReason: 'This is your help request',
          onView: () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'help', id: currentSwipeContent.content.id } } as never),
          viewLabel: currentSwipeContent.author.id === user.id ? 'Manage' : 'Details', viewIcon: 'document-text-outline', rightIcon: 'hand-right-outline', equalActions: true,
        } : undefined}
      >
        {recommendationLoading ? <SwipeCardContentSkeleton variant="help"/> : recommendationError && !swipeContent.length ? <EmptyPanel title="Help requests could not be loaded" message={recommendationError} actionLabel="Retry" onAction={() => { void refreshSwipeContent('help_request'); }}/> : currentSwipeContent ? <RecommendedSwipeCard item={currentSwipeContent} kind="help"/> : <EmptyPanel title={swipeContent.length ? 'You have reviewed these requests' : 'No help requests yet'} message={swipeContent.length ? 'Start again to review the recommended help requests.' : 'Student help requests will appear here when published.'} actionLabel={swipeContent.length ? 'Start again' : 'Refresh'} onAction={() => swipeContent.length ? setPassedDeck({ scope: deckScope, ids: new Set() }) : void refreshSwipeContent('help_request')}/>}
      </ConnectSwipeCardLayout>
    </View>
    <View testID="services-marketplace-deck" style={[styles.categoryDeck, tab !== 'find' && styles.hidden]}>
      <ConnectSwipeCardLayout
        completed={passedServiceCount}
        total={rows.length}
        progressText={rows.length ? `${Math.min(passedServiceCount + 1, rows.length)} of ${rows.length} services` : 'No services available'}
        refreshing={refreshing}
        onRefresh={() => { void refresh(); }}
        interaction={currentService ? {
          itemKey: currentService.id,
          passLabel: 'Skip', interestedLabel: 'Contact', disabled: requestPending,
          onPass: () => setPassedDeck((prior) => ({ scope: deckScope, ids: new Set([...(prior.scope === deckScope ? prior.ids : []), currentService.id]) })),
          onInterested: () => onInterest(currentService),
          onView: () => router.push({ pathname: '/service/[id]', params: { id: currentService.id, source: currentService.source || 'v2' } } as never),
          viewLabel: 'Details', viewIcon: 'document-text-outline', rightIcon: 'chatbubble-ellipses-outline', equalActions: true,
        } : undefined}
      >
        {loading ? <SwipeCardContentSkeleton variant="service"/> : error ? <EmptyPanel title="Services could not be loaded" message={error} actionLabel="Retry" onAction={onRetry}/> : currentService ? <ServiceCard service={currentService} owner={false} hideDiscoveryActions deckHorizontalPadding={0} saved={savedIds.has(currentService.id)} onSave={() => onToggleSave(currentService)} onDetails={() => router.push({ pathname: '/service/[id]', params: { id: currentService.id, source: currentService.source || 'v2' } } as never)} onWork={() => openWork(currentService)} onInterest={() => onInterest(currentService)} onPass={() => setPassedDeck((prior) => ({ scope: deckScope, ids: new Set([...(prior.scope === deckScope ? prior.ids : []), currentService.id]) }))}/> : eligibleServices.length === 0 ? <EmptyPanel title="No services available yet" message={services.some((service) => service.provider.id === user.id) ? 'Your own listings are in My Services. Other students can discover services you publish as public and available.' : 'Published public services will appear here when they are available.'} actionLabel={services.some((service) => service.provider.id === user.id) ? 'My Services' : 'Refresh'} onAction={() => services.some((service) => service.provider.id === user.id) ? selectTab('mine') : void onRefresh()}/> : rows.length === 0 && Boolean(search.trim() || category !== 'All' || minPrice.trim() || maxPrice.trim()) ? <EmptyPanel title="No services match these filters" message="Clear the search, category, or price filters to see more available services." actionLabel="Clear filters" onAction={clearDeckFilters}/> : requestableServices.length === 0 ? <EmptyPanel title="You have pending service requests" message="The providers you contacted have not responded yet. You can review those requests from the Requests tab." actionLabel="View requests" onAction={() => selectTab('requests')}/> : <EmptyPanel title="You've seen all available services" message="There are no more available services in this discovery session." actionLabel="Start again" onAction={() => void startAgain()}/>}
      </ConnectSwipeCardLayout>
    </View>
    <View style={[styles.categoryDeck, tab !== 'roles' && styles.hidden]}><TeamMatchExperience searchTerm={search}/></View>
    <View style={[styles.categoryDeck, tab !== 'talent' && styles.hidden]}><FindTalentExperience searchTerm={search}/></View>

    {tab === 'mine' ? <ScrollView testID="my-services-list" style={styles.pageScroll} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={Colors.primary}/>}>
      {myLoading && !myServices.length ? <View style={{ width: '100%', paddingTop: 4 }}><CardSkeleton count={2} maxWidth={760} /></View> : myError && !myServices.length ? <EmptyPanel title="Your services could not be loaded" message={myError} actionLabel="Retry" onAction={() => void loadMine()}/> : rows.length ? rows.map((service) => <ServiceCard key={service.id} service={service} owner saved={savedIds.has(service.id)} onSave={() => onToggleSave(service)} onDetails={() => router.push({ pathname: '/service/[id]', params: { id: service.id, source: service.source || 'v2' } } as never)} onWork={() => openWork(service)} onEdit={() => onEdit(service)} onDelete={() => onDelete(service)} onRequests={() => { setDirection('received'); setTab('requests'); }} onToggleAvailability={() => { void onToggleAvailability(service).then(loadMine).catch((cause) => appAlert('Could not update availability', cause instanceof Error ? cause.message : 'Please retry.')); }}/>) : <EmptyPanel title="No services of your own yet" message="Add a service to share what you can offer with other students." actionLabel="Add Service" onAction={onAdd}/>}
    </ScrollView> : null}

    {tab === 'requests' ? <View style={styles.requestPane}>
      <View style={styles.requestTabs}>{([['received', 'Received'], ['sent', 'Sent']] as const).map(([value, label]) => <ScalePressable key={value} accessibilityRole="tab" accessibilityState={{ selected: direction === value }} onPress={() => setDirection(value)} style={[styles.requestTab, direction === value && styles.requestTabActive]}><Text style={[styles.requestTabText, direction === value && styles.requestTabTextActive]}>{label}</Text></ScalePressable>)}</View>
      {requestsLoading && !requests.length ? <View style={{ width: '100%', paddingTop: 4 }}><CompactCardSkeleton count={3} maxWidth={760} /></View> : requestsError && !requests.length ? <EmptyPanel title="Requests could not be loaded" message={requestsError} actionLabel="Retry" onAction={() => void loadRequests()}/> : <ScrollView testID="service-requests-list" style={styles.pageScroll} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={Colors.primary}/>}>{filteredRequests.length ? filteredRequests.map((request) => <RequestCard key={request.id} request={request} direction={direction} busy={busyId === request.id} onAccept={() => void transitionRequest(request, 'accepted')} onDecline={() => void transitionRequest(request, 'declined')} onCancel={() => void transitionRequest(request, 'cancelled')} onOpenChat={() => void openChat(request)}/>) : <EmptyPanel title={direction === 'received' ? 'No service inquiries yet' : 'No requests sent'} message={direction === 'received' ? 'New inquiries from students will appear here.' : 'Your sent interest requests will appear here.'} actionLabel="Find Services" onAction={() => setTab('find')}/>}</ScrollView>}
    </View> : null}

    <Modal visible={searchOpen} transparent animationType="fade" onRequestClose={() => setSearchOpen(false)}>
      <View style={styles.scrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.searchSheet}>
        <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Search {tab === 'roles' ? 'open roles' : tab === 'talent' ? 'students' : tab === 'ideas' ? 'ideas' : tab === 'problems' ? 'problems' : 'services'}</Text><ScalePressable accessibilityRole="button" accessibilityLabel="Close search" onPress={() => setSearchOpen(false)} style={styles.toolbarIcon}><Ionicons name="close" size={21} color={Colors.textSecondary}/></ScalePressable></View>
        <SearchField autoFocus accessibilityLabel={`Search ${tab === 'roles' ? 'teams' : tab === 'talent' ? 'students or skills' : tab === 'ideas' ? 'ideas' : tab === 'problems' ? 'challenges' : 'services'}`} value={search} onChangeText={setSearch} placeholder={tab === 'roles' ? 'Search teams' : tab === 'talent' ? 'Search students or skills' : tab === 'ideas' ? 'Search ideas' : tab === 'problems' ? 'Search challenges' : 'Search services'}/>
        {tab === 'ideas' ? <><Text style={styles.filterLabel}>Idea category</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{['All', ...ideaCategories].map((item) => <ScalePressable key={item} accessibilityRole="button" accessibilityState={{ selected: ideaCategory === item }} onPress={() => setIdeaCategory(item)} style={[styles.categoryPill, ideaCategory === item && styles.categoryPillSelected]}><Text style={[styles.categoryText, ideaCategory === item && styles.categoryTextSelected]}>{item}</Text></ScalePressable>)}</ScrollView></> : null}
        {tab === 'problems' ? <><Text style={styles.filterLabel}>Domain</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{['All', ...problemCategories].map((item) => <ScalePressable key={item} accessibilityRole="button" accessibilityState={{ selected: problemCategory === item }} onPress={() => setProblemCategory(item)} style={[styles.categoryPill, problemCategory === item && styles.categoryPillSelected]}><Text style={[styles.categoryText, problemCategory === item && styles.categoryTextSelected]}>{item}</Text></ScalePressable>)}</ScrollView></> : null}
        {tab === 'find' ? <><Text style={styles.filterLabel}>Category</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{categories.map((item) => <ScalePressable key={item} accessibilityRole="button" accessibilityState={{ selected: category === item }} onPress={() => setCategory(item)} style={[styles.categoryPill, category === item && styles.categoryPillSelected]}><Text style={[styles.categoryText, category === item && styles.categoryTextSelected]}>{item}</Text></ScalePressable>)}</ScrollView><ScalePressable accessibilityRole="button" accessibilityState={{ expanded: advancedOpen }} onPress={() => setAdvancedOpen((value) => !value)} style={styles.advancedToggle}><Text style={styles.advancedText}>Price range</Text><Ionicons name={advancedOpen ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textMuted}/></ScalePressable>{advancedOpen ? <View style={styles.priceRow}><TextInput accessibilityLabel="Minimum price" keyboardType="numeric" value={minPrice} onChangeText={setMinPrice} placeholder="Min" placeholderTextColor={Colors.textMuted} style={styles.priceInput}/><Text style={styles.toText}>to</Text><TextInput accessibilityLabel="Maximum price" keyboardType="numeric" value={maxPrice} onChangeText={setMaxPrice} placeholder="Max" placeholderTextColor={Colors.textMuted} style={styles.priceInput}/></View> : null}</> : null}
        {tab === 'find' ? <View style={styles.managementLinks}><ScalePressable accessibilityRole="button" onPress={() => { setSearchOpen(false); setTab('mine'); }} style={styles.profileLink}><Ionicons name="briefcase-outline" size={18} color={Colors.textMuted}/><Text style={styles.profileLinkText}>Manage my services</Text></ScalePressable><ScalePressable accessibilityRole="button" onPress={() => { setSearchOpen(false); setDirection('received'); setTab('requests'); }} style={styles.profileLink}><Ionicons name="mail-outline" size={18} color={Colors.textMuted}/><Text style={styles.profileLinkText}>Manage service requests</Text></ScalePressable></View> : null}
        {tab === 'talent' ? <ScalePressable accessibilityRole="button" onPress={() => { setSearchOpen(false); router.push('/open-to-teams' as never); }} style={styles.profileLink}><Ionicons name="person-circle-outline" size={18} color={Colors.textMuted}/><Text style={styles.profileLinkText}>Manage my Open to Teams profile</Text></ScalePressable> : null}
        <ScalePressable accessibilityRole="button" onPress={() => setSearchOpen(false)} style={styles.doneButton}><Text style={styles.doneText}>Done</Text></ScalePressable>
      </KeyboardAvoidingView></View>
    </Modal>
  </View>;
}

function ServiceCard({ service, owner, hideDiscoveryActions, deckHorizontalPadding, saved, onSave, onDetails, onWork, onInterest, onPass, onEdit, onDelete, onRequests, onToggleAvailability }: {
  service: StudentService; owner: boolean; hideDiscoveryActions?: boolean; deckHorizontalPadding?: number; saved: boolean; onSave: () => void; onDetails: () => void; onWork: () => void; onInterest?: () => void;
  onPass?: () => void;
  onEdit?: () => void; onDelete?: () => void; onRequests?: () => void; onToggleAvailability?: () => void;
}) {
  const work = (service.portfolioEvidence || []).find((entry) => entry.links.some((url) => safeExternalUrl(url)));
  const providerMeta = formatAcademicInfo({ college: service.provider.college, branch: service.provider.branch || service.provider.role });
  const price = priceLabel(service);
  const eta = deliveryDays(service);
  return <View style={hideDiscoveryActions ? [styles.cardInDeck, deckHorizontalPadding ? { paddingHorizontal: deckHorizontalPadding } : null] : styles.card}>
    <View style={styles.providerRow}>
      <ScalePressable accessibilityRole="button" accessibilityLabel={`View ${service.provider.name}'s profile`} onPress={() => router.push(`/student/real/${service.provider.id}` as never)} style={styles.providerButton}>
        <Avatar uri={service.provider.avatar} name={service.provider.name} size={44}/>
        <View style={styles.providerCopy}><Text numberOfLines={1} style={styles.providerName}>{service.provider.name}</Text>{providerMeta ? <Text numberOfLines={1} style={styles.providerMeta}>{providerMeta}</Text> : null}</View>
      </ScalePressable>
      <ScalePressable accessibilityRole="button" accessibilityLabel={saved ? `Remove ${service.title} from saved services` : `Save ${service.title}`} accessibilityState={{ selected: saved }} onPress={onSave} style={styles.bookmark}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={20} color={saved ? Colors.primary : Colors.textSecondary}/></ScalePressable>
    </View>
    <TrustScore profileAuthUserId={service.provider.id} variant="compact" showPeerRating/>
    {owner ? <Text style={styles.categoryEyebrow}>Your Service</Text> : service.category ? <Text style={styles.categoryEyebrow}>{service.category}</Text> : null}
    <Text accessibilityRole="header" style={styles.title}>{service.title}</Text>
    {service.description ? <Text style={styles.description}>{service.description}</Text> : null}
    {service.skills.length ? <View style={styles.skills}>{service.skills.slice(0, 8).map((skill) => <Text key={skill} style={styles.skill}>{skill}</Text>)}</View> : null}
    {work ? <View style={styles.workCard}>
      <Text style={styles.workEyebrow}>FEATURED WORK</Text><Text style={styles.workTitle}>{work.title}</Text>{work.description ? <Text numberOfLines={3} style={styles.workDescription}>{work.description}</Text> : null}
      <ScalePressable accessibilityRole="link" accessibilityLabel={`Open ${work.title}`} onPress={() => onWork()} style={styles.workLink}><Ionicons name="open-outline" size={16} color={Colors.primary}/><Text style={styles.workLinkText}>View work</Text></ScalePressable>
    </View> : null}
    {(price || eta || service.deliveryMode || (service.availability && service.availability !== 'Available')) ? <View style={styles.metaRow}>
      {price ? <View style={styles.metaItem}><Text style={styles.metaLabel}>PRICE</Text><Text style={styles.metaValue}>{price}</Text></View> : null}
      {eta ? <View style={styles.metaItem}><Text style={styles.metaLabel}>DELIVERY</Text><Text style={styles.metaValue}>{eta}</Text></View> : null}
      {service.deliveryMode ? <View style={styles.metaItem}><Text style={styles.metaLabel}>MODE</Text><Text style={styles.metaValue}>{service.deliveryMode}</Text></View> : null}
      {service.availability && service.availability !== 'Available' ? <View style={styles.metaItem}><Text style={styles.metaLabel}>STATUS</Text><Text style={styles.metaValue}>{service.availability}</Text></View> : null}
    </View> : null}
    {owner ? <View style={styles.ownerActions}>
      <ScalePressable accessibilityRole="button" onPress={onEdit} style={styles.secondaryButton}><Ionicons name="create-outline" size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>Edit</Text></ScalePressable>
      <ScalePressable accessibilityRole="button" accessibilityLabel={service.isActive ? 'Mark service unavailable' : 'Mark service available'} onPress={onToggleAvailability} style={styles.secondaryButton}><Ionicons name={service.isActive ? 'pause-outline' : 'play-outline'} size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>{service.isActive ? 'Pause' : 'Activate'}</Text></ScalePressable>
      <ScalePressable accessibilityRole="button" onPress={onRequests} style={styles.secondaryButton}><Ionicons name="mail-unread-outline" size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>Requests</Text></ScalePressable>
      <ScalePressable accessibilityRole="button" onPress={onDelete} style={[styles.secondaryButton, styles.deleteButton]}><Ionicons name="trash-outline" size={17} color={Colors.error}/><Text style={[styles.secondaryText, styles.deleteText]}>Delete</Text></ScalePressable>
    </View> : hideDiscoveryActions ? null : <View style={styles.actions}>
      <ScalePressable accessibilityRole="button" accessibilityLabel={`Pass ${service.title}`} onPress={onPass} style={styles.passButton}><Ionicons name="close-outline" size={20} color={Colors.textSecondary}/></ScalePressable>
      <ScalePressable accessibilityRole="button" onPress={work ? onWork : onDetails} style={styles.secondaryButton}><Ionicons name={work ? 'open-outline' : 'document-text-outline'} size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>{work ? 'View Work' : 'View Details'}</Text></ScalePressable>
      <ScalePressable accessibilityRole="button" onPress={onInterest} style={styles.primaryButton}><Ionicons name="chatbubble-ellipses-outline" size={17} color={Colors.textOnPrimary}/><Text style={styles.primaryText}>Contact</Text></ScalePressable>
    </View>}
  </View>;
}

function RecommendedSwipeCard({ item, kind }: { item: V2FeedItem; kind: 'project' | 'help' }) {
  const links = kind === 'project' ? [item.project?.github_url, item.project?.demo_url, ...item.links] : item.links;
  const safeLinks = [...new Set(links.filter((url): url is string => Boolean(url)).map(safeExternalUrl).filter((url): url is string => Boolean(url)))].slice(0, 3);
  return <View style={styles.recommendedCard}>
    {item.recommendationReason ? <Text style={styles.recommendationReason}>{item.recommendationReason}</Text> : null}
    <View style={styles.recommendedAuthorRow}>
      <ScalePressable accessibilityRole="button" accessibilityLabel={`View ${item.author.name}'s profile`} onPress={() => router.push(`/student/real/${item.author.id}` as never)} style={styles.recommendedAuthor}>
        <Avatar uri={item.author.avatar || undefined} name={item.author.name} size={44}/>
        <View style={styles.recommendedAuthorCopy}>
          <Text numberOfLines={1} style={styles.recommendedAuthorName}>{item.author.name}</Text>
          {item.author.username ? <Text numberOfLines={1} style={styles.recommendedMuted}>@{item.author.username}</Text> : null}
          <Text numberOfLines={1} style={styles.recommendedMuted}>{formatAcademicInfo({ college: item.author.college, branch: item.author.branch }) || (kind === 'project' ? 'Student project' : 'Student request')}</Text>
        </View>
      </ScalePressable>
      <TrustScore profileAuthUserId={item.author.id} variant="compact"/>
    </View>
    <View style={styles.recommendedEyebrowRow}><Ionicons name={kind === 'project' ? 'code-slash-outline' : 'hand-right-outline'} size={15} color={Colors.primary}/><Text style={styles.recommendedEyebrow}>{kind === 'project' ? 'PROJECT' : (item.help?.help_type || 'HELP REQUEST').replace(/_/g, ' ').toUpperCase()}</Text>
      {kind === 'project' && item.project?.project_status ? <Text style={styles.recommendedStatus}>{item.project.project_status.replace(/_/g, ' ')}</Text> : null}
      {kind === 'help' && item.help?.urgency ? <Text style={styles.recommendedStatus}>{item.help.urgency.replace(/_/g, ' ')} urgency</Text> : null}
    </View>
    <Text accessibilityRole="header" style={styles.recommendedTitle}>{item.content.title}</Text>
    {item.content.description ? <Text style={styles.recommendedDescription}>{item.content.description}</Text> : <Text style={styles.recommendedMuted}>No description provided.</Text>}
    {kind === 'project' && item.project?.roles_needed.length ? <View style={styles.recommendedInfo}><Text style={styles.recommendedLabel}>OPEN CONTRIBUTION ROLES</Text><Text style={styles.recommendedValue}>{item.project.roles_needed.join(' · ')}</Text></View> : null}
    {kind === 'help' && item.help?.deadline ? <View style={styles.recommendedInfo}><Text style={styles.recommendedLabel}>REQUESTED BY</Text><Text style={styles.recommendedValue}>{new Date(item.help.deadline).toLocaleDateString()}</Text></View> : null}
    {item.skills.length || item.tags.length ? <View style={styles.recommendedChips}>{[...item.skills, ...item.tags].slice(0, 10).map((label, index) => <Text key={`${label}-${index}`} style={styles.recommendedChip}>{label}</Text>)}</View> : null}
    {safeLinks.length ? <View style={styles.recommendedLinks}>{safeLinks.map((url) => <ScalePressable key={url} accessibilityRole="link" onPress={() => { void Linking.openURL(url); }} style={styles.recommendedLink}><Ionicons name="open-outline" size={14} color={Colors.primary}/><Text numberOfLines={1} style={styles.recommendedLinkText}>{url.includes('github.com') ? 'GitHub repository' : 'Project link'}</Text></ScalePressable>)}</View> : null}
  </View>;
}

function RequestCard({ request, direction, busy, onAccept, onDecline, onCancel, onOpenChat }: {
  request: V2ServiceRequest; direction: Direction; busy: boolean; onAccept: () => void; onDecline: () => void; onCancel: () => void; onOpenChat: () => void;
}) {
  return <View style={styles.requestCard}>
    <View style={styles.requestProvider}><Avatar uri={request.counterparty.avatar} name={request.counterparty.name} size={40}/><View style={styles.providerCopy}><Text style={styles.providerName}>{request.counterparty.name}</Text><Text numberOfLines={1} style={styles.providerMeta}>{request.counterparty.college || request.counterparty.branch || 'StudOS student'}</Text></View><Text style={styles.status}>{request.status}</Text></View>
    <Text style={styles.requestTitle}>{request.serviceTitle}</Text><Text style={styles.requestMessage}>{request.message}</Text><Text style={styles.requestDate}>{new Date(request.createdAt).toLocaleDateString()}</Text>
    {request.status === 'pending' ? <View style={styles.actions}>{direction === 'received' ? <><ScalePressable accessibilityRole="button" disabled={busy} onPress={onDecline} style={styles.secondaryButton}><Text style={styles.secondaryText}>Decline</Text></ScalePressable><ScalePressable accessibilityRole="button" disabled={busy} onPress={onAccept} style={styles.primaryButton}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>Accept</Text>}</ScalePressable></> : <ScalePressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={styles.secondaryButton}><Text style={styles.secondaryText}>Withdraw request</Text></ScalePressable>}</View> : request.status === 'accepted' ? <ScalePressable accessibilityRole="button" disabled={busy} onPress={onOpenChat} style={styles.primaryButton}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>Open conversation</Text>}</ScalePressable> : null}
  </View>;
}

function EmptyPanel({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel: string; onAction: () => void }) {
  return <View style={styles.statePanel}><Ionicons name="briefcase-outline" size={27} color={Colors.textMuted}/><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateText}>{message}</Text><ScalePressable accessibilityRole="button" onPress={onAction} style={styles.emptyAction}><Text style={styles.emptyActionText}>{actionLabel}</Text></ScalePressable></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: Colors.background, paddingBottom: 82 },
  toolbar: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 2, paddingRight: 2, marginBottom: 9 },
  tabsScroll: { flex: 1, minWidth: 0 },
  tabs: { alignItems: 'center', gap: 6, paddingRight: 4 },
  tab: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 999, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  tabActive: { backgroundColor: Colors.white, borderColor: Colors.white },
  tabText: { color: Colors.textMuted, fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold },
  tabTextActive: { color: Colors.textOnWhite, fontWeight: '700' },
  toolbarActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolbarIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  addIcon: { backgroundColor: Colors.primary, borderColor: Colors.primaryBorder },
  pageScroll: { flex: 1, minHeight: 0 },
  deckArea: { flex: 1, minHeight: 0 },
  categoryDeck: { flex: 1, minHeight: 0 },
  hidden: { display: 'none' },
  managementLinks: { gap: 3, borderTopWidth: 1, borderTopColor: Colors.divider, paddingTop: 6 },
  profileLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  profileLinkText: { color: Colors.textMuted, fontSize: 12 },
  list: { width: '100%', alignItems: 'center', gap: 12, paddingBottom: 40 },
  loadingPanel: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: 4 },
  card: { flexGrow: 1, width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, gap: 9, borderRadius: 18, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.cardBorder },
  cardInDeck: { flexGrow: 1, width: '100%', paddingTop: 2, paddingBottom: 8, gap: 14 },
  recommendedCard: { flexGrow: 1, width: '100%', gap: 15 },
  recommendationReason: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, color: Colors.textMuted, backgroundColor: Colors.surfaceSubtle, fontSize: 11, lineHeight: 15 },
  recommendedAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recommendedAuthor: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  recommendedAuthorCopy: { flex: 1, minWidth: 0, gap: 2 },
  recommendedAuthorName: { color: Colors.textPrimary, fontSize: 14, lineHeight: 18, fontWeight: Typography.semiBold },
  recommendedMuted: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 },
  recommendedEyebrowRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  recommendedEyebrow: { color: Colors.primary, fontSize: 11, letterSpacing: 0.6, fontWeight: Typography.bold },
  recommendedStatus: { marginLeft: 'auto', color: Colors.textSecondary, fontSize: 10, textTransform: 'capitalize', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  recommendedTitle: { color: Colors.textPrimary, fontSize: 23, lineHeight: 29, fontWeight: Typography.bold },
  recommendedDescription: { color: Colors.textSecondary, fontSize: 14, lineHeight: 21 },
  recommendedInfo: { gap: 5, padding: 12, borderRadius: 12, backgroundColor: Colors.surfaceSubtle, borderWidth: 1, borderColor: Colors.border },
  recommendedLabel: { color: Colors.textMuted, fontSize: 10, letterSpacing: 0.5, fontWeight: Typography.semiBold },
  recommendedValue: { color: Colors.textPrimary, fontSize: 12, lineHeight: 17 },
  recommendedChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  recommendedChip: { color: Colors.textSecondary, fontSize: 11, lineHeight: 15, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  recommendedLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recommendedLink: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, borderRadius: 9, backgroundColor: Colors.surfaceElevated },
  recommendedLinkText: { maxWidth: 150, color: Colors.textPrimary, fontSize: 11, fontWeight: Typography.semiBold },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  providerButton: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  providerCopy: { flex: 1, minWidth: 0, gap: 2 },
  providerName: { color: Colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold },
  providerMeta: { color: Colors.textMuted, fontSize: 12, lineHeight: 17 },
  bookmark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  categoryEyebrow: { alignSelf: 'flex-start', marginTop: 1, color: Colors.primary, fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: Colors.primarySubtle, borderWidth: 1, borderColor: Colors.primaryBorder },
  title: { color: Colors.textPrimary, fontSize: 24, lineHeight: 28, fontWeight: '700' },
  description: { color: Colors.textSecondary, fontSize: 15, lineHeight: 22 },
  skills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 1 },
  skill: { color: Colors.textSecondary, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, fontSize: 12, lineHeight: 16 },
  workCard: { padding: 13, borderRadius: 14, backgroundColor: Colors.surfaceSubtle, borderWidth: 1, borderColor: Colors.border, gap: 5 },
  workEyebrow: { color: Colors.textMuted, fontSize: 11, lineHeight: 14, letterSpacing: 0.7, fontWeight: Typography.semiBold },
  workTitle: { color: Colors.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: Typography.semiBold },
  workDescription: { color: Colors.textSecondary, fontSize: 13, lineHeight: 18 },
  workLink: { minHeight: 36, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 },
  workLinkText: { color: Colors.primary, fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 2 },
  metaItem: { minWidth: 75, gap: 2 },
  metaLabel: { color: Colors.textMuted, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, fontWeight: Typography.semiBold },
  metaValue: { color: Colors.textPrimary, fontSize: 13, lineHeight: 18, fontWeight: Typography.medium },
  actions: { flexDirection: 'row', gap: 7, marginTop: 2 },
  passButton: { width: 44, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  ownerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  secondaryButton: { minHeight: 46, flex: 1, minWidth: 90, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  secondaryText: { color: Colors.textPrimary, fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold },
  primaryButton: { minHeight: 46, flex: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, backgroundColor: Colors.primary, borderWidth: 1, borderColor: Colors.primaryBorder },
  primaryText: { color: Colors.textOnPrimary, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  deleteButton: { backgroundColor: Colors.errorSubtle, borderColor: 'rgba(224, 122, 122, 0.35)' },
  deleteText: { color: Colors.error },
  requestPane: { flex: 1, minHeight: 0 },
  requestTabs: { height: 48, flexDirection: 'row', gap: 8, paddingBottom: 8 },
  requestTab: { minHeight: 38, minWidth: 86, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  requestTabActive: { backgroundColor: Colors.white, borderColor: Colors.white },
  requestTabText: { color: Colors.textMuted, fontSize: 13, lineHeight: 18 },
  requestTabTextActive: { color: Colors.textOnWhite, fontWeight: '700' },
  requestCard: { width: '100%', maxWidth: 760, padding: 16, gap: 10, borderRadius: 16, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.cardBorder },
  requestProvider: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9 },
  status: { color: Colors.textMuted, fontSize: 11, textTransform: 'capitalize' },
  requestTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold },
  requestMessage: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  requestDate: { color: Colors.textMuted, fontSize: 11 },
  statePanel: { flex: 1, minHeight: 190, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 22 },
  stateTitle: { color: Colors.textPrimary, fontSize: 17, lineHeight: 23, fontWeight: Typography.semiBold, textAlign: 'center' },
  stateText: { color: Colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 390 },
  emptyAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: Colors.primary },
  emptyActionText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: '700' },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay },
  searchSheet: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, gap: 12 },
  createSheet: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 18, paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, gap: 6 },
  createOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  createOptionText: { flex: 1, color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.medium },
  sheetHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: Colors.textPrimary, fontSize: 20, lineHeight: 25, fontWeight: Typography.semiBold },
  filterLabel: { marginTop: 3, color: Colors.textMuted, fontSize: 12, lineHeight: 17, fontWeight: Typography.semiBold },
  categoryRow: { alignItems: 'center', gap: 7, paddingRight: 6 },
  categoryPill: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 999, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  categoryPillSelected: { backgroundColor: Colors.white, borderColor: Colors.white },
  categoryText: { color: Colors.textSecondary, fontSize: 12, lineHeight: 16 },
  categoryTextSelected: { color: Colors.textOnWhite, fontWeight: '700' },
  advancedToggle: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  advancedText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.medium },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  priceInput: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 11, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary },
  toText: { color: Colors.textMuted },
  doneButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.primary },
  doneText: { color: Colors.textOnPrimary, fontSize: 14, fontWeight: '700' },
});
