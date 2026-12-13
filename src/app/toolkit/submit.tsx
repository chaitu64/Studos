import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header } from '../../components/navigation/Header';
import { Colors, Spacing, Typography, BorderRadius } from '../../constants/theme';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';
import { v2ToolkitRepository, type ToolkitSubmission } from '../../services/v2/toolkit/v2ToolkitRepository';
import { safeExternalUrl } from '../../services/v2/toolkit/v2ToolkitAdapter';
import { useAuth } from '../../context/AuthContext';
import { V2_TOOLKIT_DATABASE_WRITES_APPROVED } from '../../services/v2/toolkit/v2ToolkitFlags';

export default function ToolkitSubmitScreen() {
  const { session } = useAuth();
  const accountId = session?.user.id || null;
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [description, setDescription] = useState('');
  const [pricingModel, setPricingModel] = useState('');
  const [submissions, setSubmissions] = useState<ToolkitSubmission[]>([]);
  const [submissionsOwner, setSubmissionsOwner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const enabled = isV2Enabled('V2_TOOLKIT');

  const loadSubmissions = useCallback(async () => {
    const request = ++requestId.current;
    const currentAccountId = session?.user.id || null;
    setSubmissionsOwner(currentAccountId);
    if (!enabled || !currentAccountId) { setSubmissions([]); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const rows = await v2ToolkitRepository.mySubmissions();
      if (request === requestId.current) setSubmissions(rows);
    } catch (cause) { if (request === requestId.current) setError(cause instanceof Error ? cause.message : 'Your submissions could not be loaded.'); }
    finally { if (request === requestId.current) setLoading(false); }
  }, [enabled, session]);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return loadSubmissions(); });
    return () => { active = false; requestId.current += 1; };
  }, [loadSubmissions]);

  const propose = () => {
    if (!name.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) { Alert.alert('Check the tool details', 'Enter a name and a lowercase hyphen-separated slug.'); return; }
    if (!safeExternalUrl(websiteUrl)) { Alert.alert('Check the website URL', 'Enter a valid external HTTP(S) website URL.'); return; }
    if (description.length > 5000 || pricingModel.length > 100) { Alert.alert('Details are too long', 'Keep the description under 5,000 characters and pricing under 100.'); return; }
    Alert.alert('Submission is disabled', 'Tool submissions remain blocked until database authorization and write approval are completed. This form has not sent anything.');
  };

  return <SafeAreaView style={styles.safe}>
    <Header title="Suggest a tool" hideGreeting searchPosition="right" showSearch={false}/>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={18} color={Colors.primary}/><Text style={styles.backText}>Toolkit</Text></Pressable>
      <Text style={styles.title}>Suggest a tool</Text>
      <Text style={styles.body}>This form matches the exported submit_tool fields. New entries would start pending. Category assignment and logo uploads are not part of that function.</Text>
      {!enabled ? <Text style={styles.warning}>The development-only Toolkit preview is disabled.</Text> : null}
      <TextInput accessibilityLabel="Tool name" placeholder="Tool name" placeholderTextColor={Colors.textMuted} value={name} onChangeText={(value) => { setName(value); if (!slug || slug === name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) setSlug(value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }} style={styles.input}/>
      <TextInput accessibilityLabel="Tool slug" placeholder="tool-slug" placeholderTextColor={Colors.textMuted} value={slug} onChangeText={setSlug} autoCapitalize="none" style={styles.input}/>
      <TextInput accessibilityLabel="Official website URL" placeholder="https://example.com" placeholderTextColor={Colors.textMuted} value={websiteUrl} onChangeText={setWebsiteUrl} autoCapitalize="none" keyboardType="url" style={styles.input}/>
      <TextInput accessibilityLabel="Description" placeholder="What does this tool do?" placeholderTextColor={Colors.textMuted} value={description} onChangeText={setDescription} multiline style={[styles.input, styles.multiline]}/>
      <TextInput accessibilityLabel="Pricing model" placeholder="Pricing model (optional)" placeholderTextColor={Colors.textMuted} value={pricingModel} onChangeText={setPricingModel} style={styles.input}/>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} disabled={!enabled || !V2_TOOLKIT_DATABASE_WRITES_APPROVED} onPress={propose} style={[styles.submit, (!enabled || !V2_TOOLKIT_DATABASE_WRITES_APPROVED) && styles.disabled]}><Text style={styles.submitText}>Submit tool (disabled)</Text></Pressable>
      <Text style={styles.muted}>Logo and category assignment are not supported by the exported submission RPC. Student offer submission has no exported V2 function.</Text>

      <View style={styles.submissionsHeader}><Text style={styles.sectionTitle}>Your submissions</Text><Pressable accessibilityRole="button" onPress={() => void loadSubmissions()}><Ionicons name="refresh-outline" size={18} color={Colors.primary}/></Pressable></View>
      {submissionsOwner !== accountId || loading ? <ActivityIndicator color={Colors.primary}/> : error ? <View style={styles.errorRow}><Text accessibilityRole="alert" style={styles.warning}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void loadSubmissions()}><Text style={styles.backText}>Retry</Text></Pressable></View> : submissions.length ? submissions.map((item) => <View key={item.id} style={styles.submission}><Text style={styles.submissionTitle}>{item.name}</Text><Text style={styles.status}>{item.verification_status === 'pending' ? 'Pending verification' : item.verification_status === 'verified' ? 'Verified' : 'Rejected'}</Text><Text style={styles.muted}>{new Date(item.created_at).toLocaleDateString()}</Text></View>) : <Text style={styles.muted}>No submitted tools are visible for this account.</Text>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { width: '100%', maxWidth: 650, alignSelf: 'center', gap: 12, paddingHorizontal: Spacing.screenPadding, paddingTop: 8, paddingBottom: 35 },
  back: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4 }, backText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  title: { color: Colors.textPrimary, fontSize: 21, fontWeight: Typography.bold }, body: { color: Colors.textSecondary, fontSize: 12, lineHeight: 18 }, warning: { color: Colors.warning, fontSize: 11, lineHeight: 16 },
  input: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surface, color: Colors.textPrimary, fontSize: 12 }, multiline: { minHeight: 95, textAlignVertical: 'top' },
  submit: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, submitText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.semiBold }, disabled: { opacity: 0.55 }, muted: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 },
  submissionsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 }, sectionTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, submission: { gap: 4, padding: 11, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface }, submissionTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, status: { color: Colors.warning, fontSize: 11 }, errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
