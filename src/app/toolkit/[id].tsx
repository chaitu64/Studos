import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header } from '../../components/navigation/Header';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { safeExternalUrl, toolkitOfferStatus } from '../../services/v2/toolkit/v2ToolkitAdapter';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';
import { useV2ToolDetails } from '../../hooks/v2/useV2Toolkit';
import { v2ToolkitRepository, type ToolkitOffer } from '../../services/v2/toolkit/v2ToolkitRepository';
import { V2_TOOL_OFFER_DATABASE_WRITES_APPROVED } from '../../services/v2/toolkit/v2ToolkitFlags';

export default function ToolkitToolDetailScreen() {
  const params = useLocalSearchParams<{ id?: string; offerId?: string }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const requestedOfferId = Array.isArray(params.offerId) ? params.offerId[0] : params.offerId;
  const { tool, reviews, myReview, myOffers, myOffersError, reviewSummary, bookmarked, bookmarkError, loading, loadingMoreReviews, reviewHasMore, error, refresh, loadMoreReviews } = useV2ToolDetails(rawId || null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerDescription, setOfferDescription] = useState('');
  const [offerEligibility, setOfferEligibility] = useState('');
  const [offerUrl, setOfferUrl] = useState('');
  const [offerExpiry, setOfferExpiry] = useState('');
  const [offerSubmitting, setOfferSubmitting] = useState(false);
  const offerSubmittingRef = React.useRef(false);
  const autoEditOffer = useRef<string | null>(null);
  const [rating, setRating] = useState(5);
  const [useCase, setUseCase] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const logoUrl = safeExternalUrl(tool?.logo_url);
  const logoFailed = Boolean(logoUrl && failedLogoUrl === logoUrl);
  const websiteUrl = safeExternalUrl(tool?.website_url);
  const enabled = isV2Enabled('V2_TOOLKIT');
  const openReviewForm = () => {
    setRating(myReview?.rating ?? 5);
    setUseCase(myReview?.use_case || '');
    setReviewText(myReview?.review_text || '');
    setReviewOpen(true);
  };
  const openOfferForm = (offer?: ToolkitOffer) => {
    setEditingOfferId(offer?.id || null); setOfferTitle(offer?.title || ''); setOfferDescription(offer?.description || '');
    setOfferEligibility(offer?.eligibility || ''); setOfferUrl(offer?.redemption_url || ''); setOfferExpiry(offer?.expires_at || ''); setOfferOpen(true);
  };
  useEffect(() => {
    if (!loading && requestedOfferId && requestedOfferId !== autoEditOffer.current) {
      const ownOffer = myOffers.find((offer) => offer.id === requestedOfferId);
      if (ownOffer) void Promise.resolve().then(() => {
        if (autoEditOffer.current !== requestedOfferId) { autoEditOffer.current = requestedOfferId; openOfferForm(ownOffer); }
      });
    }
  }, [loading, myOffers, requestedOfferId]);
  const saveOffer = async () => {
    if (!tool || offerSubmittingRef.current) return;
    offerSubmittingRef.current = true; setOfferSubmitting(true);
    try {
      const values = { title: offerTitle, description: offerDescription || null, eligibility: offerEligibility || null, redemptionUrl: offerUrl || null, expiresAt: offerExpiry || null };
      if (editingOfferId) await v2ToolkitRepository.updateOffer({ offerId: editingOfferId, ...values });
      else await v2ToolkitRepository.submitOffer({ toolId: tool.id, ...values });
      await refresh(); setOfferOpen(false);
      Alert.alert(editingOfferId ? 'Offer updated' : 'Offer submitted', 'The V2 database confirmed the offer. Its current moderation status is shown in your submissions.');
    } catch (cause) { Alert.alert('Could not save offer', cause instanceof Error ? cause.message : 'The offer was not confirmed. Your entries are still available to retry.'); }
    finally { offerSubmittingRef.current = false; setOfferSubmitting(false); }
  };
  const openExternal = async (value: string | null) => {
    if (!value) { Alert.alert('Link unavailable', 'This record does not contain a safe HTTP(S) destination.'); return; }
    try { await Linking.openURL(value); } catch { Alert.alert('Could not open link', 'Try again or open the link in your browser.'); }
  };

  if (loading) return <SafeAreaView style={styles.safe}><Header title="Toolkit" hideGreeting searchPosition="right" showSearch={false}/><View style={styles.center}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading tool details…</Text></View></SafeAreaView>;
  if (error || !tool || !enabled) return <SafeAreaView style={styles.safe}><Header title="Toolkit" hideGreeting searchPosition="right" showSearch={false}/><View style={styles.center}><Ionicons name={error ? 'cloud-offline-outline' : 'grid-outline'} size={26} color={Colors.textMuted}/><Text accessibilityRole="alert" style={styles.body}>{error || (!enabled ? 'The V2 Toolkit preview is disabled.' : 'This tool is unavailable or not visible to this account.')}</Text><Pressable accessibilityRole="button" onPress={() => { if (enabled) void refresh(); else router.back(); }} style={styles.button}><Text style={styles.buttonText}>{enabled ? 'Retry' : 'Back'}</Text></Pressable></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe}>
    <Header title="Student Toolkit" hideGreeting searchPosition="right" showSearch={false}/>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={18} color={Colors.primary}/><Text style={styles.backText}>Toolkit</Text></Pressable>
      <View style={styles.hero}>
        <View style={styles.logoBox}>{logoUrl && !logoFailed ? <Image source={{ uri: logoUrl }} onError={() => setFailedLogoUrl(logoUrl)} style={styles.logo} resizeMode="contain"/> : <Ionicons name="grid-outline" size={26} color={Colors.textMuted}/>}</View>
        <View style={{ flex: 1, gap: 5 }}><Text style={styles.title}>{tool.name}</Text><View style={styles.verified}><Ionicons name={tool.verification_status === 'verified' ? 'checkmark-circle' : 'time-outline'} size={14} color={tool.verification_status === 'verified' ? Colors.success : Colors.warning}/><Text style={styles.verifiedText}>{tool.verification_status === 'verified' ? 'Verified directory listing' : tool.verification_status === 'pending' ? 'Pending verification' : 'Rejected submission'}</Text></View></View>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityHint="Toolkit bookmark changes are disabled in the read-only preview" disabled style={styles.iconButton}><Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={20} color={bookmarked ? Colors.primary : Colors.textMuted}/></Pressable>
      </View>
      {bookmarkError ? <Text style={styles.muted}>Saved status could not be loaded: {bookmarkError}</Text> : null}
      <Text style={styles.description}>{tool.description || 'No description provided.'}</Text>
      {tool.pricing_model ? <View style={styles.fact}><Text style={styles.factLabel}>Pricing</Text><Text style={styles.factValue}>{tool.pricing_model}</Text></View> : null}
      {tool.categories.length ? <View style={styles.block}><Text style={styles.sectionTitle}>Categories</Text><View style={styles.chips}>{tool.categories.map((category) => <Text key={category.id} style={styles.chip}>{category.name}</Text>)}</View></View> : null}
      <View style={styles.actions}><Pressable accessibilityRole="link" accessibilityState={{ disabled: !websiteUrl }} disabled={!websiteUrl} onPress={() => void openExternal(websiteUrl)} style={[styles.primaryButton, !websiteUrl && styles.disabled]}><Ionicons name="open-outline" size={16} color={Colors.textOnPrimary}/><Text style={styles.primaryText}>Official website</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setReportOpen(true)} style={styles.secondaryButton}><Ionicons name="flag-outline" size={16} color={Colors.textSecondary}/><Text style={styles.secondaryText}>Report issue</Text></Pressable></View>

      <View style={styles.block}><View style={styles.reviewHeading}><Text style={styles.sectionTitle}>Student offers</Text><Pressable accessibilityRole="button" onPress={() => openOfferForm()} style={styles.smallButton}><Text style={styles.smallButtonText}>Submit offer</Text></Pressable></View>{tool.activeOffers.length ? tool.activeOffers.map((offer) => <OfferCard key={offer.id} offer={offer} openExternal={openExternal}/>) : <Text style={styles.muted}>No verified active offers are visible for this tool.</Text>}{myOffersError ? <Text accessibilityRole="alert" style={styles.error}>Your offers could not be loaded: {myOffersError}</Text> : myOffers.length ? <><Text style={styles.label}>Your submissions</Text>{myOffers.map((offer) => <View key={offer.id} style={styles.statusCard}><Text style={styles.statusTitle}>{offer.title}</Text><Text style={styles.muted}>{offer.verification_status === 'pending' ? 'Pending' : offer.verification_status === 'verified' ? 'Verified' : 'Rejected'}</Text><Pressable accessibilityRole="button" onPress={() => openOfferForm(offer)} style={styles.editButton}><Text style={[styles.smallButtonText, !V2_TOOL_OFFER_DATABASE_WRITES_APPROVED && styles.disabledText]}>{V2_TOOL_OFFER_DATABASE_WRITES_APPROVED ? 'Edit offer' : 'Edit unavailable pending authorization tests'}</Text></Pressable></View>)}</> : null}{!V2_TOOL_OFFER_DATABASE_WRITES_APPROVED ? <Text style={styles.muted}>Offer writes are connected to V2 but remain disabled pending authenticated persistence and cross-account tests.</Text> : null}</View>

      <View style={styles.block}>
        <View style={styles.reviewHeading}><View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Reviews</Text><Text style={styles.muted}>Only approved reviews for verified tools appear here.</Text></View><Pressable accessibilityRole="button" onPress={openReviewForm} style={styles.smallButton}><Text style={styles.smallButtonText}>{myReview ? 'Edit review' : 'Write review'}</Text></Pressable></View>
        {myReview ? <View style={styles.statusCard}><Text style={styles.statusTitle}>Your review: {myReview.status === 'pending' ? 'Pending moderation' : myReview.status === 'approved' ? 'Approved' : 'Removed'}</Text><Text style={styles.muted}>Edits return the review to moderation. Review submission is disabled in this preview.</Text></View> : null}
        <View style={styles.summaryUnavailable}><Text style={styles.muted}>{reviewSummary
          ? reviewSummary.review_count === 0
            ? 'No approved reviews yet.'
            : `${reviewSummary.average_rating ?? '—'} out of 5 · ${reviewSummary.review_count} approved ${reviewSummary.review_count === 1 ? 'review' : 'reviews'}`
          : 'No authorized rating summary is available for this tool.'}</Text></View>
        {reviews.length ? reviews.map((review) => <View key={review.id} style={styles.reviewCard}>
          <View style={styles.reviewTop}><Text style={styles.rating}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Text><Text style={styles.date}>{new Date(review.created_at).toLocaleDateString()}</Text></View>
          {review.use_case ? <Text style={styles.useCase}>{review.use_case}</Text> : null}
          {review.review_text ? <Text style={styles.reviewText}>{review.review_text}</Text> : <Text style={styles.muted}>No written review.</Text>}
          <Text style={styles.muted}>Review</Text>
          <Pressable accessibilityRole="button" onPress={() => Alert.alert('Report review', 'Reporting is read-only until Toolkit database writes are approved.')} style={styles.reportReview}><Text style={styles.reportReviewText}>Report review</Text></Pressable>
        </View>) : <Text style={styles.muted}>No approved reviews are visible yet.</Text>}
        {reviewHasMore ? <Pressable accessibilityRole="button" disabled={loadingMoreReviews} onPress={() => void loadMoreReviews()} style={styles.loadMore}>{loadingMoreReviews ? <ActivityIndicator color={Colors.primary}/> : <Text style={styles.smallButtonText}>Load more reviews</Text>}</Pressable> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </View>
      <Text style={styles.readOnly}>Saving, reviewing, and reporting are disabled until database authorization and write approval are complete.</Text>
    </ScrollView>

    <Modal visible={reviewOpen} transparent animationType="slide" onRequestClose={() => setReviewOpen(false)}><View style={styles.scrim}><View style={styles.modal}>
      <View style={styles.modalHeader}><Text style={styles.modalTitle}>{myReview ? 'Edit your review' : 'Write a review'}</Text><Pressable accessibilityRole="button" onPress={() => setReviewOpen(false)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View>
      <Text style={styles.label}>Rating draft</Text><View style={styles.ratingChoices}>{[1, 2, 3, 4, 5].map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: rating === value }} onPress={() => setRating(value)}><Text style={[styles.star, rating < value && { color: Colors.textMuted }]}>★</Text></Pressable>)}</View>
      <TextInput accessibilityLabel="Use case" placeholder="How did you use this tool?" placeholderTextColor={Colors.textMuted} value={useCase} onChangeText={setUseCase} style={styles.input}/>
      <TextInput accessibilityLabel="Review" placeholder="Your review" placeholderTextColor={Colors.textMuted} value={reviewText} onChangeText={setReviewText} multiline style={[styles.input, styles.multiline]}/>
      <Text style={styles.muted}>This is a local draft. Review submission is unavailable until the V2 write gate is approved.</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} disabled onPress={() => undefined} style={[styles.primaryButton, styles.disabled]}><Text style={styles.primaryText}>Submit review (disabled)</Text></Pressable>
    </View></View></Modal>

    <Modal visible={offerOpen} transparent animationType="slide" onRequestClose={() => setOfferOpen(false)}><View style={styles.scrim}><View style={styles.modal}>
      <View style={styles.modalHeader}><Text style={styles.modalTitle}>{editingOfferId ? 'Edit your offer' : 'Submit a student offer'}</Text><Pressable accessibilityRole="button" onPress={() => setOfferOpen(false)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
        <TextInput accessibilityLabel="Offer title" placeholder="Offer title" placeholderTextColor={Colors.textMuted} value={offerTitle} onChangeText={setOfferTitle} style={styles.input}/>
        <TextInput accessibilityLabel="Offer description" placeholder="Description" placeholderTextColor={Colors.textMuted} value={offerDescription} onChangeText={setOfferDescription} multiline style={[styles.input, styles.multiline]}/>
        <TextInput accessibilityLabel="Offer eligibility" placeholder="Eligibility (optional)" placeholderTextColor={Colors.textMuted} value={offerEligibility} onChangeText={setOfferEligibility} multiline style={styles.input}/>
        <TextInput accessibilityLabel="Offer redemption URL" placeholder="Redemption URL (HTTPS)" placeholderTextColor={Colors.textMuted} value={offerUrl} onChangeText={setOfferUrl} autoCapitalize="none" keyboardType="url" style={styles.input}/>
        <TextInput accessibilityLabel="Offer expiration timestamp" placeholder="Expiration ISO date/time (optional)" placeholderTextColor={Colors.textMuted} value={offerExpiry} onChangeText={setOfferExpiry} autoCapitalize="none" style={styles.input}/>
        <Text style={styles.muted}>Submitted offers are not treated as verified until the database moderation status confirms it.</Text>
        <Pressable accessibilityRole="button" disabled={!V2_TOOL_OFFER_DATABASE_WRITES_APPROVED || offerSubmitting} onPress={() => void saveOffer()} style={[styles.primaryButton, (!V2_TOOL_OFFER_DATABASE_WRITES_APPROVED || offerSubmitting) && styles.disabled]}>{offerSubmitting ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>{V2_TOOL_OFFER_DATABASE_WRITES_APPROVED ? (editingOfferId ? 'Save offer' : 'Submit offer') : 'Offer writes awaiting authorization tests'}</Text>}</Pressable>
      </ScrollView>
    </View></View></Modal>

    <Modal visible={reportOpen} transparent animationType="slide" onRequestClose={() => setReportOpen(false)}><View style={styles.scrim}><View style={styles.modal}>
      <View style={styles.modalHeader}><Text style={styles.modalTitle}>Report tool information</Text><Pressable accessibilityRole="button" onPress={() => setReportOpen(false)}><Ionicons name="close" size={22} color={Colors.textMuted}/></Pressable></View>
      <TextInput accessibilityLabel="Report reason" placeholder="Reason (for example, incorrect information)" placeholderTextColor={Colors.textMuted} value={reportReason} onChangeText={setReportReason} style={styles.input}/>
      <TextInput accessibilityLabel="Report details" placeholder="Additional details" placeholderTextColor={Colors.textMuted} value={reportDetails} onChangeText={setReportDetails} multiline style={[styles.input, styles.multiline]}/>
      <Text style={styles.muted}>Reports are not sent during the read-only preview.</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} disabled onPress={() => undefined} style={[styles.primaryButton, styles.disabled]}><Text style={styles.primaryText}>Submit report (disabled)</Text></Pressable>
    </View></View></Modal>
  </SafeAreaView>;
}

function OfferCard({ offer, openExternal }: { offer: ToolkitOffer; openExternal: (url: string | null) => Promise<void> }) {
  const status = toolkitOfferStatus(offer);
  const redemptionUrl = safeExternalUrl(offer.redemption_url);
  return <View style={styles.offerCard}>
    <View style={styles.offerHeading}><Text style={styles.offerTitle}>{offer.title}</Text><Text style={styles.offerVerified}>Verified offer</Text></View>
    {offer.description ? <Text style={styles.reviewText}>{offer.description}</Text> : null}
    {offer.eligibility ? <Text style={styles.eligibility}>Eligibility: {offer.eligibility}</Text> : null}
    {offer.expires_at ? <Text style={styles.muted}>{status === 'expired' ? 'Expired' : 'Expires'} {new Date(offer.expires_at).toLocaleDateString()}</Text> : <Text style={styles.muted}>No expiration date listed; availability is not guaranteed.</Text>}
    {offer.last_verified_at ? <Text style={styles.muted}>Last verified {new Date(offer.last_verified_at).toLocaleDateString()}</Text> : null}
    {redemptionUrl ? <Pressable accessibilityRole="link" onPress={() => void openExternal(redemptionUrl)} style={styles.redeem}><Text style={styles.smallButtonText}>Visit offer provider</Text><Ionicons name="open-outline" size={14} color={Colors.primary}/></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { paddingHorizontal: Spacing.screenPadding, paddingTop: 8, paddingBottom: 35, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }, body: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19, textAlign: 'center' }, muted: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 },
  back: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4 }, backText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12 }, logoBox: { width: 58, height: 58, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: 14, backgroundColor: Colors.surface }, logo: { width: 43, height: 43 }, title: { color: Colors.textPrimary, fontSize: 21, lineHeight: 26, fontWeight: Typography.bold },
  verified: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4 }, verifiedText: { color: Colors.textSecondary, fontSize: 10 }, iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: Colors.border }, description: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20 }, fact: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border }, factLabel: { color: Colors.textMuted, fontSize: 12 }, factValue: { color: Colors.textPrimary, fontSize: 12 },
  block: { gap: 9, marginTop: 4 }, sectionTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.bold }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { color: Colors.textSecondary, fontSize: 11, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 16, backgroundColor: Colors.surface },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' }, primaryButton: { minHeight: 42, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingHorizontal: 13, borderRadius: 10, backgroundColor: Colors.primary }, primaryText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.semiBold }, secondaryButton: { minHeight: 42, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 10 }, secondaryText: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, disabled: { opacity: 0.55 }, button: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 10, backgroundColor: Colors.primary }, buttonText: { color: Colors.textOnPrimary, fontWeight: Typography.semiBold },
  offerCard: { gap: 7, padding: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, backgroundColor: Colors.surface }, offerHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, offerTitle: { flex: 1, color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold }, offerVerified: { color: Colors.success, fontSize: 10, fontWeight: Typography.semiBold }, eligibility: { color: Colors.textSecondary, fontSize: 11, lineHeight: 16 }, redeem: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' }, editButton: { minHeight: 36, alignSelf: 'flex-start', justifyContent: 'center' }, disabledText: { opacity: 0.6 },
  reviewHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 }, smallButton: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: 9 }, smallButtonText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }, summaryUnavailable: { padding: 9, borderRadius: 8, backgroundColor: Colors.surface }, reviewCard: { gap: 6, padding: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 11, backgroundColor: Colors.surface }, reviewTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, rating: { color: Colors.warning, fontSize: 13 }, date: { color: Colors.textMuted, fontSize: 10 }, useCase: { color: Colors.primary, fontSize: 11, fontWeight: Typography.medium }, reviewText: { color: Colors.textSecondary, fontSize: 12, lineHeight: 18 }, reportReview: { alignSelf: 'flex-start', minHeight: 30, justifyContent: 'center' }, reportReviewText: { color: Colors.textMuted, fontSize: 10 }, statusCard: { gap: 4, padding: 10, backgroundColor: Colors.surface, borderRadius: 9 }, statusTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, loadMore: { minHeight: 42, alignItems: 'center', justifyContent: 'center' }, error: { color: Colors.warning, fontSize: 11 }, readOnly: { color: Colors.textMuted, fontSize: 11, lineHeight: 16, padding: 10, backgroundColor: Colors.surface, borderRadius: 9 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, modal: { width: '100%', maxWidth: 620, alignSelf: 'center', gap: 10, padding: 18, paddingBottom: 28, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: Colors.surfaceElevated }, modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, modalTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold }, label: { color: Colors.textSecondary, fontSize: 12 }, ratingChoices: { flexDirection: 'row', gap: 12 }, star: { color: Colors.warning, fontSize: 24 }, input: { minHeight: 42, paddingHorizontal: 11, paddingVertical: 9, borderWidth: 1, borderColor: Colors.border, borderRadius: 9, color: Colors.textPrimary, fontSize: 12 }, multiline: { minHeight: 95, textAlignVertical: 'top' },
});
