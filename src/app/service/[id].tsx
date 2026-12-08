import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../components/ui/Avatar';
import type { StudentService } from '../../services/homeDiscoveryData';
import { studentServicesService } from '../../services/studentServicesService';
import { subscribeSavedContentChanges } from '../../services/savedContentEvents';
import { requireSupabase } from '../../services/supabase';
import { Colors } from '../../constants/theme';
import { formatInstitutionName } from '../../utils/institutionDisplay';

export default function StudentServiceDetailsScreen() {
  const { id: routeId } = useLocalSearchParams<{ id: string | string[] }>();
  const id = Array.isArray(routeId) ? routeId[0] : routeId;
  const [item, setItem] = useState<StudentService | null>(null);
  const [saved, setSaved] = useState(false);
  const [owner, setOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const [service, isSaved, auth] = await Promise.all([
      studentServicesService.getById(String(id)),
      studentServicesService.savedState(String(id)),
      requireSupabase().auth.getUser(),
    ]);
    setItem(service);
    setSaved(isSaved);
    setOwner(Boolean(auth.data.user && service?.provider.id === auth.data.user.id));
  }, [id]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { void load().catch((cause) => Alert.alert('Could not load service', cause instanceof Error ? cause.message : 'Please try again.')).finally(() => { if (active) setLoading(false); }); }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [load]);
  useEffect(() => subscribeSavedContentChanges((change) => { if (change.kind === 'service' && change.id === id) setSaved(change.saved); }), [id]);

  const toggleSave = async () => {
    if (!item || busy) return;
    setBusy(true);
    try { setSaved(await studentServicesService.toggleSaved(item.id)); }
    catch (cause) { Alert.alert('Could not save service', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };

  const contact = async () => {
    if (!item || busy || owner) return;
    setBusy(true);
    try {
      const { data: { user }, error } = await requireSupabase().auth.getUser();
      if (error) throw error;
      if (!user) throw new Error('Sign in to contact this provider.');
      if (user.id === item.provider.id) throw new Error('You cannot message yourself.');
      router.push({ pathname: '/messages', params: { recipient: item.provider.id, intro: `Hi, I’m interested in your service: ${item.title}.` } });
    } catch (cause) { Alert.alert('Could not contact provider', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };

  const edit = () => router.push({ pathname: '/(tabs)/swipe', params: { section: 'services', editServiceId: item?.id } } as never);
  const remove = () => Alert.alert('Delete service?', 'This removes your service from Connect.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      try { await studentServicesService.remove(String(id)); router.back(); }
      catch (cause) { Alert.alert('Could not delete service', cause instanceof Error ? cause.message : 'Please try again.'); }
    } },
  ]);
  const manage = () => Alert.alert('Manage service', undefined, [
    { text: 'Edit service', onPress: edit },
    { text: 'Delete service', style: 'destructive', onPress: remove },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const providerMeta = item ? [formatInstitutionName(item.provider.college || ''), item.provider.degree, item.provider.branch, item.provider.studyYear ? `Year ${item.provider.studyYear}` : ''].filter(Boolean).join(' · ') : '';

  return <SafeAreaView style={styles.safe}>
    <Stack.Screen options={{ title: 'Service details' }} />
    <ScrollView contentContainerStyle={styles.content}>
      {loading ? <ActivityIndicator color={Colors.primary}/> : !item ? <Text style={styles.muted}>This service is unavailable.</Text> : <>
        <View style={styles.provider}>
          <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.provider.name}'s profile`} onPress={() => router.push(`/student/real/${item.provider.id}` as never)} style={styles.providerButton}>
            <Avatar uri={item.provider.avatar} name={item.provider.name} size={44}/>
            <View style={styles.providerCopy}><Text style={styles.providerName} numberOfLines={1}>{item.provider.name}</Text>{providerMeta ? <Text style={styles.muted} numberOfLines={2}>{providerMeta}</Text> : null}</View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Service options" onPress={manage} disabled={!owner} style={styles.iconButton}>
            {owner ? <Ionicons name="ellipsis-vertical" size={19} color={Colors.textMuted}/> : null}
          </Pressable>
        </View>
        {item.category ? <Text style={styles.category}>{item.category}</Text> : null}
        <Text style={styles.title}>{item.title}</Text>
        {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
        {item.startingPrice != null ? <View style={styles.price}><Ionicons name="pricetag-outline" size={16} color={Colors.primary}/><Text style={styles.priceText}>Starting at ₹{item.startingPrice.toLocaleString('en-IN')}</Text></View> : null}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: saved, disabled: busy }} disabled={busy} onPress={() => void toggleSave()} style={styles.secondaryAction}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={17} color={saved ? Colors.primary : Colors.textPrimary}/><Text style={styles.secondaryText}>{saved ? 'Saved' : 'Save'}</Text></Pressable>
          {owner ? <Pressable accessibilityRole="button" disabled={busy} onPress={edit} style={styles.primaryAction}><Ionicons name="create-outline" size={17} color={Colors.textOnPrimary}/><Text style={styles.primaryText}>Edit Service</Text></Pressable> : <Pressable accessibilityRole="button" disabled={busy} onPress={() => void contact()} style={styles.primaryAction}><Ionicons name="chatbubble-outline" size={17} color={Colors.textOnPrimary}/><Text style={styles.primaryText}>{busy ? 'Opening…' : 'Contact Student'}</Text></Pressable>}
        </View>
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, gap: 13 },
  provider: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 13, backgroundColor: Colors.surface },
  providerButton: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  providerCopy: { flex: 1, minWidth: 0 },
  providerName: { color: Colors.textPrimary, fontSize: 14, fontWeight: '700' },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  muted: { color: Colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 2 },
  category: { alignSelf: 'flex-start', color: Colors.primary, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: .5 },
  title: { color: Colors.textPrimary, fontSize: 22, lineHeight: 28, fontWeight: '800' },
  description: { color: Colors.textSecondary, fontSize: 14, lineHeight: 21 },
  price: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  priceText: { color: Colors.textPrimary, fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 4 },
  secondaryAction: { minHeight: 44, minWidth: 90, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 11, backgroundColor: Colors.surface },
  secondaryText: { color: Colors.textPrimary, fontSize: 12, fontWeight: '600' },
  primaryAction: { flex: 1, minWidth: 170, minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 11, backgroundColor: Colors.primary },
  primaryText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: '700' },
});
