import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatMessage } from '@/types/index';
import { sharedContentService } from '@/services/sharedContentService';
import { requireSupabase, supabaseConfigured } from '@/services/shared/supabase';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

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
  const send = async () => { if (!text.trim() || busy) return; setBusy(true); try { await sharedContentService.sendRoomMessage(id, text.trim()); setText(''); await refresh(); } catch (cause) { Alert.alert('Message failed', cause instanceof Error ? cause.message : 'Try again.'); } finally { setBusy(false); } };
  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}><View style={styles.header}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to messages" onPress={() => safeBack('/messages')} style={styles.back}><Ionicons name="arrow-back" size={21} color="#F2F4F8" /></TouchableOpacity><Text style={styles.title} numberOfLines={1}>{title}</Text><View style={styles.back}/></View>{!supabaseConfigured ? <Text style={styles.error}>Chat rooms require a Supabase connection.</Text> : loading ? <ActivityIndicator color="#FF3B30" style={{ flex: 1 }}/> : error ? <Text style={styles.error}>{error}</Text> : <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{realtimeError ? <Text accessibilityRole="alert" style={styles.error}>{realtimeError}</Text> : null}<FlatList data={messages} keyExtractor={(item) => item.id} contentContainerStyle={styles.list} ListEmptyComponent={<Text style={styles.empty}>Start the conversation.</Text>} renderItem={({ item }) => <View style={[styles.bubble, item.isCurrentUser && styles.mine]}>{item.isCurrentUser ? <Text style={styles.sender}>You</Text> : <TouchableOpacity accessibilityRole="link" accessibilityLabel={`View ${item.senderName}'s profile`} onPress={() => router.push(`/student/real/${item.senderId}` as never)}><Text style={styles.sender}>{item.senderName}</Text></TouchableOpacity>}<Text style={styles.message}>{item.text}</Text></View>}/><View style={styles.composer}><TextInput value={text} onChangeText={setText} placeholder="Message the room…" placeholderTextColor="#808899" style={styles.input}/><TouchableOpacity accessibilityRole="button" accessibilityLabel="Send message" onPress={send} disabled={busy || !text.trim()} style={styles.send}><Text style={styles.sendText}>{busy ? '…' : 'Send'}</Text></TouchableOpacity></View></KeyboardAvoidingView>}</SafeAreaView>;
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#090B0F' }, header: { minHeight: 56, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#252C3D' }, back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, color: '#FFF', fontSize: 18, fontWeight: '800', textAlign: 'center', paddingHorizontal: 8 }, list: { padding: 16, flexGrow: 1, gap: 8 }, empty: { color: '#9EA6B5', textAlign: 'center', marginTop: 30 }, bubble: { alignSelf: 'flex-start', backgroundColor: '#171C29', borderRadius: 12, padding: 11, maxWidth: '85%' }, mine: { alignSelf: 'flex-end', backgroundColor: '#45211F' }, sender: { color: '#FF8C86', fontWeight: '700', fontSize: 11, marginBottom: 3 }, message: { color: '#F2F4F8', lineHeight: 20 }, composer: { flexDirection: 'row', padding: 12, gap: 8, borderTopColor: '#252C3D', borderTopWidth: 1 }, input: { flex: 1, minHeight: 44, backgroundColor: '#121624', color: '#FFF', borderRadius: 10, paddingHorizontal: 12 }, send: { minWidth: 60, borderRadius: 10, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center' }, sendText: { color: '#FFF', fontWeight: '700' }, error: { color: '#FF8C86', margin: 20 } });
