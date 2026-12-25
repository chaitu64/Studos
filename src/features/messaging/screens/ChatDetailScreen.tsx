import { uuid } from 'expo';
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  AppState,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Modal,
  RefreshControl,
  type ScrollViewInstance,
  useWindowDimensions,
} from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography, BorderRadius } from '@/constants/theme';
import { Avatar } from '@/components/ui/Avatar';
import { ChatThreadSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { dataService } from '@/services/shared/dataService';
import { chatRequestsEnabled, chatService } from '@/services/shared/messaging/chatService';
import { ChatMessage, ChatConversation } from '@/types/index';
import { appAlert } from '@/utils/appAlert';

function formatMessageTime(value: string) {
  if (value === 'Just now') return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
function formatDateSeparator(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
export default function ChatConversationScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { session } = useAuth();
  return session && id ? <Thread key={`${session.user.id}:${id}`} id={id} /> : null;
}

function Thread({ id }: { id: string }) {
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [receipts, setReceipts] = useState<{ at: string; id: string }[]>([]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);
  const { conversations, user, refreshAll } = useApp();
  const [loadedConversation, setLoadedConversation] = useState<ChatConversation | null>(null);
  const conv = (loadedConversation?.id === id ? loadedConversation : null) || conversations.find((c) => c.id === id);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [requestIntroduction, setRequestIntroduction] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [membersVisible, setMembersVisible] = useState(false);
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);
  const [messageActionsVisible, setMessageActionsVisible] = useState(false);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [messageActionBusy, setMessageActionBusy] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [conversationMembers, setConversationMembers] = useState<{ id: string; name: string; avatar: string }[]>([]);
  const [membersError, setMembersError] = useState('');
  const [isOlderLoading, setIsOlderLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [realtimeState, setRealtimeState] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [realtimeError, setRealtimeError] = useState('');
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const pendingMessageSequence = useRef(0);
  const retryClientMessage = useRef<{ text: string; id: string } | null>(null);
  const contentHeight = useRef(0);
  const scrollOffset = useRef(0);
  const nearBottom = useRef(true);
  const preserveHistoryPosition = useRef(false);
  const scrollOnKeyboard = useRef(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      if (scrollOnKeyboard.current) scrollRef.current?.scrollToEnd({ animated: true });
      scrollOnKeyboard.current = false;
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => { scrollOnKeyboard.current = false; });
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    if (!id || !focused || !foreground) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let fallbackPoll: ReturnType<typeof setInterval> | undefined;
    const stopFallbackPoll = () => {
      if (fallbackPoll) clearInterval(fallbackPoll);
      fallbackPoll = undefined;
    };
    const startFallbackPoll = () => {
      if (!fallbackPoll) fallbackPoll = setInterval(() => {
        refreshRecentMessages();
        refreshReceipts();
      }, 15000);
    };
    const refreshReceipts = () => {
      void chatService.readReceipts(id).then((rows) => { if (active) setReceipts(rows); })
        .catch(() => { if (active) setRealtimeError('Read receipts could not be refreshed.'); });
    };
    const refreshRecentMessages = () => {
      if (!active) return;
      void chatService.messages(id).then((recent) => {
        if (!active) return;
        setMessages((existing) => {
          const merged = new Map(existing.map((message) => [message.id, message]));
          recent.forEach((message) => merged.set(message.id, message));
          return [...merged.values()].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
        });
      }).catch(() => { if (active) setLoadError('New messages could not be refreshed. Check your connection and retry.'); });
    };
    const load = async (initial = false) => {
      try {
        const conversationsResult = await dataService.getConversations();
        if (!active) return;
        const authorizedConversation = conversationsResult.find((item) => item.id === id);
        if (!authorizedConversation) {
          throw new Error('This conversation is unavailable to your account.');
        }
        const [msgList, members, introduction] = await Promise.all([
          chatService.messages(id),
          chatService.members(id),
          chatService.acceptedIntroduction(id).catch(() => null),
        ]);
        if (!active) return;
        setLoadedConversation(authorizedConversation);
        setConversationMembers(members);
        setRequestIntroduction(introduction);
        setMessages(msgList);
        setHasOlder(msgList.length === 50);
        nearBottom.current = true;
        setLoadError('');
        if (!unsubscribe) {
          // Subscribe only after this Auth user has been verified as a conversation member.
          setRealtimeState('connecting');
          unsubscribe = chatService.subscribeMessages(id, refreshRecentMessages, (status, error) => {
            if (!active) return;
            if (status === 'SUBSCRIBED') {
              stopFallbackPoll();
              setRealtimeState('connected');
              setRealtimeError('');
              // Refetch after subscription and reconnects to close any delivery gap.
              refreshReceipts();
              refreshRecentMessages();
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              startFallbackPoll();
              setRealtimeState('reconnecting');
              setRealtimeError(`${error?.message || 'The live message connection was interrupted.'} Checking periodically.`);
            }
          }, refreshReceipts);
        }
      } catch (cause) {
        if (active) {
          if (initial) setMessages([]);
          setLoadError(cause instanceof Error ? cause.message : 'Messages could not be loaded.');
        }
      } finally {
        if (active && initial) setLoading(false);
      }
    };
    void load(true);
    return () => { active = false; stopFallbackPoll(); unsubscribe?.(); };
  }, [id, reloadKey, focused, foreground]);

  const loadOlder = async () => {
    const oldest = messages[0];
    if (!oldest || isOlderLoading || !hasOlder) return;
    setIsOlderLoading(true);
    preserveHistoryPosition.current = true;
    try {
      const older = await chatService.messages(id, { createdAt: oldest.timestamp, id: oldest.id });
      setHasOlder(older.length === 50);
      if (!older.length) preserveHistoryPosition.current = false;
      setMessages((existing) => {
        const known = new Set(existing.map((message) => message.id));
        return [...older.filter((message) => !known.has(message.id)), ...existing];
      });
    } catch (cause) { preserveHistoryPosition.current = false; appAlert('Messages not loaded', cause instanceof Error ? cause.message : 'Try again.'); }
    finally { setIsOlderLoading(false); }
  };

  const refreshThread = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const recent = await chatService.messages(id);
      setMessages((existing) => {
        const merged = new Map(existing.map((message) => [message.id, message]));
        recent.forEach((message) => merged.set(message.id, message));
        return [...merged.values()].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
      });
      setLoadError('');
    } catch (cause) { setLoadError(cause instanceof Error ? cause.message : 'Messages could not be refreshed.'); }
    finally { setRefreshing(false); }
  };

  const sendLock = useRef(false);
  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || !conv || sendLock.current) return;
    sendLock.current = true;

    setInputText('');
    const clientMessageId = retryClientMessage.current?.text === text
      ? retryClientMessage.current.id
      : uuid.v4();
    retryClientMessage.current = { text, id: clientMessageId };
    const newMsg: ChatMessage = {
      id: `pending-${conv.id}-${pendingMessageSequence.current++}`,
      conversationId: conv.id,
      senderId: user.id,
      senderName: user.name,
      senderAvatar: user.avatar,
      text,
      timestamp: new Date().toISOString(),
      isCurrentUser: true,
    };

    setMessages((prev) => [...prev, newMsg]);
    setSending(true);
    try {
      const confirmed = await chatService.sendMessage(conv.id, text, clientMessageId);
      retryClientMessage.current = null;
      setMessages((previous) => {
        const withoutPendingOrDuplicate = previous.filter((message) => message.id !== newMsg.id && message.id !== confirmed.id);
        return [...withoutPendingOrDuplicate, { ...newMsg, id: confirmed.id, timestamp: confirmed.timestamp }]
          .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
      });
      void refreshAll().catch((cause) => console.warn('[STUDOS chat] Inbox preview refresh failed.', cause));
    } catch (cause) {
      setMessages((previous) => previous.filter((message) => message.id !== newMsg.id));
      setInputText((draft) => draft.trim() ? `${text}\n${draft}` : text);
      appAlert('Message not sent', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      sendLock.current = false;
      setSending(false);
    }

    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const showMembers = async () => {
    if (!conv || conv.type !== 'team') return;
    setMembersVisible(true);
    setMembersError('');
    try { setConversationMembers(await chatService.members(conv.id)); }
    catch (cause) { setMembersError(cause instanceof Error ? cause.message : 'Team members could not be loaded.'); }
  };
  const openPartnerProfile = async () => {
    if (!conv || conv.type !== 'direct') return;
    if (conv.peerId) {
      router.push(`/student/real/${conv.peerId}` as never);
      return;
    }
    try {
      const members = conversationMembers.length ? conversationMembers : await chatService.members(conv.id);
      const partner = members.find((member) => member.id !== user.id);
      if (!partner) throw new Error('The student profile could not be found.');
      router.push(`/student/real/${partner.id}` as never);
    } catch (cause) { appAlert('Profile unavailable', cause instanceof Error ? cause.message : 'Try again.'); }
  };

  const blockConversationPartner = async () => {
    if (!conv || conv.type !== 'direct') return;
    let members = conversationMembers;
    if (!members.length) {
      try { members = await chatService.members(conv.id); }
      catch { appAlert('Unavailable', 'The other student could not be identified.'); return; }
    }
    const partner = members.find((member) => member.id !== user.id);
    if (!partner) { appAlert('Unavailable', 'The other student could not be identified.'); return; }
    appAlert('Block this student?', 'They will not be able to send you new message requests or messages in this conversation.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => { void chatService.blockUser(partner.id).then(() => { appAlert('Student blocked', 'New messages are now blocked.'); safeBack('/messages'); }).catch((cause) => appAlert('Could not block student', cause instanceof Error ? cause.message : 'Please try again.')); } },
    ]);
  };

  const reportConversationPartner = async () => {
    if (!conv || conv.type !== 'direct') return;
    let members = conversationMembers;
    if (!members.length) {
      try { members = await chatService.members(conv.id); }
      catch { appAlert('Unavailable', 'The other student could not be identified.'); return; }
    }
    const partner = members.find((member) => member.id !== user.id);
    if (!partner) { appAlert('Unavailable', 'The other student could not be identified.'); return; }
    appAlert('Report this student', 'Choose the reason for your private report.', [
      ...(['spam', 'harassment', 'impersonation', 'inappropriate', 'other'] as const).map((reason) => ({
        text: reason[0].toUpperCase() + reason.slice(1),
        onPress: () => { void chatService.reportUser(partner.id, reason).then(() => appAlert('Report sent', 'Thank you for helping keep StudOS safe.')).catch((cause) => appAlert('Report not sent', cause instanceof Error ? cause.message : 'Please try again.')); },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const refreshAfterMessageAction = async () => {
    setMessageActionsVisible(false);
    setSelectedMessage(null);
    await refreshThread();
  };
  const runMessageAction = async (action: () => Promise<unknown>, success?: string) => {
    setMessageActionBusy(true);
    try { await action(); await refreshAfterMessageAction(); if (success) appAlert('Message updated', success); }
    catch (cause) { appAlert('Message action failed', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setMessageActionBusy(false); }
  };
  const openMessageActions = (message: ChatMessage) => {
    if (message.id.startsWith('pending-')) return;
    setSelectedMessage(message);
    setMessageActionsVisible(true);
  };
  const saveEdit = async () => {
    if (!editingMessage || !editText.trim()) return;
    setMessageActionBusy(true);
    try { await chatService.editMessage(editingMessage.id, editText); setEditingMessage(null); setEditText(''); await refreshThread(); }
    catch (cause) { appAlert('Could not edit message', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setMessageActionBusy(false); }
  };

  if (!conv && loading) {
    return <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}><ChatThreadSkeleton count={6} /></SafeAreaView>;
  }

  if (!conv) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.unavailable}>
          <Ionicons name="chatbubble-ellipses-outline" size={30} color={Colors.textMuted} />
          <Text style={styles.unavailableTitle}>Conversation unavailable</Text>
          <Text style={styles.unavailableBody}>This conversation could not be found. Return to Messages and open an existing conversation.</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => safeBack()} style={styles.unavailableButton}><Text style={styles.unavailableButtonText}>Back to messages</Text></TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        {/* Custom Header Bar */}
        <View style={styles.topHeader}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to messages" style={styles.backBtn} onPress={() => safeBack()}>
            <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" accessibilityLabel={conv.type === 'direct' ? `View ${conv.name}'s profile` : 'View team members'} onPress={() => { if (conv.type === 'team') void showMembers(); else void openPartnerProfile(); }}>
            <Avatar uri={conv.avatar} name={conv.name} size={40} />
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" accessibilityLabel={conv.type === 'direct' ? `View ${conv.name}'s profile` : 'View team members'} onPress={() => { if (conv.type === 'team') void showMembers(); else void openPartnerProfile(); }} style={styles.headerInfo}>
            <Text style={styles.headerName} numberOfLines={1}>{conv.name}</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>{conv.subtitle}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Conversation options" onPress={() => setOptionsVisible(true)} style={styles.membersButton}><Ionicons name="ellipsis-horizontal" size={20} color={Colors.textSecondary} /></TouchableOpacity>
        </View>

        {/* Message Thread */}
        {loadError ? <View style={styles.loadError}><Text accessibilityRole="alert" style={styles.loadErrorText}>{loadError}</Text><TouchableOpacity accessibilityRole="button" onPress={() => { setLoading(true); setLoadError(''); setReloadKey((value) => value + 1); }}><Text style={styles.retryText}>Retry</Text></TouchableOpacity></View> : null}
        {realtimeState !== 'connected' ? <View style={styles.realtimeNotice}>
          <Text style={styles.realtimeNoticeText} accessibilityRole="alert">
            {realtimeState === 'connecting' ? 'Connecting to live updates…' : `Live updates reconnecting. ${realtimeError}`}
          </Text>
          {realtimeState === 'reconnecting' ? <TouchableOpacity accessibilityRole="button" onPress={() => { setLoading(true); setReloadKey((value) => value + 1); }}><Text style={styles.retryText}>Retry</Text></TouchableOpacity> : null}
        </View> : null}
        <ScrollView
          ref={scrollRef}
          style={styles.messageList}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refreshThread()} tintColor={Colors.primary} colors={[Colors.primary]} />}
          contentContainerStyle={styles.messagesContainer}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={(_, height) => {
            if (preserveHistoryPosition.current) {
              scrollRef.current?.scrollTo({ y: Math.max(0, scrollOffset.current + height - contentHeight.current), animated: false });
              preserveHistoryPosition.current = false;
            } else if (nearBottom.current) scrollRef.current?.scrollToEnd({ animated: false });
            contentHeight.current = height;
          }}
          onScroll={(event) => { const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent; scrollOffset.current = contentOffset.y; nearBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 72; setShowScrollBottom(!nearBottom.current); }}
          onLayout={() => { if (nearBottom.current || scrollOnKeyboard.current) scrollRef.current?.scrollToEnd({ animated: false }); }}
          scrollEventThrottle={100}
        >
          {requestIntroduction ? <Text style={styles.introduction}>Request introduction: {requestIntroduction}</Text> : null}
          {hasOlder ? <TouchableOpacity accessibilityRole="button" disabled={isOlderLoading} onPress={() => void loadOlder()} style={styles.loadOlder}><Text style={styles.retryText}>{isOlderLoading ? 'Loading…' : 'Load older messages'}</Text></TouchableOpacity> : null}
          {loading && !messages.length ? <ChatThreadSkeleton count={6} /> : null}
          {!messages.length && !loading ? <Text style={styles.emptyThread}>No messages yet. Say hello.</Text> : null}
          {messages.map((msg, index) => {
            const previous = messages[index - 1];
            const next = messages[index + 1];
            const sameGroupBefore = previous?.senderId === msg.senderId && Math.abs(Date.parse(msg.timestamp) - Date.parse(previous.timestamp)) < 5 * 60_000;
            const sameGroupAfter = next?.senderId === msg.senderId && Math.abs(Date.parse(next.timestamp) - Date.parse(msg.timestamp)) < 5 * 60_000;
            const showSender = conv.type === 'team' && !msg.isCurrentUser && !sameGroupBefore;
            const showAvatar = conv.type === 'team' && !msg.isCurrentUser && !sameGroupAfter;
            const lastOutgoing = msg.isCurrentUser && !messages.slice(index + 1).some((item) => item.isCurrentUser);
            return (
            <React.Fragment key={msg.id}>
            {index === 0 || new Date(messages[index - 1].timestamp).toDateString() !== new Date(msg.timestamp).toDateString() ? <Text style={styles.dateSeparator}>{formatDateSeparator(msg.timestamp)}</Text> : null}
            <View style={[styles.bubbleWrapper, sameGroupBefore && styles.bubbleGrouped, msg.isCurrentUser ? styles.bubbleWrapperRight : styles.bubbleWrapperLeft]}>
              {showAvatar ? (
                <TouchableOpacity accessibilityRole="link" accessibilityLabel={`View ${msg.senderName}'s profile`} onPress={() => router.push(`/student/real/${msg.senderId}` as never)}>
                  <Avatar uri={msg.senderAvatar} name={msg.senderName} size={28} style={styles.msgAvatar} />
                </TouchableOpacity>
              ) : conv.type === 'team' && !msg.isCurrentUser ? <View style={styles.avatarSpacer} /> : null}

              <View
                style={[
                  styles.bubble,
                  { maxWidth: Math.min(Math.max(width - 32, 0), 760) * 0.8 },
                  msg.isCurrentUser ? styles.bubbleRight : styles.bubbleLeft,
                  msg.id.startsWith('pending-') && styles.bubblePending,
                ]}
              >
                {showSender ? (
                  <TouchableOpacity accessibilityRole="link" accessibilityLabel={`View ${msg.senderName}'s profile`} onPress={() => router.push(`/student/real/${msg.senderId}` as never)}>
                    <Text style={styles.senderLabel}>{msg.senderName}</Text>{msg.senderUsername ? <Text style={{ color: Colors.textMuted, fontSize: 10 }}>@{msg.senderUsername}</Text> : null}
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity activeOpacity={0.92} onLongPress={() => openMessageActions(msg)}>
                  <Text
                    style={[
                      styles.messageText,
                      msg.isCurrentUser ? styles.messageTextRight : styles.messageTextLeft,
                    ]}
                  >
                    {msg.text}
                  </Text>
                  {(!sameGroupAfter || msg.id.startsWith('pending-')) ? <Text
                    style={[
                      styles.timestampText,
                      msg.isCurrentUser ? styles.timestampRight : styles.timestampLeft,
                    ]}
                  >
                    {formatMessageTime(msg.timestamp)}
                    {msg.id.startsWith('pending-') ? '  Sending' : lastOutgoing && conv.type === 'direct' && receipts.some((receipt) =>
                      receipt.at > msg.timestamp || (receipt.at === msg.timestamp && receipt.id >= msg.id)) ? '  Read' : ''}
                  </Text> : null}
                  {msg.editedAt && !msg.isDeleted ? <Text style={[styles.editedLabel, msg.isCurrentUser ? styles.timestampRight : styles.timestampLeft]}>Edited</Text> : null}
                  {msg.reactions?.length ? <View style={styles.reactionRow}>{msg.reactions.map((item) => <Text key={item.reaction} style={[styles.reactionChip, item.reacted && styles.reactionChipActive]}>{item.reaction === 'like' ? '👍' : item.reaction === 'heart' ? '❤️' : item.reaction === 'laugh' ? '😂' : item.reaction === 'wow' ? '😮' : item.reaction === 'sad' ? '😢' : '🎉'} {item.count}</Text>)}</View> : null}
                  {msg.isStarred || msg.isPinned ? <Text style={styles.messageFlags}>{msg.isStarred ? '★' : ''}{msg.isStarred && msg.isPinned ? ' · ' : ''}{msg.isPinned ? '📌' : ''}</Text> : null}
                </TouchableOpacity>
              </View>
            </View>
            </React.Fragment>
          ); })}
        </ScrollView>

        {showScrollBottom ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Scroll to latest message" onPress={() => scrollRef.current?.scrollToEnd({ animated: true })} style={styles.scrollBottom}><Ionicons name="arrow-down" size={18} color={Colors.textPrimary} /></TouchableOpacity> : null}
        {/* Input Composer */}
        <View style={styles.composerContainer}>
          <TextInput
            placeholder="Message…"
            placeholderTextColor={Colors.textSubtle}
            value={inputText}
            onChangeText={setInputText}
            onFocus={() => { scrollOnKeyboard.current = nearBottom.current; }}
            style={styles.composerInput}
            multiline
            scrollEnabled
            accessibilityLabel="Message"
          />

          <TouchableOpacity
            accessibilityRole="button" accessibilityLabel="Send message"
            style={[
              styles.sendBtn,
              inputText.trim() ? styles.sendBtnActive : undefined,
            ]}
            disabled={!inputText.trim() || sending}
            onPress={() => handleSend()}
          >
            <Ionicons
              name="send"
              size={18}
              color={inputText.trim() ? '#FFFFFF' : Colors.textDisabled}
            />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
      <Modal visible={optionsVisible} transparent animationType="fade" onRequestClose={() => setOptionsVisible(false)}>
        <View style={styles.membersOverlay}><View style={styles.membersCard}>
          {conv.type === 'team' ? <TouchableOpacity accessibilityRole="button" onPress={() => { setOptionsVisible(false); void showMembers(); }} style={styles.menuAction}><Text style={styles.memberName}>View members</Text></TouchableOpacity> : <>
            <TouchableOpacity accessibilityRole="button" onPress={() => { setOptionsVisible(false); void openPartnerProfile(); }} style={styles.menuAction}><Text style={styles.memberName}>View profile</Text></TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={() => { setOptionsVisible(false); void reportConversationPartner(); }} style={styles.menuAction}><Text style={styles.memberName}>Report student</Text></TouchableOpacity>
            {chatRequestsEnabled ? <TouchableOpacity accessibilityRole="button" onPress={() => { setOptionsVisible(false); void blockConversationPartner(); }} style={styles.menuAction}><Text style={[styles.memberName, { color: Colors.error }]}>Block student</Text></TouchableOpacity> : <View style={styles.menuAction}><Text style={styles.memberName}>Blocking unavailable</Text></View>}
          </>}
          <TouchableOpacity accessibilityRole="button" onPress={() => setOptionsVisible(false)} style={styles.menuAction}><Text style={styles.memberName}>Cancel</Text></TouchableOpacity>
        </View></View>
      </Modal>
      <Modal visible={messageActionsVisible} transparent animationType="fade" onRequestClose={() => setMessageActionsVisible(false)}>
        <View style={styles.membersOverlay}><View style={styles.membersCard}>
          <Text style={styles.membersTitle}>Message actions</Text>
          {selectedMessage ? <>
            <TouchableOpacity disabled={messageActionBusy} onPress={() => void runMessageAction(() => chatService.toggleMessageReaction(selectedMessage.id, 'like'))} style={styles.menuAction}><Text style={styles.memberName}>👍 {selectedMessage.reactions?.find((item) => item.reaction === 'like')?.reacted ? 'Remove like' : 'Like'}</Text></TouchableOpacity>
            <View style={styles.reactionPicker}>{(['heart', 'laugh', 'wow', 'sad', 'celebrate'] as const).map((reaction) => <TouchableOpacity key={reaction} disabled={messageActionBusy} onPress={() => void runMessageAction(() => chatService.toggleMessageReaction(selectedMessage.id, reaction))} style={styles.reactionButton}><Text style={styles.reactionEmoji}>{reaction === 'heart' ? '❤️' : reaction === 'laugh' ? '😂' : reaction === 'wow' ? '😮' : reaction === 'sad' ? '😢' : '🎉'}</Text></TouchableOpacity>)}</View>
            <TouchableOpacity disabled={messageActionBusy} onPress={() => void runMessageAction(() => chatService.toggleMessageStar(selectedMessage.id))} style={styles.menuAction}><Text style={styles.memberName}>{selectedMessage.isStarred ? 'Unstar message' : 'Star message'}</Text></TouchableOpacity>
            <TouchableOpacity disabled={messageActionBusy} onPress={() => void runMessageAction(() => chatService.toggleMessagePin(selectedMessage.id))} style={styles.menuAction}><Text style={styles.memberName}>{selectedMessage.isPinned ? 'Unpin message' : 'Pin message'}</Text></TouchableOpacity>
            {selectedMessage.isCurrentUser && !selectedMessage.isDeleted ? <TouchableOpacity disabled={messageActionBusy} onPress={() => { setMessageActionsVisible(false); setEditingMessage(selectedMessage); setEditText(selectedMessage.text); }} style={styles.menuAction}><Text style={styles.memberName}>Edit message</Text></TouchableOpacity> : null}
            <TouchableOpacity disabled={messageActionBusy} onPress={() => void runMessageAction(() => chatService.deleteMessageForMe(selectedMessage.id), 'Deleted from your view.')} style={styles.menuAction}><Text style={[styles.memberName, { color: Colors.error }]}>Delete for me</Text></TouchableOpacity>
            {selectedMessage.isCurrentUser && !selectedMessage.isDeleted ? <TouchableOpacity disabled={messageActionBusy} onPress={() => void runMessageAction(() => chatService.deleteMessageForEveryone(selectedMessage.id), 'Deleted for everyone.')} style={styles.menuAction}><Text style={[styles.memberName, { color: Colors.error }]}>Delete for everyone</Text></TouchableOpacity> : null}
          </> : null}
          <TouchableOpacity onPress={() => setMessageActionsVisible(false)} style={styles.menuAction}><Text style={styles.memberName}>Cancel</Text></TouchableOpacity>
        </View></View>
      </Modal>
      <Modal visible={Boolean(editingMessage)} transparent animationType="fade" onRequestClose={() => setEditingMessage(null)}>
        <View style={styles.membersOverlay}><View style={styles.membersCard}>
          <Text style={styles.membersTitle}>Edit message</Text>
          <TextInput autoFocus multiline value={editText} onChangeText={setEditText} style={styles.editMessageInput} accessibilityLabel="Edit message" />
          <View style={styles.editActions}><TouchableOpacity onPress={() => setEditingMessage(null)} style={styles.menuAction}><Text style={styles.memberName}>Cancel</Text></TouchableOpacity><TouchableOpacity disabled={messageActionBusy || !editText.trim()} onPress={() => void saveEdit()} style={[styles.menuAction, styles.editSave]}><Text style={styles.editSaveText}>{messageActionBusy ? 'Saving…' : 'Save'}</Text></TouchableOpacity></View>
        </View></View>
      </Modal>
      <Modal visible={membersVisible} transparent animationType="fade" onRequestClose={() => setMembersVisible(false)}>
        <View style={styles.membersOverlay}><View style={styles.membersCard}>
          <View style={styles.membersHeading}><Text style={styles.membersTitle}>Team members</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Close team members" onPress={() => setMembersVisible(false)} style={styles.membersClose}><Ionicons name="close" size={20} color={Colors.textMuted} /></TouchableOpacity></View>
          {membersError ? <Text accessibilityRole="alert" style={styles.loadErrorText}>{membersError}</Text> : conversationMembers.map((member) => <TouchableOpacity key={member.id} accessibilityRole="link" accessibilityLabel={`View ${member.name}'s profile`} onPress={() => { setMembersVisible(false); router.push(`/student/real/${member.id}` as never); }} style={styles.memberRow}><Avatar uri={member.avatar} name={member.name} size={38} /><Text style={styles.memberName}>{member.name}{member.id === user.id ? ' · You' : ''}</Text></TouchableOpacity>)}
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  unavailable: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  unavailableTitle: { color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: Typography.bold, textAlign: 'center' },
  unavailableBody: { color: Colors.textMuted, fontSize: Typography.body, lineHeight: 22, textAlign: 'center', maxWidth: 320 },
  unavailableButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: BorderRadius.md, backgroundColor: Colors.primary, marginTop: 8 },
  unavailableButtonText: { color: Colors.textOnPrimary, fontWeight: Typography.bold, fontSize: Typography.subhead },
  loadError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: Colors.surfaceElevated },
  loadErrorText: { flex: 1, color: Colors.error, fontSize: Typography.caption },
  realtimeNotice: { minHeight: 36, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: Colors.surfaceSubtle, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  realtimeNoticeText: { flex: 1, color: Colors.textMuted, fontSize: Typography.caption },
  retryText: { color: Colors.primary, fontSize: Typography.caption, fontWeight: Typography.bold },
  membersOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  membersCard: { width: '100%', maxWidth: 420, maxHeight: '75%', padding: 18, borderRadius: BorderRadius.lg, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  membersHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  membersTitle: { color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: Typography.bold },
  membersClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  memberRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  memberName: { color: Colors.textPrimary, fontSize: Typography.body, fontWeight: Typography.medium },
  menuAction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  reactionPicker: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  reactionButton: { padding: 8 },
  reactionEmoji: { fontSize: 22 },
  reactionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  reactionChip: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 9, backgroundColor: Colors.surfaceHighlight, color: Colors.textSecondary, fontSize: 11 },
  reactionChipActive: { borderWidth: 1, borderColor: Colors.primary },
  messageFlags: { alignSelf: 'flex-end', color: Colors.textMuted, fontSize: 11, marginTop: 3 },
  editedLabel: { alignSelf: 'flex-end', fontSize: 11, marginTop: 2 },
  editMessageInput: { minHeight: 90, maxHeight: 180, marginTop: 12, padding: 12, color: Colors.textPrimary, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, textAlignVertical: 'top' },
  editActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 8, gap: 8 },
  editSave: { borderRadius: BorderRadius.md, backgroundColor: Colors.primary },
  editSaveText: { color: Colors.textOnPrimary, fontWeight: Typography.bold },
  scrollBottom: { alignSelf: 'flex-end', marginRight: 16, marginBottom: 6, width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.surfaceElevated, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 7,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    padding: 6,
    marginRight: 6,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 10,
  },
  membersButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerName: {
    fontSize: Typography.headline,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Typography.caption,
    color: Colors.textMuted,
    marginTop: 1,
  },
  messagesContainer: {
    padding: 16,
    paddingBottom: 10,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  messageList: { flex: 1 },
  loadOlder: { alignSelf: 'center', minHeight: 42, justifyContent: 'center', paddingHorizontal: 12 },
  introduction: { alignSelf: 'center', maxWidth: 360, textAlign: 'center', color: Colors.textMuted, fontSize: Typography.footnote, marginBottom: 12 },
  emptyThread: { alignSelf: 'center', color: Colors.textMuted, fontSize: Typography.footnote, marginTop: 20 },
  dateSeparator: { alignSelf: 'center', marginVertical: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full, overflow: 'hidden', color: Colors.textMuted, backgroundColor: Colors.surfaceHighlight, fontSize: 11 },
  bubbleWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 9,
  },
  bubbleGrouped: { marginTop: -6 },
  bubbleWrapperLeft: {
    justifyContent: 'flex-start',
  },
  bubbleWrapperRight: {
    justifyContent: 'flex-end',
  },
  msgAvatar: {
    marginRight: 8,
    marginBottom: 2,
  },
  avatarSpacer: { width: 36 },
  bubble: {
    minWidth: 0,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: BorderRadius.lg,
  },
  bubbleLeft: {
    backgroundColor: Colors.surfaceElevated,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bubbleRight: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  bubblePending: { opacity: 0.7 },
  senderLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
    marginBottom: 4,
  },
  messageText: {
    fontSize: Typography.body,
    lineHeight: 20,
  },
  messageTextLeft: {
    color: Colors.textPrimary,
  },
  messageTextRight: {
    color: '#FFFFFF',
  },
  timestampText: {
    fontSize: 11,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  timestampLeft: {
    color: Colors.textMuted,
  },
  timestampRight: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  composerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  composerInput: {
    flex: 1,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: Colors.textPrimary,
    fontSize: Typography.body,
    minHeight: 42,
    maxHeight: 112,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  sendBtnActive: {
    backgroundColor: Colors.primary,
  },
});
