import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { v2FeedRepository } from '../../services/v2/content/v2FeedRepository';

type Opening = { id: string; event_name: string; role_title: string; description: string; skills_needed: string[] | null; openings: number; status: string; created_at: string };

export default function TeamOpeningDetailsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [opening, setOpening] = useState<Opening | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const item = await v2FeedRepository.detail(id);
        if (!active) return;
        if (!item || item.content.content_type !== 'team_opening' || !item.teamOpening) setError('This team role is unavailable.');
        else setOpening({ id: item.content.id, event_name: item.teamOpening.event_name, role_title: item.teamOpening.role_title, description: item.content.description, skills_needed: item.skills, openings: item.teamOpening.positions_available, status: item.teamOpening.opening_status, created_at: item.content.created_at });
      } catch {
        if (active) setError('This team role could not be loaded.');
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [id]);
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.top}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={21} color={Colors.textPrimary}/></Pressable><Text style={styles.brand}>STUDOS</Text></View>
    {loading ? <ActivityIndicator color={Colors.primary} style={{ marginTop: 35 }}/> : error ? <View style={styles.body}><Text style={styles.title}>Role unavailable</Text><Text style={styles.copy}>{error}</Text></View> : opening ? <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.eyebrow}>{opening.event_name || 'Team role'}{opening.status ? ` · ${opening.status}` : ''}</Text>
      <Text style={styles.title}>{opening.role_title}</Text>
      {opening.description ? <Text style={styles.copy}>{opening.description}</Text> : null}
      <Text style={styles.meta}>{opening.openings} {opening.openings === 1 ? 'opening' : 'openings'} · Posted {new Date(opening.created_at).toLocaleDateString()}</Text>
      {opening.skills_needed?.length ? <><Text style={styles.heading}>Skills</Text><View style={styles.skills}>{opening.skills_needed.map((skill) => <Text key={skill} style={styles.skill}>{skill}</Text>)}</View></> : null}
    </ScrollView> : null}
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: Colors.background }, top: { minHeight: 48, paddingHorizontal: Spacing.screenPadding, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: Colors.border }, back: { minWidth: 44, minHeight: 44, justifyContent: 'center' }, brand: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.bold, letterSpacing: 1.1 }, body: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.screenPadding, gap: 12 }, eyebrow: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, title: { color: Colors.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: Typography.bold }, copy: { color: Colors.textSecondary, fontSize: 14, lineHeight: 22 }, meta: { color: Colors.textMuted, fontSize: 12 }, heading: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold, marginTop: 8 }, skills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, skill: { color: Colors.textSecondary, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 6, fontSize: 11 } });
