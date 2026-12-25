import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SearchField } from '@/components/ui/SearchField';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { Avatar } from '@/components/ui/Avatar';
import { ListRowSkeleton } from '@/components/ui/Skeleton';
import { ConversationList, ConversationSearch, InlineRetry, MessageEmptyState, MessageFilters, MessageLoadError, MessageSkeleton, MessagingHeader, RequestSubFilters } from '@/features/messaging/components/InboxComponents';
import { useApp } from '@/context/AppContext';
import { chatService, chatRequestsEnabled, type ChatRequest } from '@/services/shared/messaging/chatService';
import { filterInboxConversations, requestsForSide, type InboxFilter } from '@/services/shared/messaging/inboxFilters';
import { appAlert } from '@/utils/appAlert';

type Recipient = Awaited<ReturnType<typeof chatService.messageRecipients>>['items'][number];

function formatConversationTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function ChatListScreen() {
  const params = useLocalSearchParams<{ recipient?: string; intro?: string; hub?: string | string[] }>();
  const { user, conversations, isLoading, dataErrors, refreshAll } = useApp();
  const [selectedTab, setSelectedTab] = useState<InboxFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [composeVisible, setComposeVisible] = useState(false);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [recipientPage, setRecipientPage] = useState(0);
  const [recipientHasMore, setRecipientHasMore] = useState(false);
  const recipientVersion = useRef(0);
  const [recipientLoading, setRecipientLoading] = useState(false);
  const [recipientError, setRecipientError] = useState('');
  const [recipientQuery, setRecipientQuery] = useState('');
  const opening = useRef(false);
  const [openingRecipient, setOpeningRecipient] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState<Recipient | null>(null);
  const [selectedRecipientStatus, setSelectedRecipientStatus] = useState<'pending' | 'available' | 'unavailable'>('available');
  const [pendingRequest, setPendingRequest] = useState<ChatRequest | null>(null);
  const [introMessage, setIntroMessage] = useState('');
  const [requestSide, setRequestSide] = useState<'received' | 'sent'>('received');
  const [requestRows, setRequestRows] = useState<{ received: ChatRequest[]; sent: ChatRequest[] }>({ received: [], sent: [] });
  const [requestsLoading, setRequestsLoading] = useState(true);
  const requestVersion = useRef(0);
  const [requestPeople, setRequestPeople] = useState<Record<string, Recipient>>({});
  const [requestBusy, setRequestBusy] = useState('');
  const [requestError, setRequestError] = useState('');
  const hubId = Array.isArray(params.hub) ? params.hub[0] : params.hub;

  useEffect(() => {
    if (!hubId) return undefined;
    const timer = setTimeout(() => setSelectedTab('hub'), 0);
    return () => clearTimeout(timer);
  }, [hubId]);

  const loadRequests = useCallback(async () => {
    if (!chatRequestsEnabled) return;
    const version = ++requestVersion.current;
    try {
      const rows = await chatService.requests();
      if (version !== requestVersion.current) return;
      const pending = [...rows.received, ...rows.sent].filter((row) => row.status === 'pending');
      setRequestRows({ received: rows.received.filter((row) => row.status === 'pending'), sent: rows.sent.filter((row) => row.status === 'pending') });
      setRequestError('');
      const people = await chatService.messageRecipientsByIds(pending.map((row) => row.requester_id === user.id ? row.recipient_id : row.requester_id));
      if (version === requestVersion.current) setRequestPeople(people);
    } catch (cause) { if (version === requestVersion.current) setRequestError(cause instanceof Error ? cause.message : 'Requests could not be loaded.'); }
    finally { if (version === requestVersion.current) setRequestsLoading(false); }
  }, [user.id]);
  useEffect(() => {
    if (!user.id || !chatRequestsEnabled) return;
    const unsubscribe = chatService.subscribeRequests(user.id, () => { void loadRequests(); });
    const timer = setTimeout(() => { void loadRequests(); }, 0);
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [user.id, loadRequests]);

  const fetchRecipients = useCallback(async (query: string, page: number) => {
    const version = ++recipientVersion.current;
    setRecipientLoading(true);
    setRecipientError('');
    try {
      const result = await chatService.messageRecipients(query, page);
      if (version !== recipientVersion.current) return;
      setRecipients((current) => page === 0 ? result.items : [...current, ...result.items.filter((item) => !current.some((row) => row.id === item.id))]);
      setRecipientPage(page);
      setRecipientHasMore(result.hasMore);
    } catch (cause) {
      if (version === recipientVersion.current) setRecipientError(cause instanceof Error ? cause.message : 'Could not load students.');
    } finally {
      if (version === recipientVersion.current) setRecipientLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!composeVisible || selectedRecipient) return;
    const timer = setTimeout(() => { void fetchRecipients(recipientQuery, 0); }, 300);
    return () => clearTimeout(timer);
  }, [composeVisible, recipientQuery, selectedRecipient, fetchRecipients]);

  const openCompose = () => {
    recipientVersion.current += 1;
    setRecipients([]);
    setRecipientHasMore(false);
    setRecipientQuery('');
    setComposeVisible(true);
    setSelectedRecipient(null);
    setSelectedRecipientStatus('available');
    setPendingRequest(null);
    setIntroMessage('');
  };

  const filtered = useMemo(() => filterInboxConversations(conversations, selectedTab, searchQuery), [conversations, searchQuery, selectedTab]);

  const visibleRecipients = recipients;

  const openConversation = (id: string) => {
    setComposeVisible(false);
    router.push({ pathname: '/chat/[id]', params: { id } } as never);
  };

  const startConversation = useCallback(async (recipient: Recipient) => {
    if (opening.current) return;
    opening.current = true;
    setOpeningRecipient(recipient.id);
    try {
      const status = await chatService.requestStatus(recipient.id);
      if (status === 'conversation') {
        const existing = await chatService.existingConversation(recipient.id);
        if (existing) { openConversation(existing); return; }
        throw new Error('An existing conversation could not be opened. Refresh Messages and try again.');
      }
      const request = status === 'pending' ? await chatService.pendingRequestWith(recipient.id) : null;
      setPendingRequest(request);
      setSelectedRecipient(recipient);
      setSelectedRecipientStatus(status === 'pending' ? 'pending' : status === 'unavailable' ? 'unavailable' : 'available');
      setRecipientError('');
    } catch (cause) {
      setRecipientError(cause instanceof Error ? cause.message : 'Could not start this conversation.');
    } finally { opening.current = false; setOpeningRecipient(''); }
  }, []);

  useEffect(() => {
    const recipientId = Array.isArray(params.recipient) ? params.recipient[0] : params.recipient;
    if (!recipientId || !chatRequestsEnabled) return;
    const timer = setTimeout(() => {
      setComposeVisible(true); setSelectedRecipient(null); setPendingRequest(null); setIntroMessage(typeof params.intro === 'string' ? params.intro.slice(0, 1000) : ''); setRecipientQuery(''); setRecipientLoading(true); setRecipientError('');
      void chatService.messageRecipientsByIds([recipientId]).then((people) => {
        const match = people[recipientId];
        if (match) void startConversation(match); else setRecipientError('This student is not available for private messaging.');
      }).catch((cause) => setRecipientError(cause instanceof Error ? cause.message : 'Could not load this student.')).finally(() => setRecipientLoading(false));
    }, 0);
    return () => clearTimeout(timer);
  }, [params.recipient, params.intro, startConversation]);

  const sendRequest = async () => {
    if (!selectedRecipient || selectedRecipientStatus !== 'available' || !chatRequestsEnabled || requestBusy) return;
    setRequestBusy(selectedRecipient.id); setRecipientError('');
    try {
      await chatService.createRequest(selectedRecipient.id, introMessage);
      setSelectedRecipient(null); setIntroMessage(''); setComposeVisible(false);
      appAlert('Request sent', 'Your message request is pending until the student accepts it.');
      void loadRequests();
    } catch (cause) { setRecipientError(cause instanceof Error ? cause.message : 'Request could not be sent.'); }
    finally { setRequestBusy(''); }
  };

  const respondToRequest = async (request: ChatRequest, decision: 'accepted' | 'declined' | 'cancelled' | 'blocked') => {
    setRequestBusy(request.id); setRequestError('');
    try {
      if (decision === 'blocked') await chatService.blockUser(request.requester_id);
      else if (decision === 'cancelled') await chatService.cancelRequest(request.id);
      else {
        const conversationId = await chatService.respond(request.id, decision);
        if (decision === 'accepted' && conversationId) {
          // Acceptance is already committed by the RPC; a separate inbox refresh must not
          // turn that success into a client-side failure or prevent opening the conversation.
          void refreshAll().catch((cause) => console.warn('Conversation list refresh failed:', cause));
          setComposeVisible(false);
          router.push({ pathname: '/chat/[id]', params: { id: conversationId } } as never);
        }
      }
      setRequestRows((current) => ({ received: current.received.filter((row) => row.id !== request.id), sent: current.sent.filter((row) => row.id !== request.id) }));
      void loadRequests();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not update this request.';
      setRequestError(message);
      if (composeVisible) setRecipientError(message);
    }
    finally { setRequestBusy(''); }
  };

  const conversationError = dataErrors.conversations;
  const activeRequests = requestsForSide(requestRows, requestSide);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <MessagingHeader onBack={() => safeBack('/(tabs)')} onNewMessage={openCompose} newMessageAvailable={chatRequestsEnabled} />

      {!chatRequestsEnabled ? <View style={styles.stagingNotice}><Ionicons name="information-circle-outline" size={17} color={Colors.warning} /><Text style={styles.stagingNoticeText}>Starting new conversations is temporarily unavailable.</Text></View> : null}

      <ConversationSearch value={searchQuery} onChangeText={setSearchQuery} />
      <MessageFilters selected={selectedTab} onSelect={setSelectedTab} pendingCount={requestRows.received.length} />
      {selectedTab === 'requests' && chatRequestsEnabled ? <RequestSubFilters selected={requestSide} onSelect={setRequestSide} /> : null}

      {selectedTab === 'hub' ? (
        <MessageEmptyState icon="people-circle-outline" title="Study Hub" description="Your accepted Study Hub is your private place for resources, tasks, progress, and group talk." actionLabel="Open Study Hub" onAction={() => router.push({ pathname: '/study-hub', params: hubId ? { hubId } : {} } as never)} />
      ) : selectedTab === 'requests' ? (
        !chatRequestsEnabled ? <MessageEmptyState icon="chatbubbles-outline" title="Requests unavailable" description="Message requests are temporarily unavailable." /> : requestsLoading ? <MessageSkeleton count={3} /> : requestError && !activeRequests.length ? <MessageLoadError title="Requests could not load" description={requestError} onRetry={() => void loadRequests()} /> : activeRequests.length ? (
          <View style={styles.requestSection}>
            {requestError ? <InlineRetry message={requestError} onRetry={() => void loadRequests()} /> : null}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestList}>
              {activeRequests.map((request) => { const peerId = requestSide === 'received' ? request.requester_id : request.recipient_id; const person = requestPeople[peerId]; return <View key={request.id} style={styles.requestCard}><View style={styles.requestPerson}><Pressable accessibilityRole="link" accessibilityLabel={`View ${person?.name || 'STUDOS student'}'s profile`} onPress={() => router.push(`/student/real/${peerId}` as never)} style={[styles.requestPerson, { flex: 1, minWidth: 0 }]}><Avatar uri={person?.avatar} name={person?.name || 'STUDOS student'} size={42}/><View style={styles.recipientCopy}><Text style={styles.recipientName}>{person?.name || 'STUDOS student'}</Text><Text style={styles.convSubtitle}>{requestSide === 'sent' ? 'Awaiting acceptance' : 'Message request'}</Text></View></Pressable><Text style={styles.convTime}>{formatConversationTime(request.created_at)}</Text></View>{request.introductory_message ? <Text style={styles.requestMessage} numberOfLines={2}>{request.introductory_message}</Text> : null}{requestSide === 'received' ? <View style={styles.requestActions}><TouchableOpacity disabled={Boolean(requestBusy)} onPress={() => void respondToRequest(request,'blocked')} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Block</Text></TouchableOpacity><TouchableOpacity disabled={Boolean(requestBusy)} onPress={() => void respondToRequest(request,'declined')} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Decline</Text></TouchableOpacity><TouchableOpacity disabled={Boolean(requestBusy)} onPress={() => void respondToRequest(request,'accepted')} style={styles.primaryAction}>{requestBusy === request.id ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryActionText}>Accept</Text>}</TouchableOpacity></View> : <TouchableOpacity disabled={Boolean(requestBusy)} onPress={() => void respondToRequest(request,'cancelled')}><Text style={styles.cancelText}>Cancel request</Text></TouchableOpacity>}</View>; })}
            </ScrollView>
          </View>
        ) : <MessageEmptyState icon="mail-open-outline" title={requestSide === 'received' ? 'No pending requests' : 'No sent requests'} description={requestSide === 'received' ? 'When students message you, their requests will appear here.' : 'Conversation requests you send will appear here.'} />
      ) : conversationError && !filtered.length ? (
        <MessageLoadError title="Messages could not load" description={conversationError} onRetry={() => { void refreshAll(); }} />
      ) : isLoading && !filtered.length ? (
        <MessageSkeleton />
      ) : filtered.length ? (
        <ConversationList conversations={filtered} onOpen={openConversation} onOpenProfile={(id) => router.push(`/student/real/${id}` as never)} />
      ) : searchQuery.trim() ? (
        <MessageEmptyState icon="search-outline" title="No matching conversations" description="Try a different name or message." actionLabel="Clear search" actionKind="subtle" onAction={() => setSearchQuery('')} />
      ) : selectedTab === 'unread' ? (
        <MessageEmptyState icon="information-circle-outline" title="Unread status unavailable" description="Unread counts are not provided by the current messaging service." />
      ) : selectedTab === 'direct' ? (
        <MessageEmptyState icon="person-outline" title="No direct conversations yet" description="Start a one-to-one conversation with another student." actionLabel="Find students" onAction={openCompose} />
      ) : selectedTab === 'groups' ? (
        <MessageEmptyState icon="people-outline" title="No group conversations yet" description="Team discussions and group conversations will appear here." actionLabel="Explore teams" onAction={() => router.push('/teams' as never)} actionKind="subtle" />
      ) : (
        <MessageEmptyState icon="chatbubbles-outline" title="Your conversations start here" description="Connect with students and start exchanging ideas." actionLabel="Find students" onAction={openCompose} />
      )}
      <Modal visible={composeVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setComposeVisible(false)}>
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close new conversation" onPress={() => setComposeVisible(false)} style={styles.modalClose}><Ionicons name="close" size={22} color={Colors.textPrimary} /></TouchableOpacity>
            <View style={styles.modalHeadingCopy}><Text style={styles.modalTitle}>New message</Text><Text style={styles.modalSubtitle}>Choose a real STUDOS account</Text></View>
            <View style={styles.modalClose} />
          </View>
          <View style={styles.searchWrapper}><SearchField accessibilityLabel="Search students" placeholder="Search name, college or branch" value={recipientQuery} onChangeText={(value) => { recipientVersion.current += 1; setRecipientQuery(value); setRecipients([]); }}/></View>
          {recipientLoading && !recipients.length && !selectedRecipient ? <ListRowSkeleton count={5} avatarSize={42} lines={2} showTrailing={false} padded /> : recipientError && !selectedRecipient ? <View style={styles.modalError}><Text accessibilityRole="alert" style={styles.emptySub}>{recipientError}</Text><TouchableOpacity onPress={() => void fetchRecipients(recipientQuery, recipientPage)}><Text style={styles.retryText}>Try again</Text></TouchableOpacity></View> : <ScrollView contentContainerStyle={styles.recipientList} keyboardShouldPersistTaps="handled">
            {selectedRecipient ? <View style={styles.composerCard}><Pressable accessibilityRole="link" accessibilityLabel={`View ${selectedRecipient.name}'s profile`} onPress={() => router.push(`/student/real/${selectedRecipient.id}` as never)} style={styles.requestPerson}><Avatar uri={selectedRecipient.avatar} name={selectedRecipient.name} size={42}/><View style={styles.recipientCopy}><Text style={styles.recipientName}>{selectedRecipient.name}</Text>{selectedRecipient.username?<Text style={styles.convSubtitle}>@{selectedRecipient.username}</Text>:null}<Text style={styles.convSubtitle}>{formatAcademicInfo({ college: selectedRecipient.college, degree: selectedRecipient.degree, branch: selectedRecipient.branch })}</Text></View></Pressable>{selectedRecipientStatus === 'pending' ? pendingRequest?.recipient_id === user.id ? <View><Text style={styles.fieldLabel}>Message request received</Text>{pendingRequest.introductory_message ? <Text style={styles.requestMessage}>{pendingRequest.introductory_message}</Text> : null}<View style={styles.requestActions}><TouchableOpacity disabled={Boolean(requestBusy)} onPress={() => void respondToRequest(pendingRequest, 'declined')} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Decline</Text></TouchableOpacity><TouchableOpacity disabled={Boolean(requestBusy)} onPress={() => void respondToRequest(pendingRequest, 'accepted')} style={styles.primaryAction}>{requestBusy === pendingRequest.id ? <ActivityIndicator color={Colors.textOnPrimary} /> : <Text style={styles.primaryActionText}>Accept</Text>}</TouchableOpacity></View></View> : <Text style={styles.formError}>{pendingRequest?.requester_id === user.id ? 'Your request is waiting for this student to accept.' : 'A request is pending. Open Requests to review it.'}</Text> : selectedRecipientStatus === 'unavailable' ? <Text style={styles.formError}>This student is not accepting requests or is unavailable.</Text> : <><Text style={styles.fieldLabel}>Introductory message (optional)</Text><TextInput accessibilityLabel="Introductory message" multiline maxLength={1000} value={introMessage} onChangeText={setIntroMessage} placeholder="Say hello and share why you’d like to connect" placeholderTextColor={Colors.textSubtle} style={styles.introInput}/><TouchableOpacity accessibilityRole="button" disabled={Boolean(requestBusy)} onPress={() => void sendRequest()} style={styles.primaryAction}>{requestBusy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryActionText}>Send request</Text>}</TouchableOpacity></>}{recipientError ? <Text accessibilityRole="alert" style={styles.formError}>{recipientError}</Text> : null}</View> : visibleRecipients.length ? visibleRecipients.map((recipient) => <View key={recipient.id} style={styles.recipientRow}><Pressable accessibilityRole="link" accessibilityLabel={`View ${recipient.name}'s profile`} onPress={() => router.push(`/student/real/${recipient.id}` as never)}><Avatar uri={recipient.avatar} name={recipient.name} size={42} /></Pressable><TouchableOpacity accessibilityRole="button" accessibilityLabel={`Message ${recipient.name}`} disabled={Boolean(openingRecipient)} onPress={() => { void startConversation(recipient); }} style={styles.recipientMainAction}><View style={styles.recipientCopy}><Text style={styles.recipientName}>{recipient.name}</Text>{recipient.username?<Text style={styles.convSubtitle}>@{recipient.username}</Text>:null}<Text style={styles.convSubtitle} numberOfLines={1}>{formatAcademicInfo({ college: recipient.college, degree: recipient.degree, branch: recipient.branch }) || 'STUDOS student'}</Text></View>{openingRecipient === recipient.id ? <ActivityIndicator color={Colors.primary} /> : <Ionicons name="chevron-forward" size={19} color={Colors.primary} />}</TouchableOpacity></View>) : <Text style={styles.emptySub}>No students found.</Text>}{!selectedRecipient && recipientHasMore ? <TouchableOpacity accessibilityRole="button" disabled={recipientLoading} onPress={() => void fetchRecipients(recipientQuery, recipientPage + 1)} style={styles.retryButton}><Text style={styles.retryText}>{recipientLoading ? 'Loading?' : 'Load more students'}</Text></TouchableOpacity> : null}
          </ScrollView>}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  modalSafe: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingHorizontal: Spacing.screenPadding, paddingTop: 4, paddingBottom: 8 },
  headerCopy: { flex: 1, minWidth: 0 },
  backButton: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, lineHeight: 27, fontWeight: Typography.semiBold, color: Colors.textPrimary },
  subtitle: { fontSize: Typography.caption, color: Colors.textMuted, marginTop: 0 },
  newMessageButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 10, backgroundColor: Colors.primary },
  newMessageText: { color: Colors.textOnPrimary, fontSize: Typography.caption, fontWeight: Typography.bold },
  disabledButton: { backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  disabledButtonText: { color: Colors.textMuted },
  stagingNotice: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, paddingHorizontal: Spacing.screenPadding, paddingVertical: 9, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surfaceSubtle },
  stagingNoticeText: { flex: 1, color: Colors.textMuted, fontSize: 12, lineHeight: 17 },
  requestSection: { flex: 1 }, requestList: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: Spacing.screenPadding, paddingBottom: 24 }, requestCard: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, marginBottom: 4, gap: 9 }, requestPerson: { flexDirection: 'row', alignItems: 'center', gap: 10 }, requestMessage: { color: Colors.textSecondary, fontSize: Typography.footnote, lineHeight: 20 }, requestActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }, secondaryAction: { minWidth: 88, minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: Colors.border }, secondaryActionText: { color: Colors.textSecondary, fontWeight: Typography.semiBold }, primaryAction: { minWidth: 112, minHeight: 42, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center', borderRadius: 10, backgroundColor: Colors.primary }, primaryActionText: { color: Colors.textOnPrimary, fontWeight: Typography.bold }, cancelText: { color: Colors.error, fontWeight: Typography.semiBold, paddingVertical: 7 }, composerCard: { padding: 12, backgroundColor: Colors.surface, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, gap: 10, marginTop: 6 }, fieldLabel: { color: Colors.textSecondary, fontSize: Typography.caption, fontWeight: Typography.semiBold }, introInput: { minHeight: 84, maxHeight: 140, textAlignVertical: 'top', color: Colors.textPrimary, backgroundColor: Colors.surfaceElevated, borderColor: Colors.border, borderWidth: 1, borderRadius: 10, padding: 11 }, formError: { color: Colors.error, fontSize: Typography.caption },
  searchWrapper: { paddingHorizontal: Spacing.screenPadding, marginBottom: 7 },
  tabsRow: { marginBottom: 4 }, tabsScroll: { paddingHorizontal: Spacing.screenPadding, gap: 6 },
  listContainer: { paddingHorizontal: Spacing.screenPadding, paddingBottom: 24 },
  conversationItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'transparent', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, paddingVertical: 11, gap: 10 },
  convDetails: { flex: 1, minWidth: 0, gap: 3 },
  convName: { fontSize: Typography.body, fontWeight: Typography.semiBold, color: Colors.textPrimary }, unreadName: { fontWeight: Typography.bold },
  convMeta: { alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'center', gap: 6, minWidth: 50 },
  convTime: { fontSize: 11, color: Colors.textSubtle },
  unreadBadge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', color: Colors.textOnPrimary, backgroundColor: Colors.primary, fontSize: 11, fontWeight: Typography.bold },
  convSubtitle: { fontSize: Typography.caption, color: Colors.textMuted, marginBottom: 3 }, lastMessage: { fontSize: Typography.footnote, color: Colors.textSecondary }, unreadPreview: { color: Colors.textPrimary, fontWeight: Typography.medium },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 10 }, emptyTitle: { fontSize: Typography.headline, fontWeight: Typography.bold, color: Colors.textPrimary, textAlign: 'center' },
  emptyState: { alignItems: 'flex-start', justifyContent: 'flex-start', paddingHorizontal: Spacing.screenPadding, paddingTop: 10, gap: 5 },
  emptyStateTitle: { fontSize: Typography.headline, fontWeight: Typography.bold, color: Colors.textPrimary }, emptyStateSub: { fontSize: Typography.footnote, lineHeight: 20, color: Colors.textMuted },
  emptySub: { fontSize: Typography.footnote, lineHeight: 20, color: Colors.textMuted, textAlign: 'center', maxWidth: 300 },
  retryButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: BorderRadius.md, backgroundColor: Colors.primary, marginTop: 4 }, retryText: { color: Colors.textOnPrimary, fontWeight: Typography.bold, fontSize: Typography.footnote },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: Spacing.screenPadding, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  modalClose: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }, modalHeadingCopy: { flex: 1, alignItems: 'center' }, modalTitle: { color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: Typography.bold }, modalSubtitle: { color: Colors.textMuted, fontSize: Typography.caption, marginTop: 2 },
  recipientList: { paddingHorizontal: Spacing.screenPadding, paddingBottom: 24 }, recipientRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border }, recipientMainAction: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 }, recipientCopy: { flex: 1, minWidth: 0 }, recipientName: { color: Colors.textPrimary, fontWeight: Typography.semiBold, fontSize: Typography.body, marginBottom: 3 }, modalError: { alignItems: 'center', gap: 10, padding: 24 },
});
