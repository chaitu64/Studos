import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeBack } from '@/navigation/safeBack';
import { Avatar } from '@/components/ui/Avatar';
import { DetailPageSkeleton } from '@/components/ui/Skeleton';
import type { StudentService } from '@/services/homeDiscoveryData';
import { studentServicesService } from '@/services/studentServicesService';
import { subscribeSavedContentChanges } from '@/services/shared/events/savedContentEvents';
import { requireSupabase } from '@/services/shared/supabase';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { DetailColors } from '@/constants/detailTheme';
import { formatInstitutionName } from '@/utils/institutionDisplay';
import { formatDegree, formatBranch } from '@/utils/academicDisplay';
import { appAlert } from '@/utils/appAlert';
import { TrustScore } from '@/features/profile/components/TrustScore';

type ServiceDetailsLoadState = {
  key: string;
  item: StudentService | null;
  owner: boolean;
  error: string | null;
};

export default function StudentServiceDetailsScreen() {
  const { id: routeId, source: routeSource } = useLocalSearchParams<{ id: string | string[]; source?: string | string[] }>();
  const id = Array.isArray(routeId) ? routeId[0] : routeId;
  const source = (Array.isArray(routeSource) ? routeSource[0] : routeSource) === 'v2' ? 'v2' : 'legacy';
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const isNarrow = width < 360;
  const reduceMotion = useReducedMotion();
  const [loadState, setLoadState] = useState<ServiceDetailsLoadState | null>(null);
  const [saved, setSaved] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'contact' | null>(null);
  const [hoveredControl, setHoveredControl] = useState<'save' | 'contact' | null>(null);
  const [focusedControl, setFocusedControl] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestMessage, setRequestMessage] = useState("I'm interested in your service. Can we discuss the details?");
  const [requestBusy, setRequestBusy] = useState(false);
  const [detailTab, setDetailTab] = useState<'work' | 'details' | 'trust'>('work');
  const [bookmarkScale] = useState(() => new Animated.Value(1));
  const requestKey = `${id || ''}:${retryKey}`;
  const requestState = loadState?.key === requestKey ? loadState : null;
  const item = requestState?.item ?? null;
  const owner = requestState?.owner ?? false;
  const loading = Boolean(id) && requestState === null;
  const loadError = !id ? 'This service link is missing an ID.' : requestState?.error ?? null;

  useEffect(() => {
    if (!id) return;
    let active = true;

    Promise.all([
      studentServicesService.getById(id, source),
      studentServicesService.savedState(id, source),
      requireSupabase().auth.getUser(),
    ]).then(([service, isSaved, auth]) => {
      if (!active) return;
      setSaved(isSaved);
      setLoadState({
        key: requestKey,
        item: service,
        owner: Boolean(auth.data.user && service?.provider.id === auth.data.user.id),
        error: null,
      });
    }).catch((cause) => {
      if (active) setLoadState({
        key: requestKey,
        item: null,
        owner: false,
        error: cause instanceof Error ? cause.message : 'Please try again.',
      });
    });

    return () => { active = false; };
  }, [id, requestKey, source]);

  useEffect(() => subscribeSavedContentChanges((change) => {
    if (change.kind === 'service' && change.id === id) setSaved(change.saved);
  }), [id]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const toggleSave = async () => {
    if (!item || busyAction) return;
    setBusyAction('save');
    try {
      const nextSaved = await studentServicesService.toggleSaved(item.id, item.source || source);
      setSaved(nextSaved);
      setToastMessage(nextSaved ? 'Service saved' : 'Removed from saved services');
      if (!reduceMotion) {
        const useNativeDriver = Platform.OS !== 'web';
        Animated.sequence([
          Animated.timing(bookmarkScale, { toValue: 1.16, duration: 100, useNativeDriver }),
          Animated.timing(bookmarkScale, { toValue: 1, duration: 130, useNativeDriver }),
        ]).start();
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Please try again.';
      appAlert('Could not save service', message);
    } finally {
      setBusyAction(null);
    }
  };

  const contact = async () => {
    if (!item || busyAction || owner) return;
    setBusyAction('contact');
    try {
      const { data: { user }, error } = await requireSupabase().auth.getUser();
      if (error) throw error;
      if (!user) throw new Error('Sign in to contact this provider.');
      if (user.id === item.provider.id) throw new Error('You cannot message yourself.');
      if (item.source !== 'v2') throw new Error('Interest requests are available for V2 services only.');
      setRequestOpen(true);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Please try again.';
      appAlert('Could not contact provider', message);
    } finally {
      setBusyAction(null);
    }
  };
  const sendInterestRequest = async () => {
    if (!item || requestBusy || !requestMessage.trim()) return;
    setRequestBusy(true);
    try {
      await studentServicesService.createInterestRequest(item.id, requestMessage);
      setRequestOpen(false);
      setToastMessage('Interest request sent · pending provider response');
    } catch (cause) {
      appAlert('Request not sent', cause instanceof Error ? cause.message : 'Please try again.');
    } finally { setRequestBusy(false); }
  };

  const edit = () => {
    if (item?.source !== 'v2') { appAlert('Editing unavailable', 'Historical services remain readable, but V2 edits require a canonical V2 service ID.'); return; }
    router.push({ pathname: '/(tabs)/swipe', params: { section: 'services', editServiceId: item.id } } as never);
  };
  const remove = () => {
    appAlert('Delete service?', 'This removes your service from Connect.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await studentServicesService.remove(String(id), item?.source || source); safeBack(); }
        catch (cause) { appAlert('Could not delete service', cause instanceof Error ? cause.message : 'Please try again.'); }
      } },
    ]);
  };
  const manage = () => {
    appAlert('Manage service', undefined, [
      { text: 'Edit service', onPress: edit },
      { text: 'Delete service', style: 'destructive', onPress: remove },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const college = formatInstitutionName(item?.provider.college || '');
  const degree = formatDegree(item?.provider.degree);
  const department = formatBranch(item?.provider.branch);
  const academicYear = item?.provider.studyYear ? `Year ${item.provider.studyYear}` : '';
  const serviceSkills = item?.skills.filter((skill) => skill.trim()) || [];
  const availability = item?.availability.trim() || '';
  const price = item?.startingPrice != null ? `₹${item.startingPrice.toLocaleString('en-IN')}` : null;

  const providerContent = item ? (
    <View style={styles.providerSection}>
      <Text style={styles.sectionEyebrow}>SERVICE PROVIDER</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${item.provider.name}'s profile`}
        onPress={() => router.push(`/student/real/${item.provider.id}` as never)}
        onFocus={() => setFocusedControl('profile')}
        onBlur={() => setFocusedControl(null)}
        style={({ pressed }) => [styles.providerButton, focusedControl === 'profile' && styles.focusedControl, pressed && styles.pressed]}
      >
        <Avatar uri={item.provider.avatar} name={item.provider.name} size={42} />
        <View style={styles.providerIdentity}>
          <Text style={styles.providerName}>{item.provider.name}</Text>
          <Text style={styles.providerLink}>View student profile</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={DetailColors.textMuted} />
      </Pressable>
      <TrustScore profileAuthUserId={item.provider.id} variant="compact" showPeerRating/>
      {(college || degree || department || academicYear) ? (
        <View style={[styles.providerFacts, isNarrow && styles.providerFactsNarrow]}>
          {college ? <View style={[styles.providerFactGroup, isNarrow && styles.providerFactGroupNarrow]}><Text style={styles.providerFactLabel}>COLLEGE</Text><Text style={styles.providerFact}>{college}</Text></View> : null}
          {degree ? <View style={[styles.providerFactGroup, isNarrow && styles.providerFactGroupNarrow]}><Text style={styles.providerFactLabel}>DEGREE</Text><Text style={styles.providerFact}>{degree}</Text></View> : null}
          {department ? <View style={[styles.providerFactGroup, isNarrow && styles.providerFactGroupNarrow]}><Text style={styles.providerFactLabel}>DEPARTMENT</Text><Text style={styles.providerFact}>{department}</Text></View> : null}
          {academicYear ? <View style={[styles.providerFactGroup, isNarrow && styles.providerFactGroupNarrow]}><Text style={styles.providerFactLabel}>ACADEMIC YEAR</Text><Text style={styles.providerFact}>{academicYear}</Text></View> : null}
        </View>
      ) : null}
    </View>
  ) : null;

  const saveButton = item ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? 'Remove saved service' : 'Save service'}
      accessibilityState={{ selected: saved, disabled: busyAction !== null }}
      disabled={busyAction !== null}
      onPress={() => void toggleSave()}
      onHoverIn={() => setHoveredControl('save')}
      onHoverOut={() => setHoveredControl((current) => current === 'save' ? null : current)}
      onFocus={() => setFocusedControl('save')}
      onBlur={() => setFocusedControl(null)}
      style={({ pressed }) => [
        styles.saveButton,
        saved && styles.savedButton,
        hoveredControl === 'save' && styles.secondaryHovered,
        focusedControl === 'save' && styles.focusedControl,
        pressed && styles.pressed,
        busyAction !== null && styles.disabledButton,
      ]}
    >
      <Animated.View style={[styles.bookmarkIcon, { transform: [{ scale: bookmarkScale }] }]}>
        {busyAction === 'save'
          ? <ActivityIndicator size="small" color={DetailColors.accent} />
          : <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={saved ? DetailColors.accent : DetailColors.textPrimary} />}
      </Animated.View>
      <Text style={styles.saveText}>{saved ? 'Saved' : 'Save'}</Text>
    </Pressable>
  ) : null;

  const primaryButton = item ? (
    owner ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Edit service"
        accessibilityState={{ disabled: busyAction !== null }}
        disabled={busyAction !== null}
        onPress={edit}
        onFocus={() => setFocusedControl('primary')}
        onBlur={() => setFocusedControl(null)}
        style={({ pressed }) => [styles.primaryButton, isWide && styles.desktopPrimaryButton, focusedControl === 'primary' && styles.focusedControl, pressed && styles.pressed]}
      >
        <Ionicons name="create-outline" size={18} color={DetailColors.textPrimary} />
        <Text style={styles.primaryButtonText}>Edit Service</Text>
      </Pressable>
    ) : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Contact ${item.provider.name} about ${item.title}`}
        accessibilityState={{ disabled: busyAction !== null }}
        disabled={busyAction !== null}
        onPress={() => void contact()}
        onHoverIn={() => setHoveredControl('contact')}
        onHoverOut={() => setHoveredControl((current) => current === 'contact' ? null : current)}
        onFocus={() => setFocusedControl('contact')}
        onBlur={() => setFocusedControl(null)}
        style={({ pressed }) => [
          styles.primaryButton,
          isWide && styles.desktopPrimaryButton,
          hoveredControl === 'contact' && styles.primaryHovered,
          focusedControl === 'contact' && styles.focusedControl,
          pressed && styles.pressed,
          busyAction !== null && styles.disabledButton,
        ]}
      >
        {busyAction === 'contact'
          ? <ActivityIndicator size="small" color={DetailColors.textPrimary} />
          : <Ionicons name="chatbubble-outline" size={18} color={DetailColors.textPrimary} />}
        <Text style={styles.primaryButtonText}>{busyAction === 'contact' ? 'Opening request…' : 'Interested'}</Text>
      </Pressable>
    )
  ) : null;

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen options={{ headerShown: false, title: 'Service Details' }} />
      <View style={styles.headerShell}>
        <View style={[styles.header, isWide && styles.headerWide]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => safeBack()}
            onFocus={() => setFocusedControl('back')}
            onBlur={() => setFocusedControl(null)}
            style={({ pressed }) => [styles.headerButton, focusedControl === 'back' && styles.focusedControl, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={20} color={DetailColors.textPrimary} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.headerTitle}>Service Details</Text>
          {owner ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Manage service"
              onPress={manage}
              onFocus={() => setFocusedControl('menu')}
              onBlur={() => setFocusedControl(null)}
              style={({ pressed }) => [styles.headerButton, focusedControl === 'menu' && styles.focusedControl, pressed && styles.pressed]}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color={DetailColors.textSecondary} />
            </Pressable>
          ) : <View style={styles.headerButtonPlaceholder} />}
        </View>
      </View>

      {loading ? (
        <DetailPageSkeleton showHeader={false} />
      ) : loadError ? (
        <View style={styles.statePanel}>
          <Ionicons name="cloud-offline-outline" size={24} color={DetailColors.textMuted} />
          <Text accessibilityRole="alert" style={styles.stateTitle}>Could not load this service</Text>
          <Text style={styles.stateText}>{loadError}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRetryKey((current) => current + 1)}
            onFocus={() => setFocusedControl('retry')}
            onBlur={() => setFocusedControl(null)}
            style={({ pressed }) => [styles.retryButton, focusedControl === 'retry' && styles.focusedControl, pressed && styles.pressed]}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : !item ? (
        <View style={styles.statePanel}>
          <Ionicons name="search-outline" size={24} color={DetailColors.textMuted} />
          <Text style={styles.stateTitle}>Service unavailable</Text>
          <Text style={styles.stateText}>This service may have been removed or is no longer available.</Text>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.content, isWide && styles.contentWide]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.pageLayout}>
              <View style={styles.mainColumn}>
                <View style={styles.serviceOverview}>
                  {item.category ? <Text style={styles.categoryText}>{item.category}</Text> : null}
                  <Text accessibilityRole="header" style={[styles.serviceTitle, isWide && styles.serviceTitleWide]}>{item.title}</Text>
                  {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
                  {(serviceSkills.length > 0 || availability) ? (
                    <View style={[styles.serviceDetails, isNarrow && styles.serviceDetailsNarrow]}>
                      {serviceSkills.length > 0 ? (
                        <View style={[styles.detailGroup, isNarrow && styles.detailGroupNarrow]}>
                          <Text style={styles.detailLabel}>Skills</Text>
                          <Text style={styles.detailValue}>{serviceSkills.join(' · ')}</Text>
                        </View>
                      ) : null}
                      {availability ? (
                        <View style={[styles.detailGroup, isNarrow && styles.detailGroupNarrow]}>
                          <Text style={styles.detailLabel}>Availability</Text>
                          <Text style={styles.detailValue}>{availability}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                  {price ? (
                    <View style={styles.priceRow}>
                      <Text style={styles.priceAmount}>{price}</Text>
                      <Text style={styles.priceContext}>Starting price</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.detailTabs}>{(['work', 'details', 'trust'] as const).map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: detailTab === tab }} onPress={() => setDetailTab(tab)} style={[styles.detailTab, detailTab === tab && styles.detailTabActive]}><Text style={[styles.detailTabText, detailTab === tab && styles.detailTabTextActive]}>{tab === 'work' ? 'Work' : tab === 'details' ? 'Details' : 'Trust'}</Text></Pressable>)}</View>
                {detailTab === 'trust' ? providerContent : null}
                {detailTab === 'work' ? <View style={styles.workEvidence}>
                  {item.portfolioEvidence?.length ? item.portfolioEvidence.map((work) => <View key={work.id} style={styles.evidenceCard}><Ionicons name={work.contentType === 'achievement' ? 'trophy-outline' : 'briefcase-outline'} size={18} color={DetailColors.accent}/><View style={styles.evidenceCopy}><Text style={styles.evidenceTitle}>{work.title}</Text>{work.description ? <Text style={styles.detailValue}>{work.description}</Text> : null}{work.links.filter((url) => /^https?:\/\//i.test(url)).map((url) => <Pressable key={url} accessibilityRole="link" onPress={() => void Linking.openURL(url)}><Text style={styles.providerLink}>{url}</Text></Pressable>)}</View></View>) : <Text style={styles.detailValue}>No linked project or achievement evidence is available yet.</Text>}
                </View> : null}
                {detailTab === 'details' ? <View style={styles.detailSections}>
                  <Text style={styles.detailValue}>Pricing: {item.pricingType || 'Not specified'}{price ? ` · ${item.currency || 'INR'} ${price}` : ''}</Text>
                  <Text style={styles.detailValue}>Delivery: {item.deliveryMode || 'Not specified'}{item.deliveryDaysMin != null || item.deliveryDaysMax != null ? ` · ${item.deliveryDaysMin ?? item.deliveryDaysMax}–${item.deliveryDaysMax ?? item.deliveryDaysMin} days` : ''}</Text>
                  {item.revisionsIncluded != null ? <Text style={styles.detailValue}>Revisions included: {item.revisionsIncluded}</Text> : null}
                  {item.deliverables ? <Text style={styles.detailValue}>Deliverables: {item.deliverables}</Text> : null}
                  {item.exclusions ? <Text style={styles.detailValue}>Exclusions: {item.exclusions}</Text> : null}
                  {serviceSkills.length ? <Text style={styles.detailValue}>Skills: {serviceSkills.join(' · ')}</Text> : null}
                </View> : null}
                {isWide ? <View style={styles.desktopActions}>{saveButton}{primaryButton}</View> : null}
              </View>
            </View>
          </ScrollView>

          {!isWide ? (
            <View style={styles.bottomBar}>
              <View style={[styles.mobileActions, width >= 720 && styles.mobileActionsTablet]}>
                {saveButton}
                {primaryButton}
              </View>
            </View>
          ) : null}
        </>
      )}
      {toastMessage ? (
        <View pointerEvents="none" style={[styles.toastAnchor, isWide ? styles.toastAnchorWide : styles.toastAnchorMobile]}>
          <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.toast}>
            <Ionicons name="bookmark" size={17} color={DetailColors.accent} />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        </View>
      ) : null}
      <Modal visible={requestOpen} transparent animationType="slide" onRequestClose={() => setRequestOpen(false)}>
        <View style={styles.requestScrim}><View style={styles.requestSheet}><View style={styles.requestHeader}><Text style={styles.providerName}>Send interest request</Text><Pressable accessibilityRole="button" accessibilityLabel="Close request composer" onPress={() => setRequestOpen(false)}><Ionicons name="close" size={22} color={DetailColors.textMuted}/></Pressable></View><Text style={styles.detailValue}>Your request will remain pending until the provider responds. This does not start a conversation.</Text><TextInput accessibilityLabel="Interest request message" value={requestMessage} onChangeText={setRequestMessage} multiline maxLength={2000} placeholder="Write a message" placeholderTextColor={DetailColors.textMuted} style={styles.requestInput}/><Pressable accessibilityRole="button" disabled={requestBusy || !requestMessage.trim()} onPress={() => void sendInterestRequest()} style={[styles.primaryButton, (requestBusy || !requestMessage.trim()) && styles.disabledButton]}>{requestBusy ? <ActivityIndicator color={DetailColors.textPrimary}/> : <Text style={styles.primaryButtonText}>Send request</Text>}</Pressable></View></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DetailColors.background },
  headerShell: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border },
  header: { width: '100%', maxWidth: 850, minHeight: 58, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: Spacing.xxl },
  headerWide: { paddingHorizontal: 36 },
  headerButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'transparent', backgroundColor: DetailColors.surfaceSecondary },
  headerButtonPlaceholder: { width: 42, height: 42 },
  headerTitle: { flex: 1, color: DetailColors.textPrimary, fontSize: Typography.headline, fontWeight: '600' },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center', paddingHorizontal: Spacing.xxl, paddingTop: Spacing.xxl, paddingBottom: Spacing.xxl },
  contentWide: { paddingHorizontal: 36, paddingTop: Spacing.xxxl, paddingBottom: Spacing.huge },
  pageLayout: { width: '100%' },
  mainColumn: { minWidth: 0 },
  serviceOverview: { minWidth: 0 },
  detailTabs: { flexDirection: 'row', gap: 8, marginTop: Spacing.xxl, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border },
  detailTab: { minWidth: 72, minHeight: 42, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  detailTabActive: { borderBottomColor: DetailColors.accent },
  detailTabText: { color: DetailColors.textMuted, fontSize: Typography.subhead },
  detailTabTextActive: { color: DetailColors.textPrimary, fontWeight: '600' },
  workEvidence: { gap: Spacing.md, marginTop: Spacing.xl },
  evidenceCard: { flexDirection: 'row', gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.md, backgroundColor: DetailColors.surfaceSecondary },
  evidenceCopy: { flex: 1, gap: Spacing.xs },
  evidenceTitle: { color: DetailColors.textPrimary, fontSize: Typography.subhead, fontWeight: '600' },
  detailSections: { gap: Spacing.md, marginTop: Spacing.xl },
  requestScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0,0.65)' },
  requestSheet: { gap: Spacing.lg, padding: Spacing.xxl, paddingBottom: Spacing.xxxl, borderTopLeftRadius: BorderRadius.lg, borderTopRightRadius: BorderRadius.lg, backgroundColor: DetailColors.surface },
  requestHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  requestInput: { minHeight: 120, maxHeight: 200, color: DetailColors.textPrimary, textAlignVertical: 'top', padding: Spacing.md, borderWidth: 1, borderColor: DetailColors.border, borderRadius: BorderRadius.md, backgroundColor: DetailColors.background },
  sectionEyebrow: { marginBottom: Spacing.md, color: DetailColors.textMuted, fontSize: Typography.caption, fontWeight: '600', letterSpacing: 0.9 },
  providerSection: { marginTop: Spacing.xxxl },
  providerButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderRadius: BorderRadius.xs },
  providerIdentity: { flex: 1, minWidth: 0, gap: 3 },
  providerName: { color: DetailColors.textPrimary, fontSize: Typography.subhead, fontWeight: '600' },
  providerLink: { color: DetailColors.accent, fontSize: Typography.caption, fontWeight: '500' },
  providerFacts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.xxl, rowGap: Spacing.xl, marginTop: Spacing.xl, paddingTop: Spacing.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: DetailColors.border },
  providerFactsNarrow: { flexDirection: 'column' },
  providerFactGroup: { flexBasis: '45%', minWidth: 0, gap: Spacing.xs },
  providerFactGroupNarrow: { width: '100%', flexBasis: 'auto' },
  providerFactLabel: { color: DetailColors.textMuted, fontSize: Typography.caption, fontWeight: '500', letterSpacing: 0.3 },
  providerFact: { color: DetailColors.textSecondary, fontSize: Typography.subhead, lineHeight: 21, flexShrink: 1 },
  categoryText: { marginBottom: Spacing.sm, color: DetailColors.textMuted, fontSize: Typography.caption, fontWeight: '600', letterSpacing: 0.9, textTransform: 'uppercase' },
  serviceTitle: { color: DetailColors.textPrimary, fontSize: 28, lineHeight: 35, fontWeight: '600', letterSpacing: -0.25 },
  serviceTitleWide: { fontSize: 32, lineHeight: 39, letterSpacing: -0.35 },
  description: { marginTop: Spacing.md, color: DetailColors.textSecondary, fontSize: 16, lineHeight: 26 },
  serviceDetails: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.xxl, rowGap: Spacing.lg, marginTop: Spacing.xl },
  serviceDetailsNarrow: { flexDirection: 'column' },
  detailGroup: { flexBasis: '45%', minWidth: 0, gap: Spacing.xs },
  detailGroupNarrow: { width: '100%', flexBasis: 'auto' },
  detailLabel: { color: DetailColors.textMuted, fontSize: Typography.caption, fontWeight: '600' },
  detailValue: { color: DetailColors.textSecondary, fontSize: Typography.footnote, lineHeight: 20 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm, marginTop: Spacing.xl },
  priceContext: { color: DetailColors.textMuted, fontSize: Typography.subhead },
  priceAmount: { color: DetailColors.textPrimary, fontSize: 26, lineHeight: 33, fontWeight: '600', fontVariant: ['tabular-nums'] },
  desktopActions: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: Spacing.md, marginTop: Spacing.xxxl },
  bottomBar: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: DetailColors.border, backgroundColor: DetailColors.background },
  mobileActions: { width: '100%', maxWidth: 850, minHeight: 68, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.xxl, paddingVertical: Spacing.sm },
  mobileActionsTablet: { paddingHorizontal: 36 },
  saveButton: { minWidth: 92, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.sm, borderWidth: 1, borderColor: DetailColors.border, backgroundColor: DetailColors.surfaceSecondary },
  savedButton: { borderColor: DetailColors.accentSubtle, backgroundColor: DetailColors.accentSubtle },
  bookmarkIcon: { minWidth: 18, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: DetailColors.textPrimary, fontSize: Typography.footnote, fontWeight: '600' },
  primaryButton: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.sm, borderWidth: 1, borderColor: DetailColors.accent, backgroundColor: DetailColors.accent },
  desktopPrimaryButton: { flex: 0, minWidth: 176 },
  secondaryHovered: { backgroundColor: DetailColors.surfaceElevated },
  primaryHovered: { backgroundColor: '#9A1019', borderColor: '#9A1019' },
  focusedControl: { borderColor: DetailColors.accent },
  pressed: { opacity: 0.82 },
  disabledButton: { opacity: 0.65 },
  primaryButtonText: { color: DetailColors.textPrimary, fontSize: Typography.footnote, fontWeight: '600' },
  toastAnchor: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: Spacing.lg, zIndex: 20 },
  toastAnchorWide: { bottom: Spacing.lg },
  toastAnchorMobile: { bottom: 88 },
  toast: { width: '100%', maxWidth: 360, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: DetailColors.border, backgroundColor: DetailColors.surfaceElevated },
  toastText: { color: DetailColors.textPrimary, fontSize: Typography.footnote, fontWeight: '500' },
  statePanel: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, paddingHorizontal: Spacing.xl },
  stateTitle: { color: DetailColors.textPrimary, fontSize: Typography.title3, fontWeight: '600', textAlign: 'center' },
  stateText: { color: DetailColors.textMuted, fontSize: Typography.footnote, lineHeight: 20, textAlign: 'center' },
  retryButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.xs, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: DetailColors.border, backgroundColor: DetailColors.surface },
  retryText: { color: DetailColors.accent, fontSize: Typography.footnote, fontWeight: '600' },
});
