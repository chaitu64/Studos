import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { Header } from '../navigation/Header';
import { useApp } from '../../context/AppContext';
import { CommunityPost } from '../../types/index';
import { StudentService } from '../../services/homeDiscoveryData';
import { chatService, chatRequestsEnabled } from '../../services/shared/messaging/chatService';
import { studentServicesService } from '../../services/studentServicesService';
import { VisibilitySelector, type ContentVisibility } from '../ui/VisibilitySelector';
import { ServiceCategoryPicker } from '../ui/ServiceCategoryPicker';
import { parseServicePrice } from '../../utils/serviceListing';
import { subscribeSavedContentChanges } from '../../services/shared/events/savedContentEvents';
import { DiscoveryItem } from '../cards/DiscoverySwipeCard';
import { v2TeamOpeningRepository } from '../../services/v2/content/v2TeamOpeningRepository';
import { runSingleFlight } from '../../services/v2/services/submissionGuard.mjs';
import { ServiceMarketplace } from '../services/ServiceMarketplace';
import { servicePublishingDiagnostic, servicePublishingErrorMessage } from '../../services/v2/services/v2ServicePublishingErrors.mjs';

type Section = 'services' | 'teammates';

const serviceFailureMessage = (cause: unknown) => {
  const failure = cause as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown } | null;
  if (__DEV__) console.error('[Services discovery] Load failed', { code: failure?.code, message: failure?.message, details: failure?.details, hint: failure?.hint });
  const message = typeof failure?.message === 'string' ? failure.message : cause instanceof Error ? cause.message : '';
  if (/failed to fetch|network request failed|networkerror/i.test(message)) return 'You appear to be offline. Check your connection and retry.';
  if (message) return `${failure?.code ? `[${failure.code}] ` : ''}${message}`;
  return 'Student services could not be loaded. Retry the request.';
};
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
  const [serviceState, setServiceState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [serviceError, setServiceError] = useState('');
  const [section, setSection] = useState<Section>(routeParams.section === 'teammates' || routeParams.section === 'roles' ? 'teammates' : 'services');
  const initialCategory: 'ideas' | 'find' | 'roles' | 'talent' = ['roles', 'teammates'].includes(routeParams.section || '') ? 'roles' : ['talent', 'people'].includes(routeParams.section || '') ? 'talent' : ['services', 'find'].includes(routeParams.section || '') ? 'find' : 'ideas';
  const [requested, setRequested] = useState<string[]>([]);
  const [requestItem, setRequestItem] = useState<DiscoveryItem | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestUnavailable, setRequestUnavailable] = useState('');
  const [createKind, setCreateKind] = useState<'' | 'service' | 'opening'>('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>();
  const [formDescription, setFormDescription] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formPricingType, setFormPricingType] = useState<'free' | 'fixed' | 'hourly' | 'negotiable'>('fixed');
  const [formDeliveryMode, setFormDeliveryMode] = useState<'online' | 'offline' | 'hybrid'>('online');
  const [formCurrency, setFormCurrency] = useState('INR');
  const [formAvailable, setFormAvailable] = useState(true);
  const [formDeliveryMin, setFormDeliveryMin] = useState('');
  const [formDeliveryMax, setFormDeliveryMax] = useState('');
  const [formRevisions, setFormRevisions] = useState('');
  const [formDeliverables, setFormDeliverables] = useState('');
  const [formExclusions, setFormExclusions] = useState('');
  const [formServiceSkills, setFormServiceSkills] = useState('');
  const [serviceEvidenceOptions, setServiceEvidenceOptions] = useState<Awaited<ReturnType<typeof studentServicesService.evidenceOptions>>>([]);
  const [selectedServiceEvidence, setSelectedServiceEvidence] = useState<string[]>([]);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [formRole, setFormRole] = useState('');
  const [formSkills, setFormSkills] = useState('');
  const [formOpenings, setFormOpenings] = useState('1');
  const [formTeamId, setFormTeamId] = useState('');
  const [ownedTeams, setOwnedTeams] = useState<Awaited<ReturnType<typeof v2TeamOpeningRepository.ownedTeams>>>([]);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [formVisibility, setFormVisibility] = useState<ContentVisibility | 'institution'>('public');
  const [createError, setCreateError] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const serviceSubmitPromise = React.useRef<Promise<void> | null>(null);

  const loadDiscoveryRecords = React.useCallback(async () => {
    setServiceState('loading'); setServiceError('');
    const [servicesResult, pendingRequestsResult] = await Promise.allSettled([
      studentServicesService.listDiscoverable(),
      studentServicesService.pendingInterestServiceIds(),
    ]);
    if (servicesResult.status === 'fulfilled') { setServiceRows(servicesResult.value); setServiceState('ready'); }
    else { setServiceError(serviceFailureMessage(servicesResult.reason)); setServiceRows([]); setServiceState('error'); }
    if (pendingRequestsResult.status === 'fulfilled') setRequested(pendingRequestsResult.value.map((id) => `service:${id}`));
    else {
      if (__DEV__) console.warn('[Services discovery] Pending service requests could not be checked', pendingRequestsResult.reason);
      setServiceState('error');
      setServiceError('Pending requests could not be checked. Retry before sending a new service request.');
    }
  }, []);
  useFocusEffect(React.useCallback(() => { void loadDiscoveryRecords(); }, [loadDiscoveryRecords]));
  React.useEffect(() => {
    let active = true;
    const unsubscribe = subscribeSavedContentChanges(({ kind, id, saved }) => {
      if (kind !== 'service') return;
      setSavedServiceIds((current) => { const next = new Set(current); if (saved) next.add(id); else next.delete(id); return next; });
    });
    void studentServicesService.savedRows().then((rows) => { if (active) setSavedServiceIds(new Set(rows.map((row) => row.service_id))); }).catch((cause) => { if (__DEV__) console.warn('[Service bookmarks] Could not load saved state.', cause); });
    return () => { active = false; unsubscribe(); };
  }, [user.id]);

  const contactTarget = (item: DiscoveryItem): { id?: string; serviceId?: string; demo: boolean } => {
    if (item.kind === 'person') return { id: item.person.identity?.type === 'real' ? item.person.identity.id : undefined, demo: item.person.identity?.type !== 'real' };
    const identity = item.post.author.identity;
    if (item.post.type === 'service') return { id: identity?.type === 'real' ? identity.id : undefined, serviceId: item.post.id.replace(/^service:/, ''), demo: identity?.type !== 'real' };
    return { id: identity?.type === 'real' ? identity.id : undefined, demo: identity?.type !== 'real' };
  };
  const beginRequest = (item: DiscoveryItem) => {
    if (item.kind === 'post' && item.post.id.startsWith('opening:') && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.post.id.replace(/^opening:(?:v2:)?/, ''))) {
      router.push({ pathname: '/v2-content/[id]', params: { id: item.post.id.replace(/^opening:(?:v2:)?/, '') } } as never);
      return;
    }
    if (section === 'services' && item.kind === 'post' && item.post.type === 'service') {
      const serviceId = item.post.id.replace(/^service:/, '');
      const listing = serviceRows.find((service) => service.id === serviceId);
      if (!listing || listing.provider.id === user.id) return;
      setRequestUnavailable('');
      setMessage("I'm interested in your service. Can we discuss the details?");
      setRequestItem(item);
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
      if (section === 'services' && requestItem.kind === 'post' && requestItem.post.type === 'service') {
        const serviceId = requestItem.post.id.replace(/^service:/, '');
        await studentServicesService.createInterestRequest(serviceId, message);
      } else if (section === 'teammates' && requestItem.kind === 'post') throw new Error('Team opening applications are not connected to an authorized backend workflow.');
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
      Alert.alert('Request sent', section === 'services' ? 'Your interest request is pending. The provider must accept it before any conversation can begin.' : 'Your request is pending. This does not confirm acceptance, membership, purchase, or payment.');
    } catch (cause) {
      Alert.alert('Request not sent', cause instanceof Error ? cause.message : 'Please try again.');
    } finally { setBusy(false); }
  };
  const toggleServiceSave = async (item: DiscoveryItem) => {
    if (item.kind !== 'post' || item.post.type !== 'service') return;
    const id = item.post.id.replace(/^service:/, ''); const wasSaved = savedServiceIds.has(id);
    setSavedServiceIds((currentIds) => { const next = new Set(currentIds); if (wasSaved) next.delete(id); else next.add(id); return next; });
    try { const next = await studentServicesService.toggleSaved(id, item.post.metadata?.v2Service === true ? 'v2' : 'legacy'); setSavedServiceIds((currentIds) => { const updated = new Set(currentIds); if (next) updated.add(id); else updated.delete(id); return updated; }); }
    catch (cause) { setSavedServiceIds((currentIds) => { const updated = new Set(currentIds); if (wasSaved) updated.add(id); else updated.delete(id); return updated; }); Alert.alert('Could not save service', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const retryCurrent = () => { void loadDiscoveryRecords(); };
  const onRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await loadDiscoveryRecords(); }
    finally { setRefreshing(false); }
  };
  const openCreate = (_kind: 'service' | 'opening') => {
    setEditingServiceId(null); setCreateKind('service'); setCreateError(''); setFormTitle(''); setFormCategory(undefined); setFormDescription(''); setFormPrice(''); setFormRole(''); setFormSkills(''); setFormOpenings('1'); setFormVisibility('public'); setFormTeamId('');
    setFormPricingType('fixed'); setFormDeliveryMode('online'); setFormCurrency('INR'); setFormAvailable(true);
    setFormDeliveryMin(''); setFormDeliveryMax(''); setFormRevisions(''); setFormDeliverables(''); setFormExclusions(''); setFormServiceSkills(''); setSelectedServiceEvidence([]);
    if (_kind === 'service') {
      setEvidenceLoading(true);
      void studentServicesService.evidenceOptions().then(setServiceEvidenceOptions)
        .catch((cause) => setCreateError(cause instanceof Error ? cause.message : 'Your published work could not be loaded.'))
        .finally(() => setEvidenceLoading(false));
    }
  };
  const submitServiceContribution = async () => {
    if (createBusy) return;
    setCreateBusy(true); setCreateError('');
    const wasEditing = Boolean(editingServiceId);
    try {
      if (!formCategory) throw new Error('Choose a service category.');
      const priceFrom = formPrice.trim() ? parseServicePrice(formPrice) : null;
      const input = {
        title: formTitle, description: formDescription, categoryId: formCategory, priceFrom, visibility: formVisibility,
        pricingType: formPricingType, currency: formCurrency, deliveryMode: formDeliveryMode, isAvailable: formAvailable,
        deliveryDaysMin: formDeliveryMin ? Number(formDeliveryMin) : null, deliveryDaysMax: formDeliveryMax ? Number(formDeliveryMax) : null, revisionsIncluded: formRevisions ? Number(formRevisions) : null,
        deliverables: formDeliverables, exclusions: formExclusions,
        skills: formServiceSkills.split(',').map((skill) => skill.trim()).filter(Boolean), evidenceIds: selectedServiceEvidence,
      } as const;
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
      if (__DEV__) console.error('[Service publishing] Supabase operation failed', servicePublishingDiagnostic(cause));
      setCreateError(servicePublishingErrorMessage(cause));
    } finally {
      setCreateBusy(false);
    }
  };
  const submitContribution = async () => runSingleFlight(serviceSubmitPromise, submitServiceContribution);
  const editService = (service: StudentService) => {
    if (service.source !== 'v2') { Alert.alert('Editing unavailable', 'Historical services remain readable, but editing them in V2 is not supported.'); return; }
    setEditingServiceId(service.id.replace(/^service:/, ''));
    setFormTitle(service.title); setFormCategory(service.categoryId); setFormDescription(service.description); setFormPrice(service.startingPrice == null ? '' : String(service.startingPrice));
    setFormPricingType((service.pricingType as 'free' | 'fixed' | 'hourly' | 'negotiable') || 'negotiable'); setFormCurrency(service.currency || 'INR'); setFormDeliveryMode((service.deliveryMode as 'online' | 'offline' | 'hybrid') || 'online'); setFormAvailable(service.isActive !== false);
    setFormDeliveryMin(service.deliveryDaysMin == null ? '' : String(service.deliveryDaysMin)); setFormDeliveryMax(service.deliveryDaysMax == null ? '' : String(service.deliveryDaysMax)); setFormRevisions(service.revisionsIncluded == null ? '' : String(service.revisionsIncluded));
    setFormDeliverables(service.deliverables || ''); setFormExclusions(service.exclusions || ''); setFormServiceSkills(service.skills.join(', ')); setSelectedServiceEvidence((service.portfolioEvidence || []).map((item) => item.id));
    setEvidenceLoading(true); void studentServicesService.evidenceOptions().then(setServiceEvidenceOptions).catch((cause) => setCreateError(cause instanceof Error ? cause.message : 'Your published work could not be loaded.')).finally(() => setEvidenceLoading(false));
    setFormVisibility(service.visibility === 'private' ? 'private' : service.visibility === 'institution' ? 'institution' : 'public'); setCreateError(''); setCreateKind('service');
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
  const toggleServiceAvailability = async (service: StudentService) => {
    if (service.source !== 'v2' || !service.categoryId) { Alert.alert('Availability unavailable', 'This listing has no editable V2 service identity.'); return; }
    try {
      const available = service.isActive === false;
      const updated = await studentServicesService.update(service.id, {
        title: service.title, description: service.description, categoryId: service.categoryId,
        priceFrom: service.startingPrice ?? null,
        pricingType: (service.pricingType as 'free' | 'fixed' | 'hourly' | 'negotiable') || 'negotiable',
        visibility: service.visibility || 'public', deliveryMode: service.deliveryMode || 'online',
        currency: service.currency || 'INR', isAvailable: available,
        deliveryDaysMin: service.deliveryDaysMin, deliveryDaysMax: service.deliveryDaysMax,
        revisionsIncluded: service.revisionsIncluded, deliverables: service.deliverables, exclusions: service.exclusions,
        skills: service.skills, evidenceIds: (service.portfolioEvidence || []).map((work) => work.id), isActive: available,
      }, 'v2');
      setServiceRows((current) => current.map((row) => row.id === updated.id ? updated : row));
      Alert.alert('Availability updated', updated.isActive ? 'Your service is available.' : 'Your service is paused.');
    } catch (cause) { Alert.alert('Could not update availability', cause instanceof Error ? cause.message : 'Please retry.'); }
  };
  const displayName = (item: DiscoveryItem) => item.kind === 'person' ? item.person.author.name : item.post.type === 'service' ? item.post.title : item.post.eventName || item.post.title;
  const discoveryScreen = <SafeAreaView style={styles.safe} edges={['top']}>
    <Header hideGreeting showSearch={false} />
    <View testID="connect-active-content" style={styles.content}>
    <ServiceMarketplace
      initialCategory={initialCategory}
      initialSearch={typeof routeParams.search === 'string' ? routeParams.search : ''}
      requestedIds={requested}
      requestPending={Boolean(requestItem) || busy}
      services={serviceRows}
      savedIds={savedServiceIds}
      onAdd={() => openCreate('service')}
      onEdit={editService}
      onDelete={deleteService}
      onToggleAvailability={toggleServiceAvailability}
      onToggleSave={(service) => { const post = postFromService(service); void toggleServiceSave({ kind: 'post', id: post.id, post }); }}
      onInterest={(service) => { const post = postFromService(service); beginRequest({ kind: 'post', id: post.id, post }); }}
      onRefresh={onRefresh}
      loading={serviceState === 'loading'}
      error={serviceState === 'error' ? serviceError : ''}
      onRetry={retryCurrent}
    />

    </View>
    <Modal visible={Boolean(requestItem)} transparent animationType="slide" onRequestClose={() => { setRequestItem(null); setRequestUnavailable(''); }}><View style={styles.scrim}><View style={styles.sheet}><View style={styles.sheetHandle}/><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{section === 'services' ? 'Interested in this service?' : section === 'teammates' && requestItem?.kind === 'post' ? 'Request to join' : 'Send a connect request'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { setRequestItem(null); setRequestUnavailable(''); }}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View>{requestItem ? <><Text style={styles.sheetSub}>{displayName(requestItem)}</Text>{requestItem.kind === 'post' && requestItem.post.servicePricing ? <Text style={styles.sheetMuted}>{requestItem.post.servicePricing} Â· No purchase or payment is created by this request.</Text> : null}{requestItem.kind === 'person' && requestItem.person.identity?.type === 'demo' ? <Text style={styles.sheetMuted}>This demo profile cannot receive a request through STUDOS.</Text> : null}{requestUnavailable ? <Text style={styles.unavailableNotice}>{requestUnavailable}</Text> : null}<Text style={styles.inputLabel}>{section === 'teammates' && requestItem.kind === 'post' ? 'Introduce your relevant skills' : 'Message'}</Text><TextInput value={message} onChangeText={setMessage} placeholder={section === 'services' ? 'Describe what you need, timeline, and detailsâ€¦' : 'Share a short introductionâ€¦'} placeholderTextColor={Colors.textMuted} multiline maxLength={2000} style={styles.messageInput}/><Text style={styles.sheetMuted}>A request stays pending until the recipient responds. It does not create membership or a purchase.</Text><Pressable accessibilityRole="button" onPress={() => void submitRequest()} disabled={(section === 'teammates' && requestItem.kind === 'post') || busy || !message.trim() || (requestItem.kind === 'person' && requestItem.person.identity?.type !== 'real')} style={[styles.submit, ((section === 'teammates' && requestItem.kind === 'post') || busy || !message.trim() || (requestItem.kind === 'person' && requestItem.person.identity?.type !== 'real')) && styles.disabled]}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.submitText}>Send Request</Text>}</Pressable></> : null}</View></View></Modal>
    <Modal visible={Boolean(createKind)} transparent animationType="slide" onRequestClose={() => { if (!createBusy) setCreateKind(''); }}><View style={styles.scrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheet}><View style={styles.sheetHandle}/><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{createKind === 'opening' ? 'Add teammate role' : editingServiceId ? 'Edit service' : 'Add service'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close form" disabled={createBusy} onPress={() => setCreateKind('')}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" style={styles.createFields}>
      {createKind === 'opening' ? <><Text style={styles.inputLabel}>Your team</Text>{teamsLoading ? <ActivityIndicator color={Colors.primary}/> : ownedTeams.length ? <View style={styles.teamChoices}>{ownedTeams.map((team) => <Pressable key={team.id} accessibilityRole="radio" accessibilityState={{ checked: formTeamId === team.id }} onPress={() => setFormTeamId(team.id)} style={[styles.teamChoice, formTeamId === team.id && styles.teamChoiceSelected]}><Text style={styles.teamChoiceText}>{team.title}</Text></Pressable>)}</View> : <><Text style={styles.sheetMuted}>Create a V2 open role directly from Teammates → Open Roles.</Text><Pressable accessibilityRole="button" onPress={() => { setCreateKind(''); setSection('teammates'); }} style={styles.teamChoice}><Text style={styles.teamChoiceText}>Open V2 Teammates</Text></Pressable></>}</> : null}
      <Text style={styles.inputLabel}>{createKind === 'opening' ? 'Project or team name' : 'Service title'}</Text><TextInput value={formTitle} onChangeText={setFormTitle} maxLength={120} placeholder={createKind === 'opening' ? 'e.g. Campus navigation app' : 'e.g. Web development'} placeholderTextColor={Colors.textMuted} style={styles.formInput}/>
      {createKind === 'service' ? <><Text style={styles.inputLabel}>Category</Text><ServiceCategoryPicker value={formCategory} preserveExistingId={editingServiceId ? formCategory : undefined} onChange={setFormCategory}/></> : <><Text style={styles.inputLabel}>Role required</Text><TextInput value={formRole} onChangeText={setFormRole} maxLength={120} placeholder="e.g. UI designer" placeholderTextColor={Colors.textMuted} style={styles.formInput}/></>}
      <Text style={styles.inputLabel}>Description</Text><TextInput value={formDescription} onChangeText={setFormDescription} maxLength={2000} multiline placeholder="What are you offering or building?" placeholderTextColor={Colors.textMuted} style={[styles.formInput, styles.formTextarea]}/>
      {createKind === 'service' ? <>
        <Text style={styles.inputLabel}>Pricing</Text><View style={styles.formChoiceRow}>{(['fixed','hourly','negotiable','free'] as const).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: formPricingType === value }} onPress={() => { setFormPricingType(value); if (value === 'free') setFormPrice('0'); if (value === 'negotiable') setFormPrice(''); }} style={[styles.formChoice, formPricingType === value && styles.formChoiceSelected]}><Text style={styles.formChoiceText}>{value}</Text></Pressable>)}</View>
        {formPricingType !== 'negotiable' ? <><Text style={styles.inputLabel}>{formPricingType === 'hourly' ? 'Hourly rate' : formPricingType === 'free' ? 'Price' : 'Fixed price'}</Text><TextInput accessibilityLabel="Service price" editable={formPricingType !== 'free'} value={formPrice} onChangeText={setFormPrice} keyboardType="decimal-pad" placeholder={formPricingType === 'free' ? '0' : 'Amount'} placeholderTextColor={Colors.textMuted} style={styles.formInput}/></> : null}
        <Text style={styles.inputLabel}>Currency (3-letter code)</Text><TextInput value={formCurrency} onChangeText={setFormCurrency} autoCapitalize="characters" maxLength={3} placeholder="INR" placeholderTextColor={Colors.textMuted} style={styles.formInput}/>
        <Text style={styles.inputLabel}>Delivery mode</Text><View style={styles.formChoiceRow}>{(['online','offline','hybrid'] as const).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: formDeliveryMode === value }} onPress={() => setFormDeliveryMode(value)} style={[styles.formChoice, formDeliveryMode === value && styles.formChoiceSelected]}><Text style={styles.formChoiceText}>{value}</Text></Pressable>)}</View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: formAvailable }} onPress={() => setFormAvailable((value) => !value)} style={styles.formToggle}><Ionicons name={formAvailable ? 'checkbox' : 'square-outline'} size={20} color={Colors.primary}/><Text style={styles.formChoiceText}>Available for new requests</Text></Pressable>
        <View style={styles.formRow}><View style={styles.formColumn}><Text style={styles.inputLabel}>Delivery days min</Text><TextInput value={formDeliveryMin} onChangeText={setFormDeliveryMin} keyboardType="number-pad" placeholder="Optional" placeholderTextColor={Colors.textMuted} style={styles.formInput}/></View><View style={styles.formColumn}><Text style={styles.inputLabel}>Delivery days max</Text><TextInput value={formDeliveryMax} onChangeText={setFormDeliveryMax} keyboardType="number-pad" placeholder="Optional" placeholderTextColor={Colors.textMuted} style={styles.formInput}/></View></View>
        <Text style={styles.inputLabel}>Revisions included</Text><TextInput value={formRevisions} onChangeText={setFormRevisions} keyboardType="number-pad" placeholder="Optional" placeholderTextColor={Colors.textMuted} style={styles.formInput}/>
        <Text style={styles.inputLabel}>Deliverables</Text><TextInput value={formDeliverables} onChangeText={setFormDeliverables} maxLength={5000} multiline placeholder="What the student will receive" placeholderTextColor={Colors.textMuted} style={[styles.formInput,styles.formTextarea]}/>
        <Text style={styles.inputLabel}>Exclusions</Text><TextInput value={formExclusions} onChangeText={setFormExclusions} maxLength={5000} multiline placeholder="What is not included" placeholderTextColor={Colors.textMuted} style={[styles.formInput,styles.formTextarea]}/>
        <Text style={styles.inputLabel}>Skills (comma separated)</Text><TextInput value={formServiceSkills} onChangeText={setFormServiceSkills} placeholder="React, UI design" placeholderTextColor={Colors.textMuted} style={styles.formInput}/>
        <Text style={styles.inputLabel}>Link published work (up to 10)</Text>{evidenceLoading ? <ActivityIndicator color={Colors.primary}/> : serviceEvidenceOptions.length ? serviceEvidenceOptions.map((work) => {
          const selectedIndex = selectedServiceEvidence.indexOf(work.id);
          return <View key={work.id} style={styles.evidenceChoice}><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selectedIndex >= 0 }} onPress={() => setSelectedServiceEvidence((current) => selectedIndex >= 0 ? current.filter((id) => id !== work.id) : current.length < 10 ? [...current, work.id] : current)} style={styles.evidenceSelect}><Ionicons name={selectedIndex >= 0 ? 'checkbox' : 'square-outline'} size={20} color={Colors.primary}/><Text style={styles.formChoiceText} numberOfLines={2}>{work.title} · {work.contentType}</Text></Pressable>{selectedIndex >= 0 ? <View style={styles.evidenceOrder}><Pressable accessibilityLabel="Move work earlier" disabled={selectedIndex === 0} onPress={() => setSelectedServiceEvidence((current) => { const next=[...current]; [next[selectedIndex-1],next[selectedIndex]]=[next[selectedIndex],next[selectedIndex-1]]; return next; })}><Ionicons name="chevron-up" size={18} color={Colors.textSecondary}/></Pressable><Pressable accessibilityLabel="Move work later" disabled={selectedIndex === selectedServiceEvidence.length-1} onPress={() => setSelectedServiceEvidence((current) => { const next=[...current]; [next[selectedIndex+1],next[selectedIndex]]=[next[selectedIndex],next[selectedIndex+1]]; return next; })}><Ionicons name="chevron-down" size={18} color={Colors.textSecondary}/></Pressable></View> : null}</View>;
        }) : <Text style={styles.sheetMuted}>No published public projects or achievements are available to link.</Text>}
      </> : <><Text style={styles.inputLabel}>Skills needed (comma separated)</Text><TextInput value={formSkills} onChangeText={setFormSkills} placeholder="React, UI design" placeholderTextColor={Colors.textMuted} style={styles.formInput}/><Text style={styles.inputLabel}>Number of openings</Text><TextInput value={formOpenings} onChangeText={setFormOpenings} keyboardType="number-pad" placeholder="1" placeholderTextColor={Colors.textMuted} style={styles.formInput}/></>}
      {formVisibility === 'institution' && editingServiceId ? <Text style={styles.sheetMuted}>Institution-only visibility is preserved for this service.</Text> : <VisibilitySelector compactSegmented value={formVisibility === 'institution' ? 'public' : formVisibility} onChange={setFormVisibility} />}
      {createError ? <Text accessibilityRole="alert" style={styles.formError}>{createError}</Text> : null}
      <Pressable accessibilityRole="button" disabled={createBusy} onPress={() => void submitContribution()} style={[styles.submit, createBusy && styles.disabled]}>{createBusy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.submitText}>{editingServiceId ? 'Save changes' : createKind === 'opening' ? 'Publish role' : 'Publish service'}</Text>}</Pressable>
    </ScrollView></KeyboardAvoidingView></View></Modal>
  </SafeAreaView>;
  return discoveryScreen;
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
  serviceEvidenceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 5 },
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
  formChoiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 8 },
  formChoice: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  formChoiceSelected: { borderColor: Colors.primaryBorder, backgroundColor: Colors.primarySubtle },
  formChoiceText: { color: Colors.textSecondary, fontSize: 12 },
  formToggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9 },
  formRow: { flexDirection: 'row', gap: 8 },
  formColumn: { flex: 1, minWidth: 0 },
  evidenceChoice: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  evidenceSelect: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  evidenceOrder: { flexDirection: 'row', gap: 9, paddingHorizontal: 6 },
  requestManager: { alignSelf: 'center', width: '100%', maxWidth: 620, maxHeight: '88%', padding: 20, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated },
  requestTabs: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  requestTab: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: Colors.border },
  requestTabActive: { borderColor: Colors.primaryBorder, backgroundColor: Colors.primarySubtle },
  requestTabText: { color: Colors.textSecondary, fontSize: 12 },
  requestList: { gap: 10, paddingBottom: 12 },
  requestCard: { gap: 7, padding: 13, borderWidth: 1, borderColor: Colors.border, borderRadius: 13, backgroundColor: Colors.surface },
  requestPerson: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  requestPersonName: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  requestStatus: { color: Colors.primary, textTransform: 'capitalize', fontSize: 11 },
  requestActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  requestSecondary: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 10 },
  requestPrimary: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15, backgroundColor: Colors.primary, borderRadius: 10 },
  formTextarea: { minHeight: 90, textAlignVertical: 'top', paddingTop: 11 },
  formError: { color: Colors.error, fontSize: 12, lineHeight: 18, marginTop: 10 },
});
