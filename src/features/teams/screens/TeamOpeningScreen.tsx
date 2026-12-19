import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { v2FeedRepository } from '@/services/v2/content/v2FeedRepository';
import { v2TeamOpeningRepository } from '@/services/v2/content/v2TeamOpeningRepository';
import { V2_TEAM_OPENING_DATABASE_WRITES_APPROVED } from '@/services/v2/core/v2WriteAuthority';
import { requireSupabase } from '@/services/shared/supabase';
import { DetailPageSkeleton } from '@/components/ui/Skeleton';
import { appAlert } from '@/utils/appAlert';

type Opening = { id: string; author_id: string; visibility: 'public' | 'private'; event_name: string; role_title: string; description: string; skills_needed: string[] | null; openings: number; status: string; created_at: string };

export default function TeamOpeningDetailsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [opening, setOpening] = useState<Opening | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editError, setEditError] = useState('');
  const [eventName, setEventName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [description, setDescription] = useState('');
  const [skills, setSkills] = useState('');
  const [positions, setPositions] = useState('1');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [item, auth] = await Promise.all([v2FeedRepository.detail(id), requireSupabase().auth.getUser()]);
        if (!active) return;
        if (auth.error) throw auth.error;
        setOwnerId(auth.data.user?.id || null);
        if (!item || item.content.content_type !== 'team_opening' || !item.teamOpening) setError('This team role is unavailable.');
        else setOpening({ id: item.content.id, author_id: item.content.author_id, visibility: item.content.visibility === 'private' ? 'private' : 'public', event_name: item.teamOpening.event_name, role_title: item.teamOpening.role_title, description: item.content.description, skills_needed: item.skills, openings: item.teamOpening.positions_available, status: item.teamOpening.opening_status, created_at: item.content.created_at });
      } catch {
        if (active) setError('This team role could not be loaded.');
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [id, reload]);
  const startEdit = () => {
    if (!opening) return;
    setEventName(opening.event_name); setRoleTitle(opening.role_title); setDescription(opening.description);
    setSkills((opening.skills_needed || []).join(', ')); setPositions(String(opening.openings)); setVisibility(opening.visibility);
    setEditError(''); setEditOpen(true);
  };
  const saveEdit = async () => {
    if (!opening || busy) return;
    setBusy(true); setEditError('');
    try {
      await v2TeamOpeningRepository.update(opening.id, { eventName, roleTitle, description, skillsNeeded: skills.split(',').map((skill) => skill.trim()).filter(Boolean), openings: Number(positions), visibility });
      setEditOpen(false); setReload((value) => value + 1);
    } catch (cause) { setEditError(cause instanceof Error ? cause.message : 'Could not update this role.'); }
    finally { setBusy(false); }
  };
  const closeOpening = () => {
    if (!opening || busy) return;
    appAlert('Close teammate role?', 'This stops new applications to this opening.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Close role', style: 'destructive', onPress: async () => {
        setBusy(true);
        try { await v2TeamOpeningRepository.close(opening.id); setReload((value) => value + 1); }
        catch (cause) { appAlert('Could not close role', cause instanceof Error ? cause.message : 'Please try again.'); }
        finally { setBusy(false); }
      } },
    ]);
  };
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.top}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={21} color={Colors.textPrimary}/></Pressable><Text style={styles.brand}>STUDOS</Text></View>
    {loading ? <DetailPageSkeleton showHeader={false} /> : error ? <View style={styles.body}><Text style={styles.title}>Role unavailable</Text><Text style={styles.copy}>{error}</Text></View> : opening ? <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.eyebrow}>{opening.event_name || 'Team role'}{opening.status ? ` · ${opening.status}` : ''}</Text>
      <Text style={styles.title}>{opening.role_title}</Text>
      {opening.description ? <Text style={styles.copy}>{opening.description}</Text> : null}
      <Text style={styles.meta}>{opening.openings} {opening.openings === 1 ? 'opening' : 'openings'} · Posted {new Date(opening.created_at).toLocaleDateString()}</Text>
      {opening.skills_needed?.length ? <><Text style={styles.heading}>Skills</Text><View style={styles.skills}>{opening.skills_needed.map((skill) => <Text key={skill} style={styles.skill}>{skill}</Text>)}</View></> : null}
      {V2_TEAM_OPENING_DATABASE_WRITES_APPROVED && ownerId === opening.author_id && opening.status === 'open' ? <View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy} onPress={startEdit} style={styles.action}><Text style={styles.actionText}>Edit role</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={closeOpening} style={styles.action}><Text style={styles.actionText}>Close role</Text></Pressable></View> : null}
    </ScrollView> : null}
    <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => { if (!busy) setEditOpen(false); }}><View style={styles.overlay}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modal}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
      <Text style={styles.title}>Edit teammate role</Text>
      <TextInput accessibilityLabel="Team or project name" value={eventName} onChangeText={setEventName} maxLength={120} placeholder="Team or project name" placeholderTextColor={Colors.textMuted} style={styles.input}/>
      <TextInput accessibilityLabel="Role title" value={roleTitle} onChangeText={setRoleTitle} maxLength={120} placeholder="Role title" placeholderTextColor={Colors.textMuted} style={styles.input}/>
      <TextInput accessibilityLabel="Role description" value={description} onChangeText={setDescription} maxLength={2000} multiline placeholder="Describe the role" placeholderTextColor={Colors.textMuted} style={[styles.input, styles.textarea]}/>
      <TextInput accessibilityLabel="Required skills" value={skills} onChangeText={setSkills} placeholder="Skills, separated by commas" placeholderTextColor={Colors.textMuted} style={styles.input}/>
      <TextInput accessibilityLabel="Number of openings" value={positions} onChangeText={setPositions} keyboardType="number-pad" placeholder="Number of openings" placeholderTextColor={Colors.textMuted} style={styles.input}/>
      <View style={styles.actions}><Pressable accessibilityRole="button" accessibilityState={{ selected: visibility === 'public' }} onPress={() => setVisibility('public')} style={styles.action}><Text style={styles.actionText}>Public</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ selected: visibility === 'private' }} onPress={() => setVisibility('private')} style={styles.action}><Text style={styles.actionText}>Private</Text></Pressable></View>
      {editError ? <Text accessibilityRole="alert" style={styles.error}>{editError}</Text> : null}
      <View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy} onPress={() => setEditOpen(false)} style={styles.action}><Text style={styles.actionText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => void saveEdit()} style={styles.action}><Text style={styles.actionText}>{busy ? 'Saving…' : 'Save changes'}</Text></Pressable></View>
    </ScrollView></KeyboardAvoidingView></View></Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: Colors.background }, top: { minHeight: 48, paddingHorizontal: Spacing.screenPadding, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: Colors.border }, back: { minWidth: 44, minHeight: 44, justifyContent: 'center' }, brand: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.bold, letterSpacing: 1.1 }, body: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.screenPadding, gap: 12 }, eyebrow: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, title: { color: Colors.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: Typography.bold }, copy: { color: Colors.textSecondary, fontSize: 14, lineHeight: 22 }, meta: { color: Colors.textMuted, fontSize: 12 }, heading: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold, marginTop: 8 }, skills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, skill: { color: Colors.textSecondary, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 6, fontSize: 11 }, actions: { flexDirection: 'row', gap: 10, marginTop: 12 }, action: { minHeight: 44, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12 }, actionText: { color: Colors.primary, fontSize: 13, fontWeight: Typography.semiBold }, overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, modal: { width: '100%', maxWidth: 720, maxHeight: '88%', alignSelf: 'center', borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: Colors.surface, padding: 20 }, form: { gap: 12, paddingBottom: 24 }, input: { minHeight: 44, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, color: Colors.textPrimary, paddingHorizontal: 12 }, textarea: { minHeight: 90, textAlignVertical: 'top', paddingTop: 10 }, error: { color: Colors.error, fontSize: 13 } });
