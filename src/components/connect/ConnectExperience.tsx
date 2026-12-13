import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { Header } from '../navigation/Header';
import { Avatar } from '../ui/Avatar';
import { EmptyState } from '../ui/EmptyState';
import { useApp } from '../../context/AppContext';
import { StudentDirectoryProfile, CommunityPost } from '../../types/index';
import { StudentService } from '../../services/homeDiscoveryData';
import { studentDirectoryService } from '../../services/studentDirectoryService';
import { chatService, chatRequestsEnabled } from '../../services/shared/messaging/chatService';
import { studentServicesService } from '../../services/studentServicesService';
import { VisibilitySelector, type ContentVisibility } from '../ui/VisibilitySelector';
import { ServiceCategoryPicker } from '../ui/ServiceCategoryPicker';
import { parseServicePrice } from '../../utils/serviceListing';
import { subscribeSavedContentChanges } from '../../services/shared/events/savedContentEvents';
import { studentCommunityService, StudentTeamOpening } from '../../services/studentCommunityService';
import { DiscoveryItem, SwipeableCardFrame } from '../cards/DiscoverySwipeCard';
import { matchesConnectSearch } from '../../utils/connectSearch';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';
import { v2SwipeRepository } from '../../services/v2/discovery/v2SwipeRepository';
import { v2TeamOpeningRepository } from '../../services/v2/content/v2TeamOpeningRepository';
import { runSingleFlight } from '../../services/v2/services/submissionGuard.mjs';

type Section = 'services' | 'teammates';
const sections: { id: Section; title: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'services', title: 'Services', icon: 'construct-outline' },
  { id: 'teammates', title: 'Teammates', icon: 'people-outline' },
];
const unique = (values: (string | undefined)[]) => [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))];
type ServiceFilters = { minimumPrice: string; maximumPrice: string };
type TeammateFilters = { college: string; branch: string; studyYear: string; skill: string };
const emptyServiceFilters: ServiceFilters = { minimumPrice: '', maximumPrice: '' };
const emptyTeammateFilters: TeammateFilters = { college: '', branch: '', studyYear: '', skill: '' };
const postFromService = (service: StudentService): CommunityPost => ({
  id: `service:${service.id}`, type: 'service', title: service.title, content: service.description,
  author: { id: service.provider.id, identity: service.provider.identity, name: service.provider.name, avatar: service.provider.avatar, college: service.provider.branchYear, role: service.provider.role },
  createdAt: service.createdAt || '', createdAtTimestamp: service.createdAt ? Date.parse(service.createdAt) : 0,
  category: service.category, skills: service.provider.skills, servicePricing: service.startingPrice == null ? undefined : service.source === 'v2' ? service.pricingType === 'free' ? 'Free' : service.pricingType === 'hourly' ? `₹${service.startingPrice.toLocaleString('en-IN')} / hour` : `₹${service.startingPrice.toLocaleString('en-IN')} fixed` : `Starting at \u20B9${service.startingPrice.toLocaleString('en-IN')}`,
  metadata: { v2Service: service.source === 'v2' },
});

export default function ConnectExperience() {
  const routeParams = useLocalSearchParams<{ section?: string; search?: string; editServiceId?: string }>();
  const { user, refreshAll } = useApp();
  const [serviceRows, setServiceRows] = useState<StudentService[]>([]);
  const [savedServiceIds, setSavedServiceIds] = useState<Set<string>>(new Set());
  const [openingRows, setOpeningRows] = useState<StudentTeamOpening[]>([]);
  const [resultsViewportHeight, setResultsViewportHeight] = useState(0);
  const [serviceState, setServiceState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [openingState, setOpeningState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [serviceError, setServiceError] = useState('');
  const [openingError, setOpeningError] = useState('');
  const initialSection: Section = routeParams.section === 'teammates' || routeParams.section === 'people' ? 'teammates' : 'services';
  const [section, setSection] = useState<Section>(initialSection);
  const [teamProfiles, setTeamProfiles] = useState<StudentDirectoryProfile[]>([]);
  const [teamPeopleState, setTeamPeopleState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [teamPeopleError, setTeamPeopleError] = useState('');
  const [teammateView, setTeammateView] = useState<'students' | 'roles'>('students');
  const [serviceSearch, setServiceSearch] = useState(initialSection === 'services' && typeof routeParams.search === 'string' ? routeParams.search : '');
  const [teammateSearch, setTeammateSearch] = useState(initialSection === 'teammates' && typeof routeParams.search === 'string' ? routeParams.search : '');
  const [serviceCategory, setServiceCategory] = useState('All');
  const [serviceFilters, setServiceFilters] = useState<ServiceFilters>(emptyServiceFilters);
  const [teammateFilters, setTeammateFilters] = useState<TeammateFilters>(emptyTeammateFilters);
  const [filterDraft, setFilterDraft] = useState<ServiceFilters | TeammateFilters>(emptyServiceFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [requested, setRequested] = useState<string[]>([]);
  const [detailItem, setDetailItem] = useState<DiscoveryItem | null>(null);
  const [requestItem, setRequestItem] = useState<DiscoveryItem | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestUnavailable, setRequestUnavailable] = useState('');
  const [createKind, setCreateKind] = useState<'' | 'service' | 'opening'>('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>();
  const [formDescription, setFormDescription] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formRole, setFormRole] = useState('');
  const [formSkills, setFormSkills] = useState('');
  const [formOpenings, setFormOpenings] = useState('1');
  const [formTeamId, setFormTeamId] = useState('');
  const [ownedTeams, setOwnedTeams] = useState<Awaited<ReturnType<typeof v2TeamOpeningRepository.ownedTeams>>>([]);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [formVisibility, setFormVisibility] = useState<ContentVisibility>('public');
  const [createError, setCreateError] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const discoveryRequestId = React.useRef(0);
  const serviceSubmitPromise = React.useRef<Promise<void> | null>(null);
  const openingSubmitPromise = React.useRef<Promise<void> | null>(null);
  const search = section === 'services' ? serviceSearch : teammateSearch;
  const setSearch = (value: string) => section === 'services' ? setServiceSearch(value) : setTeammateSearch(value);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (routeParams.section === 'services') setSection('services');
      if (routeParams.section === 'teammates' || routeParams.section === 'people') setSection('teammates');
      if (typeof routeParams.search === 'string') {
        if (routeParams.section === 'teammates' || routeParams.section === 'people') setTeammateSearch(routeParams.search);
        else setServiceSearch(routeParams.search);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [routeParams.section, routeParams.search]);

  const loadDiscoveryRecords = React.useCallback(async () => {
    const requestId = ++discoveryRequestId.current;
    setServiceState('loading'); setOpeningState('loading'); setServiceError(''); setOpeningError('');
    const [servicesResult, openingsResult] = await Promise.allSettled([
      studentServicesService.listDiscoverable(),
      isV2Enabled('V2_SWIPE') ? v2SwipeRepository.teamOpenings() : studentCommunityService.teamOpenings(),
    ]);
    if (requestId !== discoveryRequestId.current) return;
    if (servicesResult.status === 'fulfilled') { setServiceRows(servicesResult.value); setServiceState('ready'); }
    else { setServiceError(servicesResult.reason instanceof Error ? servicesResult.reason.message : 'Student services could not be loaded.'); setServiceRows([]); setServiceState('error'); }
    if (openingsResult.status === 'fulfilled') { setOpeningRows(openingsResult.value); setOpeningState('ready'); }
    else { setOpeningError(openingsResult.reason instanceof Error ? openingsResult.reason.message : 'Openings could not be loaded.'); setOpeningRows([]); setOpeningState('error'); }
  }, []);
  React.useEffect(() => { const timer = setTimeout(() => { void loadDiscoveryRecords(); }, 0); return () => clearTimeout(timer); }, [loadDiscoveryRecords]);
  React.useEffect(() => {
    let active = true;
    const unsubscribe = subscribeSavedContentChanges(({ kind, id, saved }) => {
      if (kind !== 'service') return;
      setSavedServiceIds((current) => { const next = new Set(current); if (saved) next.add(id); else next.delete(id); return next; });
    });
    void studentServicesService.savedRows().then((rows) => { if (active) setSavedServiceIds(new Set(rows.map((row) => row.service_id))); }).catch((cause) => { if (__DEV__) console.warn('[Service bookmarks] Could not load saved state.', cause); });
    return () => { active = false; unsubscribe(); };
  }, [user.id]);

  React.useEffect(() => {
    let alive = true;
    studentDirectoryService.list({ limit: 300, openToTeams: true, completedOnly: true, excludeAuthUserId: user.id }).then((page) => {
      if (alive) { setTeamProfiles(page.students); setTeamPeopleState('ready'); }
    }).catch((cause) => {
      if (alive) { setTeamPeopleError(cause instanceof Error ? cause.message : 'Could not load team discovery.'); setTeamPeopleState('error'); console.warn('[Connect team discovery] Could not load opted-in profiles.', { code: (cause as any)?.code, message: cause instanceof Error ? cause.message : 'Request failed' }); }
    });
    return () => { alive = false; };
  }, [user.id]);

  const services = useMemo(() => serviceRows.filter((service) => service.isActive === true).map(postFromService), [serviceRows]);
  const teamPosts = useMemo(() => openingRows.map((opening): CommunityPost => ({
    id: `opening:${opening.id}`, type: opening.contentKind === 'idea' ? 'idea' : opening.contentKind === 'project' ? 'project' : 'event_collab', title: opening.contentTitle || opening.roleTitle,
    content: opening.description,
    author: { id: opening.author.id, identity: opening.author.identity, name: opening.author.name, avatar: opening.author.avatar, college: [opening.author.college, opening.author.degree, opening.author.branch].filter(Boolean).join(' Â· '), role: opening.author.branch || opening.author.degree },
    createdAt: opening.createdAt, createdAtTimestamp: Date.parse(opening.createdAt) || 0,
    category: opening.category || opening.eventName, tags: opening.tags || [], links: opening.links || [], skills: opening.skillsNeeded,
    rolesNeeded: (opening.rolesNeeded?.length ? opening.rolesNeeded : [opening.roleTitle]) as CommunityPost['rolesNeeded'], eventName: opening.eventName, eventRoleNeeded: opening.roleTitle, openPositions: opening.openings ?? undefined,
    problemStatement: opening.problemStatement || undefined, proposedSolution: opening.proposedSolution || undefined, targetAudience: opening.targetAudience || undefined,
    stage: opening.stage as CommunityPost['stage'], metadata: { v2ContentKind: opening.contentKind, collaborationOpen: opening.collaborationOpen, teamTitle: opening.teamTitle },
  })), [openingRows]);
  const allItems = useMemo<DiscoveryItem[]>(() => {
    const posts = section === 'services' ? services : teammateView === 'roles' ? teamPosts : [];
    if (section === 'teammates' && teammateView === 'students') return teamProfiles.map((profile) => ({ kind: 'person', id: `person:${profile.identity.type}:${profile.id}`, person: { id: `${profile.identity.type}:${profile.id}`, identity: profile.identity, profile, author: { id: profile.id, identity: profile.identity, name: profile.name, avatar: profile.avatar, college: [profile.college, profile.degree, profile.branch].filter(Boolean).join(' Â· '), role: profile.branch || profile.degree }, posts: [], skills: profile.skills } }));
    return posts.map((post) => ({ kind: 'post', id: post.id, post }));
  }, [section, services, teamPosts, teammateView, teamProfiles]);
  const serviceCategories = useMemo(() => unique(serviceRows.filter((service) => service.isActive).map((service) => service.category)).sort((a, b) => a.localeCompare(b)), [serviceRows]);
  const candidates = useMemo(() => {
    const term = (section === 'services' ? serviceSearch : teammateSearch).trim().toLowerCase();
    return allItems.filter((item) => {
      if (skipped.includes(item.id) || requested.includes(item.id)) return false;
      const tags = item.kind === 'person'
        ? [...item.person.skills, ...(item.person.profile?.interests || []), item.person.profile?.college || '', item.person.profile?.branch || '']
        : [...(item.post.skills || []), ...(item.post.rolesNeeded || []), item.post.category || '', item.post.eventName || ''];
      const text = item.kind === 'person'
        ? [item.person.author.name, item.person.profile?.college, item.person.profile?.branch, item.person.profile?.degree, item.person.profile?.shortBio, ...tags].join(' ')
        : [item.post.title, item.post.content, item.post.category, item.post.eventName, item.post.author.name, item.post.author.college, item.post.problemStatement, item.post.proposedSolution, item.post.targetAudience, ...tags].join(' ');
      if (!matchesConnectSearch(text, tags, term, 'All')) return false;
      if (section === 'services' && item.kind === 'post') {
        if (serviceCategory !== 'All' && item.post.category?.toLowerCase() !== serviceCategory.toLowerCase()) return false;
        const service = serviceRows.find((row) => row.id === item.post.id.replace(/^service:/, ''));
        const min = Number(serviceFilters.minimumPrice); const max = Number(serviceFilters.maximumPrice);
        if ((serviceFilters.minimumPrice || serviceFilters.maximumPrice) && service?.startingPrice == null) return false;
        if (serviceFilters.minimumPrice && service && service.startingPrice! < min) return false;
        if (serviceFilters.maximumPrice && service && service.startingPrice! > max) return false;
        return true;
      }
      if (section === 'teammates') {
        const profile = item.kind === 'person' ? item.person.profile : undefined;
        const openingKey = item.kind === 'post' ? item.post.id.replace(/^opening:/, '') : '';
        const opening = item.kind === 'post' ? openingRows.find((row) => row.id === openingKey || row.id === openingKey.replace(/^v2:/, '')) : undefined;
        const college = profile?.college || opening?.author.college || '';
        const branch = profile?.branch || opening?.author.branch || '';
        const year = profile?.studyYear || opening?.author.studyYear || '';
        const skills = item.kind === 'person' ? [...item.person.skills, ...(profile?.interests || [])] : item.post.skills || [];
        if (teammateFilters.college.trim() && !college.toLowerCase().includes(teammateFilters.college.trim().toLowerCase())) return false;
        if (teammateFilters.branch.trim() && !branch.toLowerCase().includes(teammateFilters.branch.trim().toLowerCase())) return false;
        if (teammateFilters.studyYear.trim() && !year.toLowerCase().includes(teammateFilters.studyYear.trim().toLowerCase())) return false;
        if (teammateFilters.skill.trim() && !skills.some((skill) => skill.toLowerCase().includes(teammateFilters.skill.trim().toLowerCase()))) return false;
      }
      return true;
    });
  }, [allItems, openingRows, requested, section, serviceCategory, serviceFilters, serviceRows, serviceSearch, skipped, teammateFilters, teammateSearch]);
  const contactTarget = (item: DiscoveryItem): { id?: string; serviceId?: string; demo: boolean } => {
    if (item.kind === 'person') return { id: item.person.identity?.type === 'real' ? item.person.identity.id : undefined, demo: item.person.identity?.type !== 'real' };
    const identity = item.post.author.identity;
    if (item.post.type === 'service') return { id: identity?.type === 'real' ? identity.id : undefined, serviceId: item.post.id.replace(/^service:/, ''), demo: identity?.type !== 'real' };
    return { id: identity?.type === 'real' ? identity.id : undefined, demo: identity?.type !== 'real' };
  };
  const error = section === 'services' ? serviceState === 'error' ? serviceError : '' : teammateView === 'students' ? teamPeopleState === 'error' ? teamPeopleError : '' : openingState === 'error' ? openingError : '';
  const loading = section === 'services' ? serviceState === 'loading' : teammateView === 'students' ? teamPeopleState === 'loading' : openingState === 'loading';
  const sectionTitle = section === 'services' ? 'Services' : teammateView === 'students' ? 'Teammates' : 'Open roles & projects';
  const activeFilterCount = section === 'services'
    ? Number(serviceCategory !== 'All') + Number(Boolean(serviceFilters.minimumPrice)) + Number(Boolean(serviceFilters.maximumPrice))
    : Object.values(teammateFilters).filter((value) => Boolean(value.trim())).length;
  const openFilters = () => { setFilterDraft(section === 'services' ? { ...serviceFilters } : { ...teammateFilters }); setFiltersOpen(true); };
  const applyFilters = () => {
    if (section === 'services') setServiceFilters(filterDraft as ServiceFilters);
    else setTeammateFilters(filterDraft as TeammateFilters);
    setFiltersOpen(false);
  };
  const clearFilters = () => {
    if (section === 'services') setServiceFilters(emptyServiceFilters);
    else setTeammateFilters(emptyTeammateFilters);
    setFiltersOpen(false);
  };

  const pass = (item: DiscoveryItem) => setSkipped((currentIds) => currentIds.includes(item.id) ? currentIds : [...currentIds, item.id]);
  const beginRequest = (item: DiscoveryItem) => {
    if (item.kind === 'post' && item.post.id.startsWith('opening:') && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.post.id.replace(/^opening:(?:v2:)?/, ''))) {
      router.push({ pathname: '/v2-content/[id]', params: { id: item.post.id.replace(/^opening:(?:v2:)?/, '') } } as never);
      return;
    }
    if (!chatRequestsEnabled && !(section === 'teammates' && item.kind === 'post')) {
      Alert.alert('Messages unavailable', 'Starting new conversations is temporarily unavailable.');
      return;
    }
    if (section === 'teammates' && item.kind === 'post') {
      setRequestUnavailable(item.post.author.identity?.type === 'demo'
        ? 'This is a demonstration opening. It is view-only and does not accept applications.'
        : 'Secure requests for student team openings are not available yet. No request or membership will be created.');
      setRequestItem(item); setMessage(''); return;
    }
    setRequestUnavailable('');
    const target = contactTarget(item);
    if (!target.id) {
      Alert.alert('Messaging unavailable', target.demo ? 'This demonstration profile is viewable, but it is not linked to a contactable STUDOS account.' : 'The provider does not resolve to a contactable student account.');
      return;
    }
    if (target.id === user.id) return;
    router.push({ pathname: '/messages', params: { recipient: target.id, intro: section === 'services' ? 'Hi, Iâ€™m interested in this service. Iâ€™d like to discuss my requirements, timeline, and budget.' : 'Hi, Iâ€™d like to connect and learn more about your skills and interests.' } });
  };
  const submitRequest = async () => {
    if (!requestItem || busy) return;
    setBusy(true);
    try {
      if (section === 'teammates' && requestItem.kind === 'post') throw new Error('Team opening applications are not connected to an authorized backend workflow.');
      else {
        const target = contactTarget(requestItem);
        if (!target.id) throw new Error('This student does not have a contactable account.');
        if (!chatRequestsEnabled) throw new Error('Starting new conversations is temporarily unavailable.');
        const context = requestItem.kind === 'post' && requestItem.post.type === 'service' ? `Service: ${requestItem.post.title}\n\n` : '';
        const requestMessage = `${context}${message}`;
        if (requestMessage.length > 1000) throw new Error('Keep the introduction under 1,000 characters.');
        await chatService.createRequest(target.id, requestMessage);
      }
      setRequested((ids) => ids.includes(requestItem.id) ? ids : [...ids, requestItem.id]);
      setRequestItem(null); setMessage('');
      Alert.alert('Request sent', 'Your request is pending. This does not confirm acceptance, membership, purchase, or payment.');
    } catch (cause) {
      Alert.alert('Request not sent', cause instanceof Error ? cause.message : 'Please try again.');
    } finally { setBusy(false); }
  };
  const openDetails = (item: DiscoveryItem) => {
    if (item.kind === 'person') router.push(`/student/${item.person.identity?.type || 'demo'}/${item.person.profile?.id || item.person.author.id}` as never);
    else if (item.post.type === 'service') router.push({ pathname: '/service/[id]', params: { id: item.post.id.replace(/^service:/, ''), source: item.post.metadata?.v2Service === true ? 'v2' : 'legacy' } } as never);
    else setDetailItem(item);
  };
  const toggleServiceSave = async (item: DiscoveryItem) => {
    if (item.kind !== 'post' || item.post.type !== 'service') return;
    const id = item.post.id.replace(/^service:/, ''); const wasSaved = savedServiceIds.has(id);
    setSavedServiceIds((currentIds) => { const next = new Set(currentIds); if (wasSaved) next.delete(id); else next.add(id); return next; });
    try { const next = await studentServicesService.toggleSaved(id, item.post.metadata?.v2Service === true ? 'v2' : 'legacy'); setSavedServiceIds((currentIds) => { const updated = new Set(currentIds); if (next) updated.add(id); else updated.delete(id); return updated; }); }
    catch (cause) { setSavedServiceIds((currentIds) => { const updated = new Set(currentIds); if (wasSaved) updated.add(id); else updated.delete(id); return updated; }); Alert.alert('Could not save service', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const retryCurrent = () => {
    if (section === 'teammates' && teammateView === 'students') {
      setTeamPeopleState('loading'); setTeamPeopleError('');
      void studentDirectoryService.list({ limit: 300, openToTeams: true, completedOnly: true, excludeAuthUserId: user.id }).then((page) => { setTeamProfiles(page.students); setTeamPeopleState('ready'); }).catch((cause) => { setTeamPeopleError(cause instanceof Error ? cause.message : 'Could not load team discovery.'); setTeamPeopleState('error'); });
      return;
    }
    void loadDiscoveryRecords();
  };
  const onRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (section === 'teammates' && teammateView === 'students') {
        const page = await studentDirectoryService.list({ limit: 300, openToTeams: true, completedOnly: true, excludeAuthUserId: user.id });
        setTeamProfiles(page.students);
        setTeamPeopleState('ready');
        setTeamPeopleError('');
      } else {
        await loadDiscoveryRecords();
      }
    } catch (cause) {
      if (section === 'teammates' && teammateView === 'students') {
        setTeamPeopleError(cause instanceof Error ? cause.message : 'Could not load team discovery.');
        setTeamPeopleState('error');
      }
    } finally {
      setRefreshing(false);
    }
  };
  const openCreate = (kind: 'service' | 'opening') => {
    setEditingServiceId(null); setCreateKind(kind); setCreateError(''); setFormTitle(''); setFormCategory(undefined); setFormDescription(''); setFormPrice(''); setFormRole(''); setFormSkills(''); setFormOpenings('1'); setFormVisibility('public'); setFormTeamId('');
    if (kind === 'opening') {
      setTeamsLoading(true);
      void v2TeamOpeningRepository.ownedTeams().then((teams) => { setOwnedTeams(teams); if (teams.length === 1) setFormTeamId(teams[0].id); })
        .catch((cause) => setCreateError(cause instanceof Error ? cause.message : 'Your teams could not be loaded.'))
        .finally(() => setTeamsLoading(false));
    }
  };
  const submitServiceContribution = async () => {
    if (createBusy) return;
    setCreateBusy(true); setCreateError('');
    const wasEditing = Boolean(editingServiceId);
    try {
      if (!formCategory) throw new Error('Choose a service category.');
      const input = { title: formTitle, description: formDescription, categoryId: formCategory, priceFrom: parseServicePrice(formPrice), visibility: formVisibility };
      const saved = wasEditing
        ? await studentServicesService.update(editingServiceId!, { ...input, isActive: true }, 'v2')
        : await studentServicesService.create(input);

      // The repository only returns after it has reloaded this canonical V2 ID.
      // Keep this server-confirmed row visible even if the subsequent feed refresh fails.
      setServiceRows((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      setServiceState('ready');
      setServiceError('');
      setCreateKind('');
      setEditingServiceId(null);
      await Promise.allSettled([refreshAll(), loadDiscoveryRecords()]);
      setServiceRows((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      setServiceState('ready');
      setServiceError('');
      Alert.alert(wasEditing ? 'Service updated' : 'Service published',
        formVisibility === 'private' ? 'Your service is private.' : 'Your service is visible in Connect.');
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : 'Could not save this service.');
    } finally {
      setCreateBusy(false);
    }
  };
  const submitOpeningContribution = async () => {
    if (createBusy) return;
    setCreateBusy(true); setCreateError('');
    try {
      const opening = await studentCommunityService.createTeamOpening({ teamId: formTeamId, eventName: formTitle, roleTitle: formRole, description: formDescription, skillsNeeded: formSkills.split(',').map((skill) => skill.trim()).filter(Boolean), openings: Number(formOpenings), visibility: formVisibility });
      if (opening.visibility === 'public') setOpeningRows((current) => [opening, ...current.filter((row) => row.id !== opening.id)]);
      setTeammateView('roles'); setCreateKind('');
      await Promise.allSettled([refreshAll(), loadDiscoveryRecords()]);
      if (opening.visibility === 'public') setOpeningRows((current) => [opening, ...current.filter((row) => row.id !== opening.id)]);
      Alert.alert('Role published', opening.visibility === 'private' ? 'Your private teammate role was saved.' : 'Your teammate opening is now visible in Connect.');
    } catch (cause) { setCreateError(cause instanceof Error ? cause.message : 'Could not save this contribution.'); }
    finally { setCreateBusy(false); }
  };
  const submitContribution = async () => createKind === 'service'
    ? runSingleFlight(serviceSubmitPromise, submitServiceContribution)
    : createKind === 'opening' ? runSingleFlight(openingSubmitPromise, submitOpeningContribution) : undefined;
  const editService = (service: StudentService) => {
    if (service.source !== 'v2') { Alert.alert('Editing unavailable', 'Historical services remain readable, but editing them in V2 is not supported.'); return; }
    setEditingServiceId(service.id.replace(/^service:/, ''));
    setFormTitle(service.title); setFormCategory(service.categoryId); setFormDescription(service.description); setFormPrice(service.startingPrice == null ? '' : String(service.startingPrice)); setFormVisibility(service.visibility === 'private' ? 'private' : 'public'); setCreateError(''); setCreateKind('service');
  };
  React.useEffect(() => {
    if (!routeParams.editServiceId) return;
    const service = serviceRows.find((row) => row.id === routeParams.editServiceId);
    if (!service) return;
    const timer = setTimeout(() => { editService(service); router.setParams({ editServiceId: undefined }); }, 0);
    return () => clearTimeout(timer);
  }, [routeParams.editServiceId, serviceRows]);
  const deleteService = (service: StudentService) => Alert.alert('Delete service?', 'This removes your service from Connect.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { if (service.source !== 'v2') { Alert.alert('Removal unavailable', 'Historical services remain readable, but V2 removal is only available for V2 service IDs.'); return; } void studentServicesService.remove(service.id.replace(/^service:/, ''), 'v2').then(async () => { await refreshAll(); await loadDiscoveryRecords(); }).catch((cause) => Alert.alert('Could not delete service', cause instanceof Error ? cause.message : 'Please try again.')); } },
  ]);
  const displayName = (item: DiscoveryItem) => item.kind === 'person' ? item.person.author.name : item.post.type === 'service' ? item.post.title : item.post.eventName || item.post.title;
  const stretchedListItemStyle = resultsViewportHeight > 0 ? { height: resultsViewportHeight } : undefined;
  const renderCandidate = ({ item }: { item: DiscoveryItem }) => {
    if (section === 'services' && item.kind === 'post' && item.post.type === 'service') {
      const id = item.post.id.replace(/^service:/, '');
      const service = serviceRows.find((row) => row.id === id);
      if (!service) return null;
      const isOwner = service.provider.id === user.id;
      const saved = savedServiceIds.has(id);
      const providerMeta = [service.provider.college, service.provider.branchYear || service.provider.role].filter(Boolean).join(' · ');
      return <SwipeableCardFrame style={[styles.listItem, stretchedListItemStyle]} onSkip={() => pass(item)} onInterest={() => beginRequest(item)} canSwipeRight={!isOwner} rightLabel="Message">
        <View style={[styles.discoveryCard, styles.serviceCard]}>
          <View style={styles.serviceKindRow}>
            <View style={styles.serviceIconTile}><Ionicons name="construct-outline" size={21} color={Colors.textMuted}/></View>
            <View style={styles.serviceKindCopy}>
              <Text style={styles.serviceTitle} numberOfLines={2}>{service.title}</Text>
              <Text style={styles.serviceCategory} numberOfLines={2}>{service.category || 'Student service'}</Text>
            </View>
          </View>
          <View style={styles.serviceDescriptionBlock}>
            <Text style={styles.serviceSectionLabel}>What&apos;s offered</Text>
            <Text style={styles.serviceDescription} numberOfLines={4}>{service.description || 'No description provided.'}</Text>
          </View>
          {service.startingPrice != null ? <View style={styles.servicePriceRow}><Ionicons name="pricetag-outline" size={17} color={Colors.textMuted}/><Text style={styles.servicePrice}>{service.startingPrice === 0 ? 'Free' : `Starting at ₹${service.startingPrice.toLocaleString('en-IN')}`}</Text></View> : null}
          <View style={styles.serviceDivider}/>
          <Pressable accessibilityRole="button" accessibilityLabel={`View ${service.provider.name}'s profile`} onPress={() => router.push(`/student/real/${service.provider.id}` as never)} style={styles.serviceProviderRow}>
            <Avatar uri={service.provider.avatar} name={service.provider.name} size={46}/>
            <View style={styles.serviceProviderCopy}>
              <Text style={styles.serviceProviderName}>{service.provider.name}</Text>
              {providerMeta ? <Text style={styles.serviceProviderMeta} numberOfLines={2}>{providerMeta}</Text> : null}
            </View>
          </Pressable>
        </View>
        <View style={[styles.cardActions, styles.serviceCardActions]}>
          <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Unsave service' : 'Save service'} accessibilityState={{ selected: saved }} onPress={() => void toggleServiceSave(item)} style={[styles.cardAction, styles.serviceCardAction]}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={17} color={saved ? Colors.primary : Colors.textSecondary}/><Text style={styles.serviceCardActionText}>{saved ? 'Saved' : 'Save'}</Text></Pressable>
          {isOwner ? <>
            <Pressable accessibilityRole="button" onPress={() => editService(service)} style={[styles.cardAction, styles.serviceCardAction]}><Ionicons name="create-outline" size={17} color={Colors.textSecondary}/><Text style={styles.serviceCardActionText}>Edit</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => deleteService(service)} style={[styles.cardAction, styles.serviceCardAction, styles.deleteCardAction]}><Ionicons name="trash-outline" size={17} color={Colors.error}/><Text style={[styles.serviceCardActionText, styles.deleteText]}>Delete</Text></Pressable>
          </> : <Pressable accessibilityRole="button" accessibilityLabel="Contact service provider" accessibilityHint="Swipe right on this card to open an in-app message." disabled={busy} onPress={() => beginRequest(item)} style={[styles.cardAction, styles.serviceCardAction]}><Ionicons name="chatbubble-outline" size={17} color={Colors.textSecondary}/><Text style={styles.serviceCardActionText}>Contact</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={() => openDetails(item)} style={[styles.cardAction, styles.serviceCardAction]}><Ionicons name="arrow-forward" size={17} color={Colors.textSecondary}/><Text style={styles.serviceCardActionText}>View details</Text></Pressable>
        </View>
      </SwipeableCardFrame>;
    }
    if (item.kind === 'person') {
      const profile = item.person.profile;
      const skills = unique(item.person.skills.length ? item.person.skills : profile?.skills || []).slice(0, 5);
      const interests = unique(profile?.interests || []).join(' · ');
      const studyDetails = [profile?.degree, profile?.studyYear ? `Year ${profile.studyYear}` : '', profile?.gradYear ? `Class of ${profile.gradYear}` : ''].filter(Boolean).join(' · ');
      return <SwipeableCardFrame style={[styles.listItem, stretchedListItemStyle]} onSkip={() => pass(item)} onInterest={() => beginRequest(item)} rightLabel="Message">
        <View style={[styles.discoveryCard, styles.profileCard]}>
          <View style={styles.profileHero}>
            <Avatar uri={item.person.author.avatar} name={item.person.author.name} size={52}/>
            <View style={styles.personCardCopy}>
              <Text style={styles.personCardName}>{item.person.author.name}</Text>
              <Text style={styles.personCardBranch}>{profile?.branch || profile?.degree || 'Student'}</Text>
              <Text style={styles.personCardCollege}>{profile?.college || 'College not provided'}</Text>
            </View>
          </View>
          {profile?.openToTeams ? <View style={[styles.openBadge, styles.profileOpenBadge]}><Ionicons name="people-outline" size={13} color={Colors.primary}/><Text style={styles.openBadgeText}>Open to Teams</Text></View> : null}
          <Text style={styles.profileSectionTitle}>Student profile</Text>
          <View style={styles.profileSection}>
            <Text style={styles.profileLabel}>TOP SKILLS</Text>
            {skills.length ? <View style={styles.profileSkillRow}>{skills.map((skill) => <Text key={skill} style={styles.profileSkillTag}>{skill}</Text>)}</View> : <Text style={styles.profileDetailText}>No skills listed</Text>}
          </View>
          {studyDetails ? <View style={styles.profileStudyCard}>
            <View style={styles.profileStudyIcon}><Ionicons name="school-outline" size={18} color={Colors.primary}/></View>
            <View style={styles.profileInfoCopy}><Text style={styles.profileLabel}>STUDY</Text><Text style={styles.profileInfoValue}>{studyDetails}</Text></View>
          </View> : null}
          {interests ? <View style={styles.profileSection}>
            <Text style={styles.profileLabel}>INTERESTS</Text>
            <Text style={styles.profileDetailText}>{interests}</Text>
          </View> : null}
          {profile?.shortBio ? <View style={styles.profileSection}>
            <Text style={styles.profileLabel}>ABOUT</Text>
            <Text style={styles.profileDetailText}>{profile.shortBio}</Text>
          </View> : null}
        </View>
        <View style={styles.teamCardActions}>
          <Pressable accessibilityRole="button" onPress={() => pass(item)} style={[styles.cardAction, styles.teamCardAction]}><Ionicons name="close-outline" size={17} color={Colors.textSecondary}/><Text style={styles.teamCardActionText}>Pass</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => openDetails(item)} style={[styles.cardAction, styles.teamCardAction]}><Ionicons name="person-outline" size={17} color={Colors.textSecondary}/><Text style={styles.teamCardActionText}>View profile</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => beginRequest(item)} style={[styles.cardAction, styles.teamCardAction, styles.primaryCardAction]}><Ionicons name="chatbubble-outline" size={17} color={Colors.textOnPrimary}/><Text style={[styles.teamCardActionText, styles.teamPrimaryActionText]}>Message</Text></Pressable>
        </View>
      </SwipeableCardFrame>;
    }
    const isOwner = item.post.author.identity?.type === 'real' && item.post.author.identity.id === user.id;
    const openingSkills = unique(item.post.skills || []).slice(0, 5);
    const openingId = item.post.id.replace(/^opening:/, '');
    const opening = openingRows.find((row) => row.id === openingId || row.id === openingId.replace(/^v2:/, ''));
    return <SwipeableCardFrame style={[styles.listItem, stretchedListItemStyle]} onSkip={() => pass(item)} onInterest={() => beginRequest(item)} canSwipeRight={!isOwner} rightLabel="Message">
      <View style={[styles.discoveryCard, styles.teamOpeningCard]}>
        <View style={styles.teamOpeningHeader}>
          <Avatar uri={item.post.author.avatar} name={item.post.author.name} size={48}/>
          <View style={styles.personCardCopy}>
          <Text style={styles.teamOpeningEyebrow}>{typeof item.post.metadata?.teamTitle === 'string' ? item.post.metadata.teamTitle : item.post.eventName || 'Team opening'}</Text>
            <Text style={styles.teamOpeningAuthor}>{item.post.author.name}</Text>
            {item.post.author.college ? <Text style={styles.personCardCollege}>{item.post.author.college}</Text> : null}
          </View>
        </View>
        <Text style={styles.teamOpeningTitle}>{item.post.title}</Text>
        {item.post.content ? <View style={styles.profileSection}>
          <Text style={styles.profileLabel}>{item.post.type === 'event_collab' ? 'ABOUT THIS TEAM' : 'ABOUT THIS ' + (opening?.contentKind || 'PROJECT').toUpperCase()}</Text>
          <Text style={styles.serviceDescription}>{item.post.content}</Text>
        </View> : null}
        {item.post.problemStatement ? <View style={styles.profileSection}><Text style={styles.profileLabel}>PROBLEM</Text><Text style={styles.serviceDescription}>{item.post.problemStatement}</Text></View> : null}
        {item.post.proposedSolution ? <View style={styles.profileSection}><Text style={styles.profileLabel}>PROPOSED SOLUTION</Text><Text style={styles.serviceDescription}>{item.post.proposedSolution}</Text></View> : null}
        {item.post.targetAudience ? <View style={styles.profileSection}><Text style={styles.profileLabel}>TARGET AUDIENCE</Text><Text style={styles.serviceDescription}>{item.post.targetAudience}</Text></View> : null}
        {openingSkills.length ? <View style={styles.profileSection}>
          <Text style={styles.profileLabel}>REQUIRED SKILLS</Text>
          <View style={styles.profileSkillRow}>{openingSkills.map((skill) => <Text key={skill} style={styles.profileSkillTag}>{skill}</Text>)}</View>
        </View> : null}
        {item.post.rolesNeeded?.length ? <View style={styles.profileSection}><Text style={styles.profileLabel}>ROLES NEEDED</Text><View style={styles.profileSkillRow}>{unique(item.post.rolesNeeded).slice(0, 6).map((role) => <Text key={role} style={styles.profileSkillTag}>{role}</Text>)}</View></View> : null}
        {opening?.skillsOffered?.length ? <View style={styles.profileSection}>
          <Text style={styles.profileLabel}>YOUR SKILLS OFFERED</Text>
          <View style={styles.profileSkillRow}>{unique(opening.skillsOffered).slice(0, 6).map((skill) => <Text key={skill} style={styles.profileSkillTag}>{skill}</Text>)}</View>
        </View> : null}
        {opening?.matchingSkills?.length ? <Text style={styles.profileDetailText}>Matches your skills: {opening.matchingSkills.join(', ')}</Text> : null}
        {opening?.missingSkills?.length ? <Text style={styles.profileDetailText}>Still needed: {opening.missingSkills.join(', ')}</Text> : null}
        {item.post.tags?.length ? <View style={styles.profileSkillRow}>{unique(item.post.tags).slice(0, 5).map((tag) => <Text key={tag} style={styles.profileSkillTag}>#{tag}</Text>)}</View> : null}
        {item.post.links?.map((url) => <Pressable key={url} accessibilityRole="link" onPress={() => { try { const parsed = new URL(url); if (['http:', 'https:'].includes(parsed.protocol)) void Linking.openURL(parsed.toString()); } catch { /* Ignore invalid stored links. */ } }}><Text style={styles.profileDetailText}>{url}</Text></Pressable>)}
        {opening?.openings != null ? <View style={styles.openingsMetaCard}>
          <View style={styles.profileStudyIcon}><Ionicons name="people-outline" size={18} color={Colors.primary}/></View>
          <View style={styles.profileInfoCopy}><Text style={styles.profileLabel}>OPEN POSITIONS</Text><Text style={styles.profileInfoValue}>{item.post.openPositions ?? 1} {item.post.openPositions === 1 ? 'role' : 'roles'} available</Text></View>
        </View> : opening?.collaborationOpen ? <View style={styles.openBadge}><Ionicons name="people-outline" size={13} color={Colors.primary}/><Text style={styles.openBadgeText}>Open to collaborators</Text></View> : null}
      </View>
      <View style={styles.teamCardActions}>
        <Pressable accessibilityRole="button" onPress={() => pass(item)} style={[styles.cardAction, styles.teamCardAction]}><Ionicons name="close-outline" size={17} color={Colors.textSecondary}/><Text style={styles.teamCardActionText}>Pass</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => openDetails(item)} style={[styles.cardAction, styles.teamCardAction]}><Ionicons name="document-text-outline" size={17} color={Colors.textSecondary}/><Text style={styles.teamCardActionText}>View details</Text></Pressable>
        {!isOwner ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => beginRequest(item)} style={[styles.cardAction, styles.teamCardAction, styles.primaryCardAction]}><Ionicons name="chatbubble-outline" size={17} color={Colors.textOnPrimary}/><Text style={[styles.teamCardActionText, styles.teamPrimaryActionText]}>Message</Text></Pressable> : null}
      </View>
    </SwipeableCardFrame>;
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Header hideGreeting showSearch={false} />
    <View testID="connect-active-content" style={styles.content}>
    <View style={styles.segmentRow}>{sections.map((entry) => <Pressable key={entry.id} accessibilityRole="tab" accessibilityState={{ selected: section === entry.id }} onPress={() => { setSection(entry.id); setSkipped([]); setRequested([]); }} style={[styles.segment, section === entry.id && styles.segmentActive]}><Ionicons name={entry.icon} size={16} color={section === entry.id ? Colors.primary : Colors.textMuted}/><Text style={[styles.segmentText, section === entry.id && styles.segmentTextActive]}>{entry.title}</Text></Pressable>)}</View>
    <View style={styles.toolbarRow}>
      <View style={styles.searchRow}><Ionicons name="search-outline" size={18} color={Colors.textMuted}/><TextInput accessibilityLabel={section === 'services' ? 'Search services' : 'Search students and skills'} value={search} onChangeText={setSearch} placeholder={section === 'services' ? 'Search services...' : 'Search students, skills...'} placeholderTextColor={Colors.textMuted} style={styles.search}/>{search ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} style={styles.clearSearch}><Ionicons name="close-circle" size={18} color={Colors.textMuted}/></Pressable> : null}</View>
      <Pressable accessibilityRole="button" accessibilityLabel={section === 'services' ? 'Add service' : teammateView === 'students' ? 'Create team' : 'Post role'} accessibilityHint={section === 'services' ? 'Opens the service form' : teammateView === 'students' ? 'Opens the team form' : 'Opens the role form'} onPress={() => { if (section === 'teammates' && teammateView === 'students') router.push('/teams/create' as never); else openCreate(section === 'services' ? 'service' : 'opening'); }} style={styles.addAction}><Ionicons name="add" size={20} color={Colors.textOnPrimary}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={activeFilterCount ? `Filters, ${activeFilterCount} active` : 'Open filters'} accessibilityHint="Opens filter options" accessibilityState={{ expanded: filtersOpen }} onPress={openFilters} style={[styles.filterButton, activeFilterCount > 0 && styles.filterButtonActive]}><Ionicons name="options-outline" size={20} color={activeFilterCount ? Colors.primary : Colors.textSecondary}/>{activeFilterCount ? <View style={styles.filterBadge}><Text style={styles.filterBadgeText}>{activeFilterCount}</Text></View> : null}</Pressable>
    </View>
    {section === 'teammates' ? <View style={styles.subsectionTabs}>{(['students', 'roles'] as const).map((value) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: teammateView === value }} onPress={() => { setTeammateView(value); setSkipped([]); setRequested([]); }} style={[styles.subsectionTab, teammateView === value && styles.subsectionTabSelected]}><Text style={[styles.subsectionText, teammateView === value && styles.subsectionTextSelected]}>{value === 'students' ? 'Open to Teams' : 'Open roles'}</Text></Pressable>)}<Pressable accessibilityRole="button" accessibilityLabel="View teams" onPress={() => router.push('/teams' as never)} style={styles.subsectionTab}><Text style={styles.subsectionText}>Teams</Text></Pressable></View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll} contentContainerStyle={styles.categoryRow}>{['All', ...serviceCategories].map((category) => <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected: serviceCategory === category }} onPress={() => setServiceCategory(category)} style={[styles.categoryPill, serviceCategory === category && styles.categoryPillActive]}><Text style={[styles.categoryText, serviceCategory === category && styles.categoryTextActive]}>{category}</Text></Pressable>)}</ScrollView>}
    <View testID="connect-results-area" style={styles.resultsArea}>
      {loading ? <View style={styles.loadingResults}><View style={styles.skeletonCard}><View style={styles.skeletonLineWide}/><View style={styles.skeletonLineShort}/><View style={styles.skeletonLineMeta}/></View><View style={styles.skeletonCard}><View style={styles.skeletonLineWide}/><View style={styles.skeletonLineShort}/><View style={styles.skeletonLineMeta}/></View></View>
        : error ? <View style={styles.emptyResults}><EmptyState icon="cloud-offline-outline" title={`Couldn't load ${sectionTitle.toLowerCase()}`} description={error} actionTitle="Retry" onAction={retryCurrent} style={styles.empty}/></View>
          : candidates.length === 0 ? <View style={styles.emptyResults}><EmptyState
            icon={section === 'services' ? 'construct-outline' : 'people-outline'}
            title={allItems.length ? 'No matching results' : section === 'services' ? 'No services yet' : teammateView === 'students' ? 'No teammates available' : 'No open roles or projects'}
            description={skipped.length ? 'You have passed all current suggestions.' : allItems.length ? 'Try a different search or adjust your filters.' : section === 'services' ? 'Student services will appear here when they are shared.' : teammateView === 'students' ? 'Students who enable Open to Teams appear here.' : 'Team openings and collaborative ideas or projects appear here when students share them.'}
            actionTitle={skipped.length ? 'Undo passes' : allItems.length ? 'Clear search and filters' : section === 'services' ? 'Add Service' : 'Refresh'}
            onAction={() => {
              if (skipped.length) setSkipped([]);
              else if (allItems.length) { setSearch(''); setServiceCategory('All'); setServiceFilters(emptyServiceFilters); setTeammateFilters(emptyTeammateFilters); }
              else if (section === 'services') openCreate('service');
              else retryCurrent();
            }}
            style={styles.empty}
          /></View>
            : <FlatList testID="connect-results-list" data={candidates} keyExtractor={(item) => item.id} renderItem={renderCandidate} style={styles.resultsList} contentContainerStyle={styles.resultsContent} onLayout={(event) => setResultsViewportHeight(Math.max(0, Math.round(event.nativeEvent.layout.height)))} pagingEnabled={true} snapToInterval={resultsViewportHeight > 0 ? resultsViewportHeight : undefined} snapToAlignment="start" decelerationRate="fast" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={Colors.primary} colors={[Colors.primary]} />} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={true} bounces={true} alwaysBounceVertical={true} overScrollMode="always" nestedScrollEnabled={true} scrollEventThrottle={16} ListFooterComponent={skipped.length ? <Pressable accessibilityRole="button" onPress={() => setSkipped([])} style={styles.undo}><Ionicons name="arrow-undo-outline" size={15} color={Colors.primary}/><Text style={styles.undoText}>Undo passed suggestions</Text></Pressable> : undefined} />}
    </View>
    </View>
    <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}><View style={styles.scrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.filterSheet}><View style={styles.sheetHandle}/><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{section === 'services' ? 'Filter services' : 'Filter teammates'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={() => setFiltersOpen(false)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.filterFields}>{section === 'services' ? <><Text style={styles.inputLabel}>Price range (₹)</Text><View style={styles.priceFields}><TextInput accessibilityLabel="Minimum price" value={(filterDraft as ServiceFilters).minimumPrice} onChangeText={(value) => setFilterDraft((draft) => ({ ...(draft as ServiceFilters), minimumPrice: value }))} keyboardType="decimal-pad" placeholder="Minimum" placeholderTextColor={Colors.textMuted} style={[styles.formInput, styles.priceInput]}/><TextInput accessibilityLabel="Maximum price" value={(filterDraft as ServiceFilters).maximumPrice} onChangeText={(value) => setFilterDraft((draft) => ({ ...(draft as ServiceFilters), maximumPrice: value }))} keyboardType="decimal-pad" placeholder="Maximum" placeholderTextColor={Colors.textMuted} style={[styles.formInput, styles.priceInput]}/></View><Text style={styles.sheetMuted}>Category is selected from the chips above the results.</Text></> : <>{([['college', 'College'], ['branch', 'Branch or major'], ['studyYear', 'Study year'], ['skill', 'Skill']] as const).map(([key, label]) => <View key={key}><Text style={styles.inputLabel}>{label}</Text><TextInput accessibilityLabel={label} value={(filterDraft as TeammateFilters)[key]} onChangeText={(value) => setFilterDraft((draft) => ({ ...(draft as TeammateFilters), [key]: value }))} placeholder={`Any ${label.toLowerCase()}`} placeholderTextColor={Colors.textMuted} style={styles.formInput}/></View>)}</>}</ScrollView><View style={styles.filterFooter}><Pressable accessibilityRole="button" onPress={clearFilters} style={styles.clearFilters}><Text style={styles.clearFiltersText}>Clear</Text></Pressable><Pressable accessibilityRole="button" onPress={applyFilters} style={styles.applyFilters}><Text style={styles.applyFiltersText}>Apply filters</Text></Pressable></View></KeyboardAvoidingView></View></Modal>
    <Modal visible={Boolean(requestItem)} transparent animationType="slide" onRequestClose={() => { setRequestItem(null); setRequestUnavailable(''); }}><View style={styles.scrim}><View style={styles.sheet}><View style={styles.sheetHandle}/><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{section === 'services' ? 'Interested in this service?' : section === 'teammates' && requestItem?.kind === 'post' ? 'Request to join' : 'Send a connect request'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { setRequestItem(null); setRequestUnavailable(''); }}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View>{requestItem ? <><Text style={styles.sheetSub}>{displayName(requestItem)}</Text>{requestItem.kind === 'post' && requestItem.post.servicePricing ? <Text style={styles.sheetMuted}>{requestItem.post.servicePricing} Â· No purchase or payment is created by this request.</Text> : null}{requestItem.kind === 'person' && requestItem.person.identity?.type === 'demo' ? <Text style={styles.sheetMuted}>This demo profile cannot receive a request through STUDOS.</Text> : null}{requestUnavailable ? <Text style={styles.unavailableNotice}>{requestUnavailable}</Text> : null}<Text style={styles.inputLabel}>{section === 'teammates' && requestItem.kind === 'post' ? 'Introduce your relevant skills' : 'Message'}</Text><TextInput value={message} onChangeText={setMessage} placeholder={section === 'services' ? 'Describe what you need, timeline, and detailsâ€¦' : 'Share a short introductionâ€¦'} placeholderTextColor={Colors.textMuted} multiline maxLength={2000} style={styles.messageInput}/><Text style={styles.sheetMuted}>A request stays pending until the recipient responds. It does not create membership or a purchase.</Text><Pressable accessibilityRole="button" onPress={() => void submitRequest()} disabled={(section === 'teammates' && requestItem.kind === 'post') || busy || !message.trim() || (requestItem.kind === 'person' && requestItem.person.identity?.type !== 'real')} style={[styles.submit, ((section === 'teammates' && requestItem.kind === 'post') || busy || !message.trim() || (requestItem.kind === 'person' && requestItem.person.identity?.type !== 'real')) && styles.disabled]}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.submitText}>Send Request</Text>}</Pressable></> : null}</View></View></Modal>
    <Modal visible={Boolean(detailItem)} transparent animationType="fade" onRequestClose={() => setDetailItem(null)}><View style={styles.scrim}><View style={styles.detailSheet}><Pressable accessibilityRole="button" onPress={() => setDetailItem(null)} style={styles.closeDetail}><Ionicons name="close" size={21} color={Colors.textMuted}/></Pressable>{detailItem ? <><Text style={styles.sheetTitle}>{displayName(detailItem)}</Text><Text style={styles.sheetSub}>{detailItem.kind === 'person' ? [detailItem.person.profile?.degree, detailItem.person.profile?.branch, detailItem.person.profile?.college].filter(Boolean).join(' Â· ') : [detailItem.post.category, detailItem.post.author.name].filter(Boolean).join(' Â· ')}</Text><ScrollView style={{ maxHeight: 360 }}><Text style={styles.detailBody}>{detailItem.kind === 'person' ? detailItem.person.profile?.shortBio || 'No public biography has been added.' : detailItem.post.content}</Text>{detailItem.kind === 'person' ? <Text style={styles.detailBody}>{unique(detailItem.person.skills).join(' Â· ')}</Text> : <Text style={styles.detailBody}>{unique(detailItem.post.skills || []).join(' Â· ')}</Text>}</ScrollView></> : null}</View></View></Modal>
    <Modal visible={Boolean(createKind)} transparent animationType="slide" onRequestClose={() => { if (!createBusy) setCreateKind(''); }}><View style={styles.scrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheet}><View style={styles.sheetHandle}/><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{createKind === 'opening' ? 'Add teammate role' : editingServiceId ? 'Edit service' : 'Add service'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close form" disabled={createBusy} onPress={() => setCreateKind('')}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" style={styles.createFields}>
      {createKind === 'opening' ? <><Text style={styles.inputLabel}>Your team</Text>{teamsLoading ? <ActivityIndicator color={Colors.primary}/> : ownedTeams.length ? <View style={styles.teamChoices}>{ownedTeams.map((team) => <Pressable key={team.id} accessibilityRole="radio" accessibilityState={{ checked: formTeamId === team.id }} onPress={() => setFormTeamId(team.id)} style={[styles.teamChoice, formTeamId === team.id && styles.teamChoiceSelected]}><Text style={styles.teamChoiceText}>{team.title}</Text></Pressable>)}</View> : <><Text style={styles.sheetMuted}>Create a team before publishing a teammate role.</Text><Pressable accessibilityRole="button" onPress={() => { setCreateKind(''); router.push('/teams/create' as never); }} style={styles.teamChoice}><Text style={styles.teamChoiceText}>Create team</Text></Pressable></>}</> : null}
      <Text style={styles.inputLabel}>{createKind === 'opening' ? 'Project or team name' : 'Service title'}</Text><TextInput value={formTitle} onChangeText={setFormTitle} maxLength={120} placeholder={createKind === 'opening' ? 'e.g. Campus navigation app' : 'e.g. Web development'} placeholderTextColor={Colors.textMuted} style={styles.formInput}/>
      {createKind === 'service' ? <><Text style={styles.inputLabel}>Category</Text><ServiceCategoryPicker value={formCategory} preserveExistingId={editingServiceId ? formCategory : undefined} onChange={setFormCategory}/></> : <><Text style={styles.inputLabel}>Role required</Text><TextInput value={formRole} onChangeText={setFormRole} maxLength={120} placeholder="e.g. UI designer" placeholderTextColor={Colors.textMuted} style={styles.formInput}/></>}
      <Text style={styles.inputLabel}>Description</Text><TextInput value={formDescription} onChangeText={setFormDescription} maxLength={2000} multiline placeholder="What are you offering or building?" placeholderTextColor={Colors.textMuted} style={[styles.formInput, styles.formTextarea]}/>
      {createKind === 'service' ? <><Text style={styles.inputLabel}>Fixed price (₹, enter 0 for free)</Text><TextInput accessibilityLabel="Fixed price in rupees" value={formPrice} onChangeText={setFormPrice} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={Colors.textMuted} style={styles.formInput}/></> : <><Text style={styles.inputLabel}>Skills needed (comma separated)</Text><TextInput value={formSkills} onChangeText={setFormSkills} placeholder="React, UI design" placeholderTextColor={Colors.textMuted} style={styles.formInput}/><Text style={styles.inputLabel}>Number of openings</Text><TextInput value={formOpenings} onChangeText={setFormOpenings} keyboardType="number-pad" placeholder="1" placeholderTextColor={Colors.textMuted} style={styles.formInput}/></>}
      <VisibilitySelector compactSegmented value={formVisibility} onChange={setFormVisibility} />
      {createError ? <Text accessibilityRole="alert" style={styles.formError}>{createError}</Text> : null}
      <Pressable accessibilityRole="button" disabled={createBusy} onPress={() => void submitContribution()} style={[styles.submit, createBusy && styles.disabled]}>{createBusy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.submitText}>{editingServiceId ? 'Save changes' : createKind === 'opening' ? 'Publish role' : 'Publish service'}</Text>}</Pressable>
    </ScrollView></KeyboardAvoidingView></View></Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch', paddingHorizontal: Spacing.screenPadding },
  segmentRow: { width: '100%', flexShrink: 0, flexDirection: 'row', gap: 4, marginTop: 1 },
  segment: { flex: 1, minWidth: 0, minHeight: 42, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 6, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  segmentActive: { borderBottomColor: Colors.primary },
  segmentText: { color: Colors.textMuted, fontSize: 13, fontWeight: Typography.medium },
  segmentTextActive: { color: Colors.textPrimary },
  toolbarRow: { width: '100%', flexShrink: 0, paddingTop: 4, paddingBottom: 4, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchRow: { flex: 1, minWidth: 0, height: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 11, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  search: { flex: 1, minWidth: 0, color: Colors.textPrimary, fontSize: 13, paddingVertical: 6, outlineStyle: 'none' as any },
  clearSearch: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  addAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.primary },
  filterButton: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, position: 'relative' },
  filterButtonActive: { borderColor: Colors.primaryBorder, backgroundColor: Colors.primarySubtle },
  filterBadge: { position: 'absolute', top: 3, right: 3, minWidth: 16, height: 16, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: Colors.primary },
  filterBadgeText: { color: Colors.textOnPrimary, fontSize: 9, fontWeight: Typography.bold },
  categoryScroll: { flexGrow: 0, flexShrink: 0, width: '100%', marginTop: 1, marginBottom: 3 },
  categoryRow: { gap: 6, alignItems: 'center' },
  categoryPill: { minHeight: 34, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 17, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  categoryPillActive: { borderColor: Colors.primaryBorder, backgroundColor: Colors.primarySubtle },
  categoryText: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.medium },
  categoryTextActive: { color: Colors.primary, fontWeight: Typography.semiBold },
  subsectionTabs: { width: '100%', flexShrink: 0, flexDirection: 'row', gap: 8, marginTop: 2, marginBottom: 4 },
  subsectionTab: { flex: 1, minWidth: 0, minHeight: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  subsectionTabSelected: { borderColor: Colors.primaryBorder, backgroundColor: Colors.primarySubtle },
  subsectionText: { color: Colors.textMuted, fontSize: 13, fontWeight: Typography.medium },
  subsectionTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  resultsArea: { flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch', backgroundColor: Colors.background, paddingTop: 5 },
  loadingResults: { flex: 1, minHeight: 0, width: '100%', gap: 10 },
  emptyResults: { flex: 1, minHeight: 0, width: '100%', alignItems: 'center', justifyContent: 'center' },
  resultsList: { flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch' },
  resultsContent: { width: '100%', alignSelf: 'stretch', alignItems: 'stretch', flexGrow: 1, paddingTop: 0 },
  listItem: { width: '100%', alignSelf: 'stretch', flexShrink: 0 },
  discoveryCard: { flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, gap: 9 },
  serviceCard: { gap: 0 },
  serviceKindRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceIconTile: { width: 46, height: 46, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surfaceHighlight },
  serviceKindCopy: { flex: 1, minWidth: 0, gap: 2 },
  serviceCategory: { color: Colors.textMuted, fontSize: 12, lineHeight: 17 },
  cardTitleCopy: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { color: Colors.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: Typography.semiBold },
  categoryLabel: { color: Colors.primary, fontSize: 11, lineHeight: 15, fontWeight: Typography.medium },
  serviceTitle: { color: Colors.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: Typography.semiBold },
  iconAction: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.surfaceElevated },
  cardDescription: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17 },
  serviceDescriptionBlock: { width: '100%', marginTop: 12 },
  serviceSectionLabel: { color: Colors.textMuted, fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold, marginBottom: 4 },
  serviceDescription: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  servicePriceRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 12 },
  servicePrice: { color: Colors.textSecondary, fontSize: 14, lineHeight: 19 },
  serviceDivider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border, marginTop: 14, marginBottom: 10 },
  serviceProviderRow: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceProviderCopy: { flex: 1, minWidth: 0, gap: 2 },
  serviceProviderName: { color: Colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold, flexShrink: 1 },
  serviceProviderMeta: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  serviceCardActions: { width: '100%', alignSelf: 'stretch', alignItems: 'stretch', gap: 6, paddingTop: 0, borderTopWidth: 0, marginTop: 10, minHeight: 48 },
  serviceCardAction: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 2, flexDirection: 'column', gap: 2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  serviceCardActionText: { color: Colors.textSecondary, fontSize: 11, lineHeight: 14, fontWeight: Typography.semiBold, textAlign: 'center', flexShrink: 1 },
  cardAction: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 10, backgroundColor: Colors.surfaceElevated },
  cardActionText: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.medium },
  cardActionSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  detailsAction: { backgroundColor: Colors.primarySubtle },
  deleteCardAction: { backgroundColor: Colors.errorSubtle },
  deleteText: { color: Colors.error },
  primaryCardAction: { backgroundColor: Colors.primary },
  profileCard: { gap: 0 },
  teamOpeningCard: { gap: 0 },
  profileHero: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12 },
  personCardCopy: { flex: 1, minWidth: 0, gap: 2 },
  personCardName: { color: Colors.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: Typography.semiBold },
  personCardBranch: { color: Colors.textSecondary, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  personCardCollege: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  openBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9, backgroundColor: Colors.primarySubtle },
  profileOpenBadge: { marginTop: 8 },
  openBadgeText: { color: Colors.primary, fontSize: 11, lineHeight: 15, fontWeight: Typography.semiBold },
  profileSectionTitle: { color: Colors.textPrimary, fontSize: 17, lineHeight: 23, fontWeight: Typography.semiBold, marginTop: 14, marginBottom: 5 },
  profileSection: { marginTop: 12 },
  profileLabel: { color: Colors.textMuted, fontSize: 11, lineHeight: 15, fontWeight: Typography.bold, letterSpacing: 0.5, marginBottom: 5 },
  profileSkillRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 },
  profileSkillTag: { maxWidth: '100%', flexShrink: 1, color: Colors.textSecondary, fontSize: 12, lineHeight: 16, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, backgroundColor: Colors.surfaceElevated },
  profileDetailText: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  profileStudyCard: { width: '100%', minWidth: 0, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated },
  openingsMetaCard: { width: '100%', minWidth: 0, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated },
  profileStudyIcon: { width: 34, height: 34, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: Colors.primarySubtle },
  profileInfoCopy: { flex: 1, minWidth: 0 },
  profileInfoValue: { color: Colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold, flexShrink: 1 },
  teamOpeningHeader: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  teamOpeningEyebrow: { color: Colors.primary, fontSize: 12, lineHeight: 17, fontWeight: Typography.semiBold },
  teamOpeningAuthor: { color: Colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold },
  teamOpeningTitle: { color: Colors.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: Typography.semiBold, marginTop: 14 },
  teamCardActions: { width: '100%', alignSelf: 'stretch', flexDirection: 'row', alignItems: 'stretch', gap: 6, marginTop: 10, minHeight: 48 },
  teamCardAction: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 2, flexDirection: 'column', gap: 2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  teamCardActionText: { color: Colors.textSecondary, fontSize: 11, lineHeight: 14, fontWeight: Typography.medium, textAlign: 'center', flexShrink: 1 },
  teamPrimaryActionText: { color: Colors.textOnPrimary },
  skeletonCard: { minHeight: 96, marginBottom: 10, padding: 14, justifyContent: 'center', gap: 9, borderRadius: 15, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  skeletonLineWide: { width: '68%', height: 12, borderRadius: 6, backgroundColor: Colors.surfaceElevated },
  skeletonLineShort: { width: '42%', height: 9, borderRadius: 5, backgroundColor: Colors.surfaceElevated },
  skeletonLineMeta: { width: '82%', height: 8, borderRadius: 5, backgroundColor: Colors.surfaceElevated },
  undo: { alignSelf: 'center', minHeight: 42, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  undoText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.medium },
  empty: { width: '100%' },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay },
  sheet: { width: '100%', maxWidth: 680, alignSelf: 'center', maxHeight: '88%', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  filterSheet: { width: '100%', maxWidth: 680, maxHeight: '88%', alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  sheetHandle: { width: 38, height: 4, borderRadius: 4, backgroundColor: Colors.textMuted, opacity: 0.4, alignSelf: 'center', marginBottom: 15 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sheetTitle: { color: Colors.textPrimary, fontSize: 20, lineHeight: 27, fontWeight: Typography.bold, flex: 1 },
  sheetSub: { color: Colors.primary, fontSize: 14, fontWeight: Typography.semiBold, marginTop: 10 },
  sheetMuted: { color: Colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  filterFields: { paddingBottom: 10 },
  priceFields: { flexDirection: 'row', gap: 9 },
  priceInput: { flex: 1 },
  filterFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 10 },
  clearFilters: { minHeight: 46, minWidth: 90, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: Colors.border },
  clearFiltersText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold },
  applyFilters: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.primary },
  applyFiltersText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  unavailableNotice: { color: Colors.accentAmber, fontSize: 12, lineHeight: 19, marginTop: 12, padding: 11, borderRadius: 11, backgroundColor: Colors.accentAmberSubtle },
  inputLabel: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold, marginTop: 16, marginBottom: 7 },
  messageInput: { minHeight: 110, maxHeight: 180, borderWidth: 1, borderColor: Colors.border, borderRadius: 13, backgroundColor: Colors.background, color: Colors.textPrimary, padding: 12, textAlignVertical: 'top', fontSize: 14 },
  submit: { minHeight: 50, marginTop: 18, borderRadius: 14, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: Colors.textOnPrimary, fontSize: 14, fontWeight: Typography.bold },
  disabled: { opacity: 0.45 },
  detailSheet: { alignSelf: 'center', width: '100%', maxWidth: 620, maxHeight: '86%', padding: 22, borderTopLeftRadius: 23, borderTopRightRadius: 23, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  closeDetail: { alignSelf: 'flex-end', width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  detailBody: { color: Colors.textSecondary, fontSize: 14, lineHeight: 22, marginTop: 14 },
  createFields: { marginTop: 4 },
  teamChoices: { gap: 8 },
  teamChoice: { minHeight: 44, justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, marginTop: 5 },
  teamChoiceSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySubtle },
  teamChoiceText: { color: Colors.textPrimary, fontSize: 13 },
  formInput: { minHeight: 44, borderWidth: 1, borderColor: Colors.border, borderRadius: 11, backgroundColor: Colors.background, color: Colors.textPrimary, paddingHorizontal: 12, fontSize: 13 },
  formTextarea: { minHeight: 90, textAlignVertical: 'top', paddingTop: 11 },
  formError: { color: Colors.error, fontSize: 12, lineHeight: 18, marginTop: 10 },
});
