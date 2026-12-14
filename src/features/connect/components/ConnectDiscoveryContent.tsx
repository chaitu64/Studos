import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Avatar } from '@/components/ui/Avatar';
import { Colors, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import type { StudentService } from '@/services/homeDiscoveryData';
import type { V2ServiceRequest } from '@/services/v2/services/v2StudentServicesRepository';
import { studentServicesService } from '@/services/studentServicesService';
import { TeamMatchExperience } from '@/features/connect/components/TeamMatchExperience';
import { FindTalentExperience } from '@/features/connect/components/FindTalentExperience';
import { SwipeCardDeck } from '@/components/discovery/SwipeCardDeck';
import { IdeasDiscovery } from '@/features/ideas/components/IdeasDiscovery';
import { ProblemSwipeExperience } from '@/features/connect/components/ProblemSwipeExperience';

type Tab = 'ideas' | 'problems' | 'roles' | 'talent' | 'find' | 'mine' | 'requests';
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
const shortInstitution = (value?: string | null) => {
  const clean = value?.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= 34) return clean;
  const words = clean.split(' ');
  return words.slice(0, 3).join(' ') + '…';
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

export function ConnectDiscoveryContent({ initialCategory = 'ideas', initialSearch = '', requestedIds = [], requestPending = false, services, savedIds, onAdd, onEdit, onDelete, onToggleAvailability, onToggleSave, onInterest, onRefresh, loading, error, onRetry }: Props) {
  const { user } = useApp();
  const [tab, setTab] = useState<Tab>(initialCategory);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState('All');
  const [ideaCategory, setIdeaCategory] = useState('All');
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
  const [createMenuOpen, setCreateMenuOpen] = useState(false);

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
  const updateIdeaCategories = useCallback((incoming: string[]) => setIdeaCategories((current) => {
    const next = [...new Set([...current, ...incoming])].sort((a, b) => a.localeCompare(b));
    return next.length === current.length && next.every((value, index) => value === current[index]) ? current : next;
  }), []);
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
    return source.filter((service) => {
      if (category !== 'All' && service.category !== category) return false;
      if (query && ![service.title, service.description, service.category, service.provider.name, service.provider.college, service.provider.branch, ...service.skills, ...(service.portfolioEvidence || []).map((work) => work.title)].join(' ').toLocaleLowerCase().includes(query)) return false;
      if (minimum != null && (!Number.isFinite(minimum) || service.startingPrice == null || service.startingPrice < minimum)) return false;
      if (maximum != null && (!Number.isFinite(maximum) || service.startingPrice == null || service.startingPrice > maximum)) return false;
      return true;
    });
  }, [category, maxPrice, minPrice, myServices, requestableServices, search, services, tab, user.id]);

  const deckScope = `${tab}|${search}|${category}|${minPrice}|${maxPrice}`;
  const passedIds = passedDeck.scope === deckScope ? passedDeck.ids : new Set<string>();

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
    catch (cause) { Alert.alert('Could not update request', cause instanceof Error ? cause.message : 'Refresh and retry.'); }
    finally { setBusyId(null); }
  };
  const openChat = async (request: V2ServiceRequest) => {
    setBusyId(request.id);
    try {
      const id = await studentServicesService.openAcceptedConversation(request.id);
      router.push({ pathname: '/chat/[id]', params: { id } } as never);
    } catch (cause) { Alert.alert('Could not open conversation', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyId(null); }
  };
  const openWork = (service: StudentService) => {
    const firstUrl = service.portfolioEvidence?.flatMap((work) => work.links.map((url) => ({ url: safeExternalUrl(url), workId: work.id }))).find((entry) => entry.url)?.url;
    if (firstUrl) void Linking.openURL(firstUrl);
    else router.push({ pathname: '/service/[id]', params: { id: service.id, source: service.source || 'v2' } } as never);
  };
  const filteredRequests = requests;
  const currentService = rows.find((service) => !passedIds.has(service.id));
  const selectTab = (next: Tab) => {
    if (next !== tab) setPassedDeck({ scope: `${next}|${search}|${category}|${minPrice}|${maxPrice}`, ids: new Set() });
    if (next === 'mine') { setSearch(''); setCategory('All'); setMinPrice(''); setMaxPrice(''); }
    setTab(next);
  };
  const clearDeckFilters = () => { setPassedDeck({ scope: '', ids: new Set() }); setSearch(''); setCategory('All'); setMinPrice(''); setMaxPrice(''); };
  const startAgain = async () => {
    setPassedDeck({ scope: deckScope, ids: new Set() });
    setRefreshing(true);
    try { await onRefresh(); }
    finally { setRefreshing(false); }
  };
  return <View style={styles.root}>
    <View style={styles.toolbar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs} accessibilityLabel="Service sections">
        {([['ideas', 'Ideas'], ['problems', 'Problems'], ['roles', 'Open Roles'], ['talent', 'Find Talent'], ['find', 'Services']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => selectTab(value)} style={[styles.tab, tab === value && styles.tabActive]}><Text numberOfLines={1} style={[styles.tabText, tab === value && styles.tabTextActive]}>{label}</Text></Pressable>)}
      </ScrollView>
      <View style={styles.toolbarActions}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Search ${tab === 'roles' ? 'open roles' : tab === 'talent' ? 'students' : tab === 'ideas' ? 'ideas' : 'services'}`} onPress={() => setSearchOpen(true)} style={styles.toolbarIcon}><Ionicons name="search-outline" size={20} color={Colors.textSecondary}/></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Create" onPress={() => setCreateMenuOpen(true)} style={[styles.toolbarIcon, styles.addIcon]}><Ionicons name="add" size={23} color={Colors.textOnPrimary}/></Pressable>
      </View>
    </View>

    <View style={[styles.categoryDeck, tab !== 'ideas' && styles.hidden]}><IdeasDiscovery search={search} category={ideaCategory} onCategoriesChange={updateIdeaCategories} onOpenCreate={() => router.push({ pathname: '/ideahub/submit', params: { source: 'v2' } } as never)}/></View>
    <View style={[styles.categoryDeck, tab !== 'problems' && styles.hidden]}><ProblemSwipeExperience search={search}/></View>

    <View testID="services-marketplace-deck" style={[styles.deckArea, tab !== 'find' && styles.hidden]}>
      {loading ? <LoadingPanel/> : error ? <EmptyPanel title="Services could not be loaded" message={error} actionLabel="Retry" onAction={onRetry}/> : currentService ? <View style={styles.deckCard}>
        <SwipeCardDeck itemKey={currentService.id} passLabel="Pass" interestedLabel="Interested" disabled={requestPending} onPass={() => setPassedDeck((prior) => ({ scope: deckScope, ids: new Set([...(prior.scope === deckScope ? prior.ids : []), currentService.id]) }))} onInterested={() => onInterest(currentService)} onView={() => router.push({ pathname: '/service/[id]', params: { id: currentService.id, source: currentService.source || 'v2' } } as never)} viewLabel="View details" style={styles.deckFrame}>
          <View style={styles.serviceCardLayout}>
            <ScrollView style={styles.serviceCardScroll} contentContainerStyle={styles.serviceCardScrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <ServiceCard service={currentService} owner={false} hideDiscoveryActions saved={savedIds.has(currentService.id)} onSave={() => onToggleSave(currentService)} onDetails={() => router.push({ pathname: '/service/[id]', params: { id: currentService.id, source: currentService.source || 'v2' } } as never)} onWork={() => openWork(currentService)} onInterest={() => onInterest(currentService)} onPass={() => setPassedDeck((prior) => ({ scope: deckScope, ids: new Set([...(prior.scope === deckScope ? prior.ids : []), currentService.id]) }))}/>
            </ScrollView>
          </View>
        </SwipeCardDeck>
        <Text style={styles.deckCounter}>{rows.filter((service) => !passedIds.has(service.id)).length} services to explore</Text>
      </View> : eligibleServices.length === 0 ? <EmptyPanel title="No services available yet" message={services.some((service) => service.provider.id === user.id) ? 'Your own listings are in My Services. Other students can discover services you publish as public and available.' : 'Published public services will appear here when they are available.'} actionLabel={services.some((service) => service.provider.id === user.id) ? 'My Services' : 'Refresh'} onAction={() => services.some((service) => service.provider.id === user.id) ? selectTab('mine') : void onRefresh()}/> : rows.length === 0 && Boolean(search.trim() || category !== 'All' || minPrice.trim() || maxPrice.trim()) ? <EmptyPanel title="No services match these filters" message="Clear the search, category, or price filters to see more available services." actionLabel="Clear filters" onAction={clearDeckFilters}/> : requestableServices.length === 0 ? <EmptyPanel title="You have pending service requests" message="The providers you contacted have not responded yet. You can review those requests from the Requests tab." actionLabel="View requests" onAction={() => selectTab('requests')}/> : rows.length === 0 ? <EmptyPanel title="No published services available" message="There are no published, public, available services for this account to discover right now." actionLabel="Refresh" onAction={() => void onRefresh()}/> : <EmptyPanel title="You've seen all available services" message="You have passed every service matching your current filters." actionLabel="Start again" onAction={() => void startAgain()}/>}
    </View>
    <View style={[styles.categoryDeck, tab !== 'roles' && styles.hidden]}><TeamMatchExperience searchTerm={search}/></View>
    <View style={[styles.categoryDeck, tab !== 'talent' && styles.hidden]}><FindTalentExperience searchTerm={search}/></View>

    {tab === 'mine' ? <ScrollView testID="my-services-list" style={styles.pageScroll} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={Colors.primary}/>}>
      {myLoading && !myServices.length ? <LoadingPanel/> : myError && !myServices.length ? <EmptyPanel title="Your services could not be loaded" message={myError} actionLabel="Retry" onAction={() => void loadMine()}/> : rows.length ? rows.map((service) => <ServiceCard key={service.id} service={service} owner saved={savedIds.has(service.id)} onSave={() => onToggleSave(service)} onDetails={() => router.push({ pathname: '/service/[id]', params: { id: service.id, source: service.source || 'v2' } } as never)} onWork={() => openWork(service)} onEdit={() => onEdit(service)} onDelete={() => onDelete(service)} onRequests={() => { setDirection('received'); setTab('requests'); }} onToggleAvailability={() => { void onToggleAvailability(service).then(loadMine).catch((cause) => Alert.alert('Could not update availability', cause instanceof Error ? cause.message : 'Please retry.')); }}/>) : <EmptyPanel title="No services of your own yet" message="Add a service to share what you can offer with other students." actionLabel="Add Service" onAction={onAdd}/>}
    </ScrollView> : null}

    {tab === 'requests' ? <View style={styles.requestPane}>
      <View style={styles.requestTabs}>{([['received', 'Received'], ['sent', 'Sent']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: direction === value }} onPress={() => setDirection(value)} style={[styles.requestTab, direction === value && styles.requestTabActive]}><Text style={[styles.requestTabText, direction === value && styles.requestTabTextActive]}>{label}</Text></Pressable>)}</View>
      {requestsLoading && !requests.length ? <LoadingPanel/> : requestsError && !requests.length ? <EmptyPanel title="Requests could not be loaded" message={requestsError} actionLabel="Retry" onAction={() => void loadRequests()}/> : <ScrollView testID="service-requests-list" style={styles.pageScroll} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={Colors.primary}/>}>{filteredRequests.length ? filteredRequests.map((request) => <RequestCard key={request.id} request={request} direction={direction} busy={busyId === request.id} onAccept={() => void transitionRequest(request, 'accepted')} onDecline={() => void transitionRequest(request, 'declined')} onCancel={() => void transitionRequest(request, 'cancelled')} onOpenChat={() => void openChat(request)}/>) : <EmptyPanel title={direction === 'received' ? 'No service inquiries yet' : 'No requests sent'} message={direction === 'received' ? 'New inquiries from students will appear here.' : 'Your sent interest requests will appear here.'} actionLabel="Find Services" onAction={() => setTab('find')}/>}</ScrollView>}
    </View> : null}

    <Modal visible={searchOpen} transparent animationType="fade" onRequestClose={() => setSearchOpen(false)}>
      <View style={styles.scrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.searchSheet}>
        <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Search {tab === 'roles' ? 'open roles' : tab === 'talent' ? 'students' : tab === 'ideas' ? 'ideas' : tab === 'problems' ? 'problems' : 'services'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close search" onPress={() => setSearchOpen(false)} style={styles.toolbarIcon}><Ionicons name="close" size={21} color={Colors.textSecondary}/></Pressable></View>
        <View style={styles.searchInput}><Ionicons name="search-outline" size={18} color={Colors.textMuted}/><TextInput autoFocus accessibilityLabel={`Search ${tab === 'roles' ? 'open roles' : tab === 'talent' ? 'students' : tab === 'ideas' ? 'ideas' : tab === 'problems' ? 'problems' : 'services'}`} value={search} onChangeText={setSearch} placeholder={tab === 'roles' ? 'Team, project, role, skill...' : tab === 'talent' ? 'Student, role, or skill...' : tab === 'ideas' ? 'Title or idea description...' : tab === 'problems' ? 'Problem, domain, or skill...' : 'Title, skill, provider...'} placeholderTextColor={Colors.textMuted} returnKeyType="search" style={styles.input}/>{search ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} style={styles.clear}><Ionicons name="close-circle" size={18} color={Colors.textMuted}/></Pressable> : null}</View>
        {tab === 'ideas' ? <><Text style={styles.filterLabel}>Idea category</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{['All', ...ideaCategories].map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: ideaCategory === item }} onPress={() => setIdeaCategory(item)} style={[styles.categoryPill, ideaCategory === item && styles.categoryPillSelected]}><Text style={[styles.categoryText, ideaCategory === item && styles.categoryTextSelected]}>{item}</Text></Pressable>)}</ScrollView></> : null}
        {tab === 'find' ? <><Text style={styles.filterLabel}>Category</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{categories.map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: category === item }} onPress={() => setCategory(item)} style={[styles.categoryPill, category === item && styles.categoryPillSelected]}><Text style={[styles.categoryText, category === item && styles.categoryTextSelected]}>{item}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" accessibilityState={{ expanded: advancedOpen }} onPress={() => setAdvancedOpen((value) => !value)} style={styles.advancedToggle}><Text style={styles.advancedText}>Price range</Text><Ionicons name={advancedOpen ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textMuted}/></Pressable>{advancedOpen ? <View style={styles.priceRow}><TextInput accessibilityLabel="Minimum price" keyboardType="numeric" value={minPrice} onChangeText={setMinPrice} placeholder="Min" placeholderTextColor={Colors.textMuted} style={styles.priceInput}/><Text style={styles.toText}>to</Text><TextInput accessibilityLabel="Maximum price" keyboardType="numeric" value={maxPrice} onChangeText={setMaxPrice} placeholder="Max" placeholderTextColor={Colors.textMuted} style={styles.priceInput}/></View> : null}</> : null}
        {tab === 'find' ? <View style={styles.managementLinks}><Pressable accessibilityRole="button" onPress={() => { setSearchOpen(false); setTab('mine'); }} style={styles.profileLink}><Ionicons name="briefcase-outline" size={18} color="#A4A9B6"/><Text style={styles.profileLinkText}>Manage my services</Text></Pressable><Pressable accessibilityRole="button" onPress={() => { setSearchOpen(false); setDirection('received'); setTab('requests'); }} style={styles.profileLink}><Ionicons name="mail-outline" size={18} color="#A4A9B6"/><Text style={styles.profileLinkText}>Manage service requests</Text></Pressable></View> : null}
        {tab === 'talent' ? <Pressable accessibilityRole="button" onPress={() => { setSearchOpen(false); router.push('/open-to-teams' as never); }} style={styles.profileLink}><Ionicons name="person-circle-outline" size={18} color="#A4A9B6"/><Text style={styles.profileLinkText}>Manage my Open to Teams profile</Text></Pressable> : null}
        <Pressable accessibilityRole="button" onPress={() => setSearchOpen(false)} style={styles.doneButton}><Text style={styles.doneText}>Done</Text></Pressable>
      </KeyboardAvoidingView></View>
    </Modal>
    <Modal visible={createMenuOpen} transparent animationType="fade" onRequestClose={() => setCreateMenuOpen(false)}>
      <View style={styles.scrim}><Pressable accessibilityRole="button" accessibilityLabel="Close create menu" onPress={() => setCreateMenuOpen(false)} style={StyleSheet.absoluteFill}/><View style={styles.createSheet}><Text style={styles.sheetTitle}>Create on StudOS</Text>{[
        ['bulb-outline', 'Post Idea', () => router.push({ pathname: '/ideahub/submit', params: { source: 'v2' } } as never)],
        ['construct-outline', 'Post a Problem', () => setTab('problems')],
        ['people-outline', 'Create Team', () => router.push('/teams/create' as never)],
        ['person-add-outline', 'Open to Teams', () => router.push('/open-to-teams' as never)],
        ['briefcase-outline', 'Add Service', onAdd],
      ].map(([icon, label, action]) => <Pressable key={String(label)} accessibilityRole="button" onPress={() => { setCreateMenuOpen(false); (action as () => void)(); }} style={styles.createOption}><Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color="#E65B61"/><Text style={styles.createOptionText}>{String(label)}</Text><Ionicons name="chevron-forward" size={17} color="#8F94A1"/></Pressable>)}</View></View>
    </Modal>
  </View>;
}

function ServiceCard({ service, owner, hideDiscoveryActions, saved, onSave, onDetails, onWork, onInterest, onPass, onEdit, onDelete, onRequests, onToggleAvailability }: {
  service: StudentService; owner: boolean; hideDiscoveryActions?: boolean; saved: boolean; onSave: () => void; onDetails: () => void; onWork: () => void; onInterest?: () => void;
  onPass?: () => void;
  onEdit?: () => void; onDelete?: () => void; onRequests?: () => void; onToggleAvailability?: () => void;
}) {
  const work = (service.portfolioEvidence || []).find((entry) => entry.links.some((url) => safeExternalUrl(url)));
  const providerMeta = [shortInstitution(service.provider.college), service.provider.branch || service.provider.role].filter(Boolean).join(' · ');
  const price = priceLabel(service);
  const eta = deliveryDays(service);
  return <View style={styles.card}>
    <View style={styles.providerRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={`View ${service.provider.name}'s profile`} onPress={() => router.push(`/student/real/${service.provider.id}` as never)} style={styles.providerButton}>
        <Avatar uri={service.provider.avatar} name={service.provider.name} size={44}/>
        <View style={styles.providerCopy}><Text numberOfLines={1} style={styles.providerName}>{service.provider.name}</Text>{providerMeta ? <Text numberOfLines={1} style={styles.providerMeta}>{providerMeta}</Text> : null}</View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={saved ? `Remove ${service.title} from saved services` : `Save ${service.title}`} accessibilityState={{ selected: saved }} onPress={onSave} style={styles.bookmark}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={20} color={saved ? Colors.primary : Colors.textSecondary}/></Pressable>
    </View>
    {service.category ? <Text style={styles.categoryEyebrow}>{service.category}</Text> : null}
    <Text accessibilityRole="header" style={styles.title}>{service.title}</Text>
    {service.description ? <Text style={styles.description}>{service.description}</Text> : null}
    {service.skills.length ? <View style={styles.skills}>{service.skills.slice(0, 8).map((skill) => <Text key={skill} style={styles.skill}>{skill}</Text>)}</View> : null}
    {work ? <View style={styles.workCard}>
      <Text style={styles.workEyebrow}>FEATURED WORK</Text><Text style={styles.workTitle}>{work.title}</Text>{work.description ? <Text numberOfLines={3} style={styles.workDescription}>{work.description}</Text> : null}
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${work.title}`} onPress={() => onWork()} style={styles.workLink}><Ionicons name="open-outline" size={16} color={Colors.primary}/><Text style={styles.workLinkText}>View work</Text></Pressable>
    </View> : null}
    {(price || eta || service.deliveryMode || (service.availability && service.availability !== 'Available')) ? <View style={styles.metaRow}>
      {price ? <View style={styles.metaItem}><Text style={styles.metaLabel}>PRICE</Text><Text style={styles.metaValue}>{price}</Text></View> : null}
      {eta ? <View style={styles.metaItem}><Text style={styles.metaLabel}>DELIVERY</Text><Text style={styles.metaValue}>{eta}</Text></View> : null}
      {service.deliveryMode ? <View style={styles.metaItem}><Text style={styles.metaLabel}>MODE</Text><Text style={styles.metaValue}>{service.deliveryMode}</Text></View> : null}
      {service.availability && service.availability !== 'Available' ? <View style={styles.metaItem}><Text style={styles.metaLabel}>STATUS</Text><Text style={styles.metaValue}>{service.availability}</Text></View> : null}
    </View> : null}
    {owner ? <View style={styles.ownerActions}>
      <Pressable accessibilityRole="button" onPress={onEdit} style={styles.secondaryButton}><Ionicons name="create-outline" size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>Edit</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={service.isActive ? 'Mark service unavailable' : 'Mark service available'} onPress={onToggleAvailability} style={styles.secondaryButton}><Ionicons name={service.isActive ? 'pause-outline' : 'play-outline'} size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>{service.isActive ? 'Pause' : 'Activate'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onRequests} style={styles.secondaryButton}><Ionicons name="mail-unread-outline" size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>Inquiries</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onDelete} style={[styles.secondaryButton, styles.deleteButton]}><Ionicons name="trash-outline" size={17} color={Colors.error}/><Text style={[styles.secondaryText, styles.deleteText]}>Delete</Text></Pressable>
    </View> : hideDiscoveryActions ? null : <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Pass ${service.title}`} onPress={onPass} style={styles.passButton}><Ionicons name="close-outline" size={20} color={Colors.textSecondary}/></Pressable>
      <Pressable accessibilityRole="button" onPress={work ? onWork : onDetails} style={styles.secondaryButton}><Ionicons name={work ? 'open-outline' : 'document-text-outline'} size={17} color={Colors.textSecondary}/><Text style={styles.secondaryText}>{work ? 'View Work' : 'View Details'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onInterest} style={styles.primaryButton}><Ionicons name="chatbubble-ellipses-outline" size={17} color={Colors.textOnPrimary}/><Text style={styles.primaryText}>Interested</Text></Pressable>
    </View>}
  </View>;
}

function RequestCard({ request, direction, busy, onAccept, onDecline, onCancel, onOpenChat }: {
  request: V2ServiceRequest; direction: Direction; busy: boolean; onAccept: () => void; onDecline: () => void; onCancel: () => void; onOpenChat: () => void;
}) {
  return <View style={styles.requestCard}>
    <View style={styles.requestProvider}><Avatar uri={request.counterparty.avatar} name={request.counterparty.name} size={40}/><View style={styles.providerCopy}><Text style={styles.providerName}>{request.counterparty.name}</Text><Text numberOfLines={1} style={styles.providerMeta}>{request.counterparty.college || request.counterparty.branch || 'StudOS student'}</Text></View><Text style={styles.status}>{request.status}</Text></View>
    <Text style={styles.requestTitle}>{request.serviceTitle}</Text><Text style={styles.requestMessage}>{request.message}</Text><Text style={styles.requestDate}>{new Date(request.createdAt).toLocaleDateString()}</Text>
    {request.status === 'pending' ? <View style={styles.actions}>{direction === 'received' ? <><Pressable accessibilityRole="button" disabled={busy} onPress={onDecline} style={styles.secondaryButton}><Text style={styles.secondaryText}>Decline</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={onAccept} style={styles.primaryButton}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>Accept</Text>}</Pressable></> : <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={styles.secondaryButton}><Text style={styles.secondaryText}>Withdraw request</Text></Pressable>}</View> : request.status === 'accepted' ? <Pressable accessibilityRole="button" disabled={busy} onPress={onOpenChat} style={styles.primaryButton}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>Open conversation</Text>}</Pressable> : null}
  </View>;
}

function LoadingPanel() { return <View style={styles.statePanel}><ActivityIndicator color={Colors.primary}/><Text style={styles.stateText}>Loading…</Text></View>; }
function EmptyPanel({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel: string; onAction: () => void }) {
  return <View style={styles.statePanel}><Ionicons name="briefcase-outline" size={27} color={Colors.textMuted}/><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateText}>{message}</Text><Pressable accessibilityRole="button" onPress={onAction} style={styles.emptyAction}><Text style={styles.emptyActionText}>{actionLabel}</Text></Pressable></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: '#0B0D14' },
  toolbar: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 2, paddingRight: 2, marginBottom: 9 },
  tabsScroll: { flex: 1, minWidth: 0 },
  tabs: { alignItems: 'center', gap: 2, paddingRight: 3 },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 12 },
  tabActive: { backgroundColor: '#6D292E' },
  tabText: { color: '#A5A9B6', fontSize: 13, lineHeight: 18, fontWeight: Typography.medium },
  tabTextActive: { color: Colors.textPrimary, fontWeight: Typography.semiBold },
  toolbarActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  toolbarIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#1B1D26' },
  addIcon: { backgroundColor: '#E45D63' },
  pageScroll: { flex: 1, minHeight: 0 },
  deckArea: { flex: 1, minHeight: 0, paddingBottom: 4 },
  categoryDeck: { flex: 1, minHeight: 0 },
  hidden: { display: 'none' },
  deckCard: { flex: 1, minHeight: 0, width: '100%', maxWidth: 760, alignSelf: 'center', gap: 5 },
  deckFrame: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 20, backgroundColor: '#191B25', borderColor: '#292C38' },
  serviceCardLayout: { flex: 1, minHeight: 0 },
  serviceCardScroll: { flex: 1, minHeight: 0 },
  serviceCardScrollContent: { flexGrow: 1, paddingBottom: 8 },
  deckCounter: { minHeight: 18, color: '#A4A9B6', fontSize: 11, textAlign: 'center' },
  managementLinks: { gap: 3, borderTopWidth: 1, borderTopColor: '#292C38', paddingTop: 6 },
  profileLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  profileLinkText: { color: '#A4A9B6', fontSize: 12 },
  list: { width: '100%', alignItems: 'center', gap: 12, paddingBottom: 24 },
  card: { flexGrow: 1, width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, gap: 9, borderRadius: 18, backgroundColor: '#191B25', borderWidth: 1, borderColor: '#292C38' },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  providerButton: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  providerCopy: { flex: 1, minWidth: 0, gap: 2 },
  providerName: { color: '#FFFFFF', fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold },
  providerMeta: { color: '#A5A9B6', fontSize: 12, lineHeight: 17 },
  bookmark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  categoryEyebrow: { alignSelf: 'flex-start', marginTop: 1, color: '#E45D63', fontSize: 10, lineHeight: 14, fontWeight: Typography.semiBold, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: '#292C38' },
  title: { color: '#FFFFFF', fontSize: 23, lineHeight: 29, fontWeight: Typography.bold },
  description: { color: '#C4C8D2', fontSize: 15, lineHeight: 22 },
  skills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 1 },
  skill: { color: '#D6D8E0', backgroundColor: '#262935', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12, lineHeight: 16 },
  workCard: { padding: 13, borderRadius: 14, backgroundColor: '#262935', gap: 5 },
  workEyebrow: { color: '#A5A9B6', fontSize: 10, lineHeight: 14, letterSpacing: 0.7, fontWeight: Typography.semiBold },
  workTitle: { color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: Typography.semiBold },
  workDescription: { color: '#C4C8D2', fontSize: 13, lineHeight: 18 },
  workLink: { minHeight: 36, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 },
  workLinkText: { color: '#E45D63', fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 2 },
  metaItem: { minWidth: 75, gap: 2 },
  metaLabel: { color: '#A5A9B6', fontSize: 10, lineHeight: 14, letterSpacing: 0.6, fontWeight: Typography.semiBold },
  metaValue: { color: '#FFFFFF', fontSize: 13, lineHeight: 18, fontWeight: Typography.medium },
  actions: { flexDirection: 'row', gap: 7, marginTop: 2 },
  passButton: { width: 44, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#262935' },
  ownerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  secondaryButton: { minHeight: 46, flex: 1, minWidth: 90, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, backgroundColor: '#262935' },
  secondaryText: { color: '#D5D7DF', fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold },
  primaryButton: { minHeight: 46, flex: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, backgroundColor: '#E45D63' },
  primaryText: { color: '#FFFFFF', fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold },
  deleteButton: { backgroundColor: '#321F24' },
  deleteText: { color: Colors.error },
  requestPane: { flex: 1, minHeight: 0 },
  requestTabs: { height: 48, flexDirection: 'row', gap: 8, paddingBottom: 8 },
  requestTab: { minHeight: 40, minWidth: 86, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#1B1D26' },
  requestTabActive: { backgroundColor: '#702B34' },
  requestTabText: { color: '#A5A9B6', fontSize: 13, lineHeight: 18 },
  requestTabTextActive: { color: '#FFFFFF', fontWeight: Typography.semiBold },
  requestCard: { width: '100%', maxWidth: 760, padding: 16, gap: 10, borderRadius: 16, backgroundColor: '#1B1D26', borderWidth: 1, borderColor: '#292C36' },
  requestProvider: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9 },
  status: { color: '#A5A9B6', fontSize: 11, textTransform: 'capitalize' },
  requestTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: Typography.semiBold },
  requestMessage: { color: '#C4C8D2', fontSize: 14, lineHeight: 20 },
  requestDate: { color: '#A5A9B6', fontSize: 11 },
  statePanel: { flex: 1, minHeight: 190, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 22 },
  stateTitle: { color: '#FFFFFF', fontSize: 17, lineHeight: 23, fontWeight: Typography.semiBold, textAlign: 'center' },
  stateText: { color: '#A5A9B6', fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 390 },
  emptyAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#702B34' },
  emptyActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: Typography.semiBold },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay },
  searchSheet: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#1B1D26', gap: 12 },
  createSheet: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 18, paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#1B1D26', gap: 6 },
  createOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#252833' },
  createOptionText: { flex: 1, color: '#FFFFFF', fontSize: 14, fontWeight: Typography.medium },
  sheetHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: '#FFFFFF', fontSize: 19, lineHeight: 25, fontWeight: Typography.semiBold },
  searchInput: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#11141D' },
  input: { flex: 1, minWidth: 0, minHeight: 44, color: '#FFFFFF', fontSize: 14 },
  clear: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  filterLabel: { marginTop: 3, color: '#A5A9B6', fontSize: 12, lineHeight: 17, fontWeight: Typography.semiBold },
  categoryRow: { alignItems: 'center', gap: 7, paddingRight: 6 },
  categoryPill: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#262935' },
  categoryPillSelected: { backgroundColor: '#702B34' },
  categoryText: { color: '#A5A9B6', fontSize: 12, lineHeight: 16 },
  categoryTextSelected: { color: '#FFFFFF', fontWeight: Typography.semiBold },
  advancedToggle: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  advancedText: { color: '#D5D7DF', fontSize: 13, fontWeight: Typography.medium },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  priceInput: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 11, backgroundColor: '#11141D', color: '#FFFFFF' },
  toText: { color: '#A5A9B6' },
  doneButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E45D63' },
  doneText: { color: '#FFFFFF', fontSize: 14, fontWeight: Typography.semiBold },
});
