import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatMessage } from '@/types/index';
import { Colors } from '@/constants/theme';
import { ChatThreadSkeleton } from '@/components/ui/Skeleton';
import { sharedContentService } from '@/services/sharedContentService';
import { requireSupabase, supabaseConfigured } from '@/services/shared/supabase';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { appAlert } from '@/utils/appAlert';

export default function ChatRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [messages, setMessages] = useState<ChatMessage[]>([]); const [title, setTitle] = useState('Student room'); const [text, setText] = useState(''); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [realtimeError, setRealtimeError] = useState('');
  const refresh = useCallback(async () => { const room = await (v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>).from('chat_rooms').select('title').eq('id', id).single(); if (room.error) throw room.error; setTitle(room.data.title); setMessages(await sharedContentService.roomMessages(id)); }, [id]);
  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void Promise.resolve().then(refresh).then(() => {
      if (!active) return;
      unsubscribe = sharedContentService.subscribeRoomMessages(id, () => {
        void refresh().catch((cause) => { if (active) setRealtimeError(cause instanceof Error ? cause.message : 'Could not refresh room messages.'); });
      }, (status) => {
        if (!active) return;
        setRealtimeError(status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED'
          ? 'Live updates are unavailable. Reopen this room to check for new messages.'
          : '');
      });
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load this room.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; unsubscribe?.(); };
  }, [id, refresh]);
  const send = async () => { if (!text.trim() || busy) return; setBusy(true); try { await sharedContentService.sendRoomMessage(id, text.trim()); setText(''); await refresh(); } catch (cause) { appAlert('Message failed', cause instanceof Error ? cause.message : 'Try again.'); } finally { setBusy(false); } };
  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}><View style={styles.header}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to messages" onPress={() => safeBack('/messages')} style={styles.back}><Ionicons name="arrow-back" size={21} color={Colors.textPrimary} /></TouchableOpacity><Text style={styles.title} numberOfLines={1}>{title}</Text><View style={styles.back}/></View>{!supabaseConfigured ? <Text style={styles.error}>Chat rooms require a Supabase connection.</Text> : loading ? <View style={{ flex: 1 }}><ChatThreadSkeleton count={6} /></View> : error ? <Text style={styles.error}>{error}</Text> : <KeyboardAvoidingView style={styles.chatShell} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{realtimeError ? <Text accessibilityRole="alert" style={styles.error}>{realtimeError}</Text> : null}<FlatList data={messages} keyExtractor={(item) => item.id} contentContainerStyle={styles.list} ListEmptyComponent={<Text style={styles.empty}>Start the conversation.</Text>} renderItem={({ item }) => <View style={[styles.bubble, item.isCurrentUser && styles.mine]}>{item.isCurrentUser ? <Text style={styles.sender}>You</Text> : <TouchableOpacity accessibilityRole="link" accessibilityLabel={`View ${item.senderName}'s profile`} onPress={() => router.push(`/student/real/${item.senderId}` as never)}><Text style={styles.sender}>{item.senderName}</Text>{item.senderUsername?<Text style={{color:Colors.textMuted,fontSize:10}}>@{item.senderUsername}</Text>:null}</TouchableOpacity>}<Text style={styles.message}>{item.text}</Text></View>}/><View style={styles.composer}><TextInput value={text} onChangeText={setText} placeholder="Message the room…" placeholderTextColor={Colors.textSubtle} style={styles.input}/><TouchableOpacity accessibilityRole="button" accessibilityLabel="Send message" onPress={send} disabled={busy || !text.trim()} style={styles.send}><Text style={styles.sendText}>{busy ? '…' : 'Send'}</Text></TouchableOpacity></View></KeyboardAvoidingView>}</SafeAreaView>;
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: Colors.background }, chatShell: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }, header: { width: '100%', maxWidth: 760, alignSelf: 'center', minHeight: 56, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: Colors.divider }, back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, color: Colors.textPrimary, fontSize: 17, fontWeight: '800', textAlign: 'center', paddingHorizontal: 8 }, list: { padding: 16, flexGrow: 1, gap: 8 }, empty: { color: Colors.textMuted, textAlign: 'center', marginTop: 30 }, bubble: { alignSelf: 'flex-start', backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: 12, padding: 11, maxWidth: '85%' }, mine: { alignSelf: 'flex-end', backgroundColor: Colors.primarySubtle, borderColor: Colors.primaryBorder }, sender: { color: Colors.textPrimary, fontWeight: '700', fontSize: 11, marginBottom: 3 }, message: { color: Colors.textSecondary, lineHeight: 20 }, composer: { flexDirection: 'row', padding: 12, gap: 8, borderTopColor: Colors.divider, borderTopWidth: 1 }, input: { flex: 1, minHeight: 44, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary, borderRadius: 10, paddingHorizontal: 12 }, send: { minWidth: 64, borderRadius: 10, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' }, sendText: { color: Colors.textOnPrimary, fontWeight: '700' }, error: { color: Colors.error, margin: 20 } });
