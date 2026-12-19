import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchField } from '@/components/ui/SearchField';
import { Colors, Typography } from '@/constants/theme';
import { Avatar } from '@/components/ui/Avatar';
import type { ChatConversation } from '@/types/index';
import type { InboxFilter } from '@/services/shared/messaging/inboxFilters';

const contentWidth = { width: '100%' as const, maxWidth: 760, alignSelf: 'center' as const };

export function MessagingHeader({ onBack, onNewMessage, newMessageAvailable }: { onBack: () => void; onNewMessage: () => void; newMessageAvailable: boolean }) {
  return (
    <View style={[styles.header, contentWidth]}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.backButton}>
        <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
      </TouchableOpacity>
      <Text style={styles.title}>Messages</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={newMessageAvailable ? 'Start a new conversation' : 'New messages unavailable'} disabled={!newMessageAvailable} onPress={onNewMessage} style={[styles.newMessageButton, !newMessageAvailable && styles.disabledButton]}>
        <Ionicons name="create-outline" size={18} color={newMessageAvailable ? Colors.textOnPrimary : Colors.textMuted} />
        <Text style={[styles.newMessageText, !newMessageAvailable && styles.disabledButtonText]}>{newMessageAvailable ? 'New message' : 'Unavailable'}</Text>
      </TouchableOpacity>
    </View>
  );
}

export function ConversationSearch({ value, onChangeText }: { value: string; onChangeText: (value: string) => void }) {
  return (
    <View style={[styles.searchWrapper, contentWidth]}>
      <SearchField accessibilityLabel="Search conversations" placeholder="Search conversations..." value={value} onChangeText={onChangeText} />
    </View>
  );
}

const filters: { key: InboxFilter; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'unread', label: 'Unread' }, { key: 'direct', label: 'Direct' }, { key: 'groups', label: 'Groups' }, { key: 'requests', label: 'Requests' },
];

export function MessageFilters({ selected, onSelect, pendingCount }: { selected: InboxFilter; onSelect: (filter: InboxFilter) => void; pendingCount: number }) {
  return (
    <View style={[styles.filtersOuter, contentWidth]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersRow}>
        {filters.map(({ key, label }) => {
          const active = selected === key;
          return (
            <TouchableOpacity key={key} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onSelect(key)} style={[styles.filterPill, active && styles.filterPillActive]}>
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{label}</Text>
              {key === 'requests' && pendingCount > 0 ? <Text style={[styles.pendingCount, active && styles.pendingCountActive]}>{pendingCount}</Text> : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function RequestSubFilters({ selected, onSelect }: { selected: 'received' | 'sent'; onSelect: (value: 'received' | 'sent') => void }) {
  return (
    <View style={[styles.requestTabs, contentWidth]} accessibilityRole="tablist">
      {(['received', 'sent'] as const).map((side) => (
        <TouchableOpacity key={side} accessibilityRole="tab" accessibilityState={{ selected: selected === side }} onPress={() => onSelect(side)} style={[styles.requestTab, selected === side && styles.requestTabActive]}>
          <Text style={[styles.requestTabText, selected === side && styles.requestTabTextActive]}>{side === 'received' ? 'Received' : 'Sent'}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function formatConversationTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function ConversationRow({ conversation, onPress, onOpenProfile }: { conversation: ChatConversation; onPress: () => void; onOpenProfile: (id: string) => void }) {
  const isGroup = conversation.type === 'team';
  const unreadCount = conversation.unreadCount;
  const peerId = !isGroup ? conversation.peerId : undefined;
  const openProfile = () => { if (peerId) onOpenProfile(peerId); };
  return (
    <View style={styles.conversationItem}>
      <TouchableOpacity accessibilityRole={peerId ? 'link' : 'button'} accessibilityLabel={peerId ? `View ${conversation.name}'s profile` : `Open ${conversation.name}`} activeOpacity={0.72} onPress={peerId ? openProfile : onPress}>
        <Avatar uri={conversation.avatar} name={conversation.name} size={46} />
      </TouchableOpacity>
      <View style={styles.convDetails}>
        <View style={styles.nameLine}>
          {isGroup ? <Ionicons name="people-outline" size={14} color={Colors.textMuted} /> : null}
          <TouchableOpacity accessibilityRole={peerId ? 'link' : 'button'} accessibilityLabel={peerId ? `View ${conversation.name}'s profile` : `Open ${conversation.name}`} onPress={peerId ? openProfile : onPress}>
            <Text style={[styles.convName, (unreadCount ?? 0) > 0 && styles.unreadName]} numberOfLines={1}>{conversation.name}</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open ${conversation.name}`} onPress={onPress}>
          <Text style={[styles.lastMessage, (unreadCount ?? 0) > 0 && styles.unreadPreview]} numberOfLines={1}>{conversation.lastMessage || (isGroup ? 'Team conversation' : 'Start the conversation')}</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open ${conversation.name}`} style={styles.convMeta} onPress={onPress}>
        <Text style={[styles.convTime, (unreadCount ?? 0) > 0 && styles.unreadTime]}>{formatConversationTime(conversation.lastMessageTime)}</Text>
        {unreadCount !== undefined && unreadCount > 0 ? <Text accessibilityLabel={`${unreadCount} unread messages`} style={styles.unreadBadge}>{unreadCount > 99 ? '99+' : unreadCount}</Text> : null}
      </TouchableOpacity>
    </View>
  );
}

export function ConversationList({ conversations, onOpen, onOpenProfile }: { conversations: ChatConversation[]; onOpen: (id: string) => void; onOpenProfile: (id: string) => void }) {
  return <ScrollView style={styles.scrollViewport} contentContainerStyle={[styles.listContainer, contentWidth]} keyboardShouldPersistTaps="handled">{conversations.map((conversation) => <ConversationRow key={conversation.id} conversation={conversation} onPress={() => onOpen(conversation.id)} onOpenProfile={onOpenProfile} />)}</ScrollView>;
}

export function MessageEmptyState({ icon, title, description, actionLabel, onAction, actionKind = 'primary' }: { icon: keyof typeof Ionicons.glyphMap; title: string; description: string; actionLabel?: string; onAction?: () => void; actionKind?: 'primary' | 'subtle' }) {
  return (
    <View style={styles.emptyArea}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={22} color={Colors.textMuted} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
      {actionLabel && onAction ? <TouchableOpacity accessibilityRole="button" onPress={onAction} style={[styles.emptyAction, actionKind === 'subtle' && styles.emptyActionSubtle]}><Text style={[styles.emptyActionText, actionKind === 'subtle' && styles.emptyActionTextSubtle]}>{actionLabel}</Text></TouchableOpacity> : null}
    </View>
  );
}

export function MessageSkeleton({ count = 5 }: { count?: number }) {
  return <View style={[styles.skeletonList, contentWidth]} accessibilityLabel="Loading conversations">{Array.from({ length: count }, (_, index) => <View key={index} style={styles.skeletonRow}><View style={styles.skeletonAvatar} /><View style={styles.skeletonCopy}><View style={styles.skeletonName} /><View style={styles.skeletonPreview} /></View><View style={styles.skeletonTime} /></View>)}</View>;
}

export function MessageLoadError({ title, description, onRetry }: { title: string; description: string; onRetry: () => void }) {
  return <MessageEmptyState icon="cloud-offline-outline" title={title} description={description} actionLabel="Retry" onAction={onRetry} actionKind="subtle" />;
}

export function InlineRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onRetry} style={styles.inlineRetry}><Ionicons name="alert-circle-outline" size={16} color={Colors.warning} /><Text style={styles.inlineRetryText} numberOfLines={2}>{message}</Text><Text style={styles.inlineRetryAction}>Retry</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: 'transparent' },
  title: { flex: 1, color: Colors.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: Typography.semiBold },
  newMessageButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.primary },
  newMessageText: { color: Colors.textOnPrimary, fontSize: Typography.caption, fontWeight: Typography.bold },
  disabledButton: { backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, disabledButtonText: { color: Colors.textMuted },
  searchWrapper: { paddingHorizontal: 20, marginBottom: 10 },
  filtersOuter: { marginBottom: 8 }, filtersRow: { paddingHorizontal: 20, gap: 8, alignItems: 'center' },
  filterPill: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  filterPillActive: { backgroundColor: Colors.white, borderColor: Colors.white }, filterText: { color: Colors.textSecondary, fontSize: Typography.caption, fontWeight: Typography.semiBold }, filterTextActive: { color: Colors.textOnWhite, fontWeight: '700' },
  pendingCount: { minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, textAlign: 'center', overflow: 'hidden', backgroundColor: Colors.primarySubtle, color: Colors.primary, fontSize: 11, lineHeight: 18, fontWeight: Typography.bold }, pendingCountActive: { backgroundColor: 'rgba(0, 0, 0, 0.12)', color: Colors.textOnWhite },
  requestTabs: { flexDirection: 'row', alignSelf: 'center', gap: 22, minHeight: 44, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border, marginBottom: 4 }, requestTab: { minHeight: 44, minWidth: 72, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' }, requestTabActive: { borderBottomColor: Colors.primary }, requestTabText: { color: Colors.textMuted, fontSize: Typography.caption, fontWeight: Typography.medium }, requestTabTextActive: { color: Colors.textPrimary, fontWeight: Typography.semiBold },
  scrollViewport: { flex: 1 }, listContainer: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24 }, conversationItem: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border }, convDetails: { flex: 1, minWidth: 0, gap: 4 }, nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 }, convName: { flexShrink: 1, color: Colors.textPrimary, fontSize: Typography.body, fontWeight: Typography.semiBold }, unreadName: { fontWeight: Typography.bold }, lastMessage: { color: Colors.textMuted, fontSize: Typography.footnote }, unreadPreview: { color: Colors.textSecondary, fontWeight: Typography.medium }, convMeta: { minWidth: 52, alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'center', gap: 6 }, convTime: { color: Colors.textSubtle, fontSize: 11 }, unreadTime: { color: Colors.primary, fontWeight: Typography.semiBold }, unreadBadge: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', color: Colors.textOnPrimary, backgroundColor: Colors.primary, fontSize: 11, fontWeight: Typography.bold },
  emptyArea: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 30 }, emptyIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Colors.surfaceElevated, marginBottom: 15 }, emptyTitle: { color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: Typography.semiBold, textAlign: 'center' }, emptyDescription: { maxWidth: 320, marginTop: 6, color: Colors.textMuted, fontSize: Typography.footnote, lineHeight: 21, textAlign: 'center' }, emptyAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 17, paddingHorizontal: 16, borderRadius: 10, backgroundColor: Colors.primary }, emptyActionText: { color: Colors.textOnPrimary, fontSize: Typography.caption, fontWeight: Typography.bold }, emptyActionSubtle: { borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated }, emptyActionTextSubtle: { color: Colors.textSecondary },
  skeletonList: { flex: 1, paddingHorizontal: 20 }, skeletonRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border }, skeletonAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: Colors.skeleton }, skeletonCopy: { flex: 1, gap: 9 }, skeletonName: { width: '42%', height: 13, borderRadius: 6, backgroundColor: Colors.skeleton }, skeletonPreview: { width: '74%', height: 11, borderRadius: 6, backgroundColor: Colors.skeleton }, skeletonTime: { width: 42, height: 11, borderRadius: 6, backgroundColor: Colors.skeleton },
  inlineRetry: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 9 }, inlineRetryText: { flex: 1, color: Colors.textMuted, fontSize: Typography.caption }, inlineRetryAction: { color: Colors.primary, fontSize: Typography.caption, fontWeight: Typography.semiBold },
});
