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
import { V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED, V2_TOOL_EDIT_DATABASE_WRITES_APPROVED } from '../../services/v2/toolkit/v2ToolkitFlags';

export default function ToolkitSubmitScreen() {
  const { session } = useAuth();
  const accountId = session?.user.id || null;
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [pricingModel, setPricingModel] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState<Awaited<ReturnType<typeof v2ToolkitRepository.categories>>>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [editingToolId, setEditingToolId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<ToolkitSubmission[]>([]);
  const [offerSubmissions, setOfferSubmissions] = useState<Awaited<ReturnType<typeof v2ToolkitRepository.mySubmittedOffers>>>([]);
  const [offerSubmissionsError, setOfferSubmissionsError] = useState('');
  const [submissionsOwner, setSubmissionsOwner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const requestId = useRef(0);
  const enabled = isV2Enabled('V2_TOOLKIT');

  const loadSubmissions = useCallback(async () => {
    const request = ++requestId.current;
    const currentAccountId = session?.user.id || null;
    setSubmissionsOwner(currentAccountId);
    if (!enabled || !currentAccountId) { setSubmissions([]); setOfferSubmissions([]); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const [toolResult, offerResult] = await Promise.allSettled([v2ToolkitRepository.mySubmissions(), v2ToolkitRepository.mySubmittedOffers()]);
      if (request === requestId.current) {
        if (toolResult.status === 'fulfilled') setSubmissions(toolResult.value); else throw toolResult.reason;
        if (offerResult.status === 'fulfilled') { setOfferSubmissions(offerResult.value); setOfferSubmissionsError(''); }
        else { setOfferSubmissions([]); setOfferSubmissionsError(offerResult.reason instanceof Error ? offerResult.reason.message : 'Offer submissions could not be loaded.'); }
      }
    } catch (cause) { if (request === requestId.current) setError(cause instanceof Error ? cause.message : 'Your submissions could not be loaded.'); }
    finally { if (request === requestId.current) setLoading(false); }
  }, [enabled, session]);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return loadSubmissions(); });
    return () => { active = false; requestId.current += 1; };
  }, [loadSubmissions]);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true); setCategoryError('');
    try {
      const rows = await v2ToolkitRepository.categories();
      setCategories(rows);
      setCategoryId((current) => rows.some((row) => row.id === current) ? current : rows[0]?.id || '');
    } catch (cause) { setCategories([]); setCategoryError(cause instanceof Error ? cause.message : 'Toolkit categories could not be loaded.'); }
    finally { setCategoriesLoading(false); }
  }, []);
  useEffect(() => { void Promise.resolve().then(() => loadCategories()); }, [loadCategories, accountId]);

  const startEdit = (item: ToolkitSubmission) => {
    setEditingToolId(item.id); setName(item.name); setSlug(item.slug); setWebsiteUrl(item.website_url);
    setLogoUrl(item.logo_url || ''); setDescription(item.description || ''); setPricingModel(item.pricing_model || '');
    setCategoryId(item.category_id || '');
  };
  const cancelEdit = () => {
    setEditingToolId(null); setName(''); setSlug(''); setWebsiteUrl(''); setLogoUrl(''); setDescription(''); setPricingModel(''); setCategoryId(categories[0]?.id || '');
  };

  const propose = async () => {
    if (submittingRef.current) return;
    const normalizedName = name.trim();
    const normalizedSlug = slug.trim();
    const normalizedDescription = description.trim();
    const normalizedPricing = pricingModel.trim();
    if (!normalizedName || normalizedName.length > 150 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug) || normalizedSlug.length > 150) { Alert.alert('Check the tool details', 'Enter a tool name up to 150 characters and a lowercase hyphen-separated slug up to 150 characters.'); return; }
    const safeUrl = safeExternalUrl(websiteUrl);
    if (!safeUrl || !safeUrl.startsWith('https://')) { Alert.alert('Check the website URL', 'Enter a valid HTTPS website URL.'); return; }
    if (normalizedDescription.length > 5000 || normalizedPricing.length > 100) { Alert.alert('Details are too long', 'Keep the description under 5,000 characters and pricing under 100.'); return; }
    const safeLogo = logoUrl.trim() ? safeExternalUrl(logoUrl) : null;
    if (logoUrl.trim() && (!safeLogo || !safeLogo.startsWith('https://'))) { Alert.alert('Check the logo URL', 'Enter a valid HTTPS image URL or leave it blank.'); return; }
    if (!categoryId || !categories.some((category) => category.id === categoryId)) { Alert.alert('Choose a category', 'Select a category loaded from the V2 Toolkit directory.'); return; }
    if (!V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED) { Alert.alert('Submission unavailable', 'Tool submission is locked until authenticated V2 persistence and ownership tests pass. Your form entries are preserved.'); return; }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const submitted = editingToolId
        ? await v2ToolkitRepository.updateTool({ toolId: editingToolId, name: normalizedName, websiteUrl: safeUrl, description: normalizedDescription, pricingModel: normalizedPricing || null, logoUrl: safeLogo, categoryId })
        : await v2ToolkitRepository.submitTool({ name: normalizedName, slug: normalizedSlug, websiteUrl: safeUrl, description: normalizedDescription, pricingModel: normalizedPricing || null, logoUrl: safeLogo, categoryId });
      if (submitted.submitted_by !== accountId) throw new Error('The saved tool owner did not match the signed-in account. Check your submissions before retrying.');
      setSubmissions((current) => [submitted, ...current.filter((row) => row.id !== submitted.id)]);
      await loadSubmissions();
      const moderation = submitted.verification_status === 'pending' ? 'pending verification' : submitted.verification_status;
      Alert.alert(editingToolId ? 'Tool updated' : 'Tool submitted', `Saved to the V2 Toolkit with status: ${moderation}. It is not presented as a public listing until verified.`);
      if (!editingToolId) { setName(''); setSlug(''); setWebsiteUrl(''); setLogoUrl(''); setDescription(''); setPricingModel(''); }
      setEditingToolId(null);
    } catch (cause) {
      Alert.alert('Could not submit tool', cause instanceof Error ? cause.message : 'Please try again. Your form details are still here.');
    } finally { submittingRef.current = false; setSubmitting(false); }
  };

  return <SafeAreaView style={styles.safe}>
    <Header title="Suggest a tool" hideGreeting searchPosition="right" showSearch={false}/>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={18} color={Colors.primary}/><Text style={styles.backText}>Toolkit</Text></Pressable>
      <Text style={styles.title}>{editingToolId ? 'Edit your submission' : 'Suggest a tool'}</Text>
      <Text style={styles.body}>Submit a tool with its V2 category and optional HTTPS logo. New submissions are moderated before they appear in the public directory.</Text>
      {!enabled ? <Text style={styles.warning}>The development-only Toolkit preview is disabled.</Text> : null}
      <TextInput accessibilityLabel="Tool name" placeholder="Tool name" placeholderTextColor={Colors.textMuted} value={name} onChangeText={(value) => { setName(value); if (!slug || slug === name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) setSlug(value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }} style={styles.input}/>
      <TextInput accessibilityLabel="Tool slug" placeholder="tool-slug" placeholderTextColor={Colors.textMuted} value={slug} onChangeText={setSlug} autoCapitalize="none" style={styles.input}/>
      <TextInput accessibilityLabel="Official website URL" placeholder="https://example.com" placeholderTextColor={Colors.textMuted} value={websiteUrl} onChangeText={setWebsiteUrl} autoCapitalize="none" keyboardType="url" style={styles.input}/>
      <TextInput accessibilityLabel="Logo HTTPS URL" placeholder="Logo URL (optional, HTTPS)" placeholderTextColor={Colors.textMuted} value={logoUrl} onChangeText={setLogoUrl} autoCapitalize="none" keyboardType="url" style={styles.input}/>
      <Text style={styles.label}>Category</Text>
      {categoriesLoading ? <ActivityIndicator color={Colors.primary}/> : categoryError ? <View style={styles.errorRow}><Text accessibilityRole="alert" style={styles.warning}>{categoryError}</Text><Pressable accessibilityRole="button" onPress={() => void loadCategories()}><Text style={styles.backText}>Retry</Text></Pressable></View> : categories.length ? <View style={styles.categoryList}>{categories.map((category) => <Pressable key={category.id} accessibilityRole="radio" accessibilityState={{ selected: categoryId === category.id }} onPress={() => setCategoryId(category.id)} style={[styles.category, categoryId === category.id && styles.categorySelected]}><Text style={[styles.categoryText, categoryId === category.id && styles.categoryTextSelected]}>{category.name}</Text></Pressable>)}</View> : <Text style={styles.warning}>No V2 Toolkit categories are visible. Retry or contact support; no category will be substituted.</Text>}
      <TextInput accessibilityLabel="Description" placeholder="What does this tool do?" placeholderTextColor={Colors.textMuted} value={description} onChangeText={setDescription} multiline style={[styles.input, styles.multiline]}/>
      <TextInput accessibilityLabel="Pricing model" placeholder="Pricing model (optional)" placeholderTextColor={Colors.textMuted} value={pricingModel} onChangeText={setPricingModel} style={styles.input}/>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !enabled || !V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED || (editingToolId !== null && !V2_TOOL_EDIT_DATABASE_WRITES_APPROVED) || !categoryId || submitting }} disabled={!enabled || !V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED || (editingToolId !== null && !V2_TOOL_EDIT_DATABASE_WRITES_APPROVED) || !categoryId || submitting} onPress={() => void propose()} style={[styles.submit, ((!enabled || !V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED) || (editingToolId !== null && !V2_TOOL_EDIT_DATABASE_WRITES_APPROVED) || !categoryId || submitting) && styles.disabled]}>{submitting ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.submitText}>{editingToolId ? (V2_TOOL_EDIT_DATABASE_WRITES_APPROVED ? 'Save changes' : 'Edit unavailable pending authorization tests') : (V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED ? 'Submit tool' : 'Submit tool (awaiting authenticated verification)')}</Text>}</Pressable>
      {editingToolId ? <Pressable accessibilityRole="button" onPress={cancelEdit} style={styles.cancel}><Text style={styles.backText}>Cancel edit</Text></Pressable> : null}
      <Text style={styles.muted}>Student offer RPCs are connected in the V2 repository, but offer submissions remain unavailable until authenticated owner-readback and cross-account authorization tests pass.</Text>

      <View style={styles.submissionsHeader}><Text style={styles.sectionTitle}>Your submissions</Text><Pressable accessibilityRole="button" onPress={() => void loadSubmissions()}><Ionicons name="refresh-outline" size={18} color={Colors.primary}/></Pressable></View>
      {submissionsOwner !== accountId || loading ? <ActivityIndicator color={Colors.primary}/> : error ? <View style={styles.errorRow}><Text accessibilityRole="alert" style={styles.warning}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void loadSubmissions()}><Text style={styles.backText}>Retry</Text></Pressable></View> : submissions.length ? submissions.map((item) => <View key={item.id} style={styles.submission}><Text style={styles.submissionTitle}>{item.name}</Text><Text style={styles.status}>{item.verification_status === 'pending' ? 'Pending' : item.verification_status === 'verified' ? 'Verified' : 'Rejected'}</Text><Text style={styles.muted}>{new Date(item.created_at).toLocaleDateString()}</Text><Pressable accessibilityRole="button" onPress={() => startEdit(item)} style={styles.editButton}><Text style={[styles.backText, !V2_TOOL_EDIT_DATABASE_WRITES_APPROVED && styles.disabledText]}>{V2_TOOL_EDIT_DATABASE_WRITES_APPROVED ? 'Edit' : 'Edit draft (saving awaits authorization tests)'}</Text></Pressable></View>) : <Text style={styles.muted}>No submitted tools are visible for this account.</Text>}
      <Text style={styles.sectionTitle}>Your student offers</Text>
      {submissionsOwner !== accountId || loading ? null : offerSubmissionsError ? <Text accessibilityRole="alert" style={styles.warning}>Your offer submissions could not be loaded: {offerSubmissionsError}</Text> : offerSubmissions.length ? offerSubmissions.map((offer) => <View key={offer.id} style={styles.submission}><Text style={styles.submissionTitle}>{offer.title}</Text><Text style={styles.muted}>{offer.tool_name || 'Toolkit tool'}</Text><Text style={styles.status}>{offer.verification_status === 'pending' ? 'Pending' : offer.verification_status === 'verified' ? 'Verified' : 'Rejected'}</Text><Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/toolkit/[id]', params: { id: offer.tool_id, offerId: offer.id } })} style={styles.editButton}><Text style={styles.backText}>View / edit offer</Text></Pressable></View>) : <Text style={styles.muted}>No offer submissions are visible for this account.</Text>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { width: '100%', maxWidth: 650, alignSelf: 'center', gap: 12, paddingHorizontal: Spacing.screenPadding, paddingTop: 8, paddingBottom: 35 },
  back: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4 }, backText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  title: { color: Colors.textPrimary, fontSize: 21, fontWeight: Typography.bold }, body: { color: Colors.textSecondary, fontSize: 12, lineHeight: 18 }, warning: { color: Colors.warning, fontSize: 11, lineHeight: 16 },
  input: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, backgroundColor: Colors.surface, color: Colors.textPrimary, fontSize: 12 }, multiline: { minHeight: 95, textAlignVertical: 'top' }, label: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, categoryList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, category: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, backgroundColor: Colors.surface }, categorySelected: { borderColor: Colors.primary, backgroundColor: Colors.primary }, categoryText: { color: Colors.textSecondary, fontSize: 11 }, categoryTextSelected: { color: Colors.textOnPrimary }, cancel: { minHeight: 38, alignItems: 'center', justifyContent: 'center' }, editButton: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }, disabledText: { opacity: 0.6 },
  submit: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, submitText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.semiBold }, disabled: { opacity: 0.55 }, muted: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 },
  submissionsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 }, sectionTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, submission: { gap: 4, padding: 11, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface }, submissionTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, status: { color: Colors.warning, fontSize: 11 }, errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
