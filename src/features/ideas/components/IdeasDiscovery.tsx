import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { Colors, Typography } from '@/constants/theme';
import type { StudentIdea } from '@/services/ideasService';
import { v2IdeaHubRepository } from '@/services/v2/discovery/v2IdeaHubRepository';
import { v2CollaborationRepository } from '@/services/v2/collaboration/v2CollaborationRepository';
import { SwipeCardDeck } from '@/components/discovery/SwipeCardDeck';
import { Avatar } from '@/components/ui/Avatar';
import { useApp } from '@/context/AppContext';
import { rankByProfile } from '@/features/connect/utils/profileRelevance';

type Cursor = { publishedAt: string; id: string };
const pageSize = 8;
const DEFAULT_COLLABORATION_MESSAGE = 'I would like to collaborate on your idea.';

function normalizePreview(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function overlaps(description: string, problem: string) {
  const a = normalizePreview(description);
  const b = normalizePreview(problem);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const wordsA = new Set(a.split(' ').filter((word) => word.length > 3));
  const wordsB = new Set(b.split(' ').filter((word) => word.length > 3));
  if (Math.min(wordsA.size, wordsB.size) < 6) return false;
  const shared = [...wordsA].filter((word) => wordsB.has(word)).length;
  return shared / new Set([...wordsA, ...wordsB]).size >= 0.72;
}

export function IdeasDiscovery({ search, category, onCategoriesChange, onOpenCreate }: {
  search: string; category: string; onCategoriesChange: (categories: string[]) => void; onOpenCreate: () => void;
}) {
  const { user } = useApp();
  const recommendationProfile = useMemo(() => ({
    skills: user.skills,
    interests: user.interests,
    shortBio: user.shortBio,
    goals: user.goals,
  }), [user.skills, user.interests, user.shortBio, user.goals]);
  const [ideas, setIdeas] = useState<StudentIdea[]>([]);
  const [passed, setPassed] = useState<Set<string>>(() => new Set());
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState<StudentIdea | null>(null);
  const [role, setRole] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState('');
  const { width } = useWindowDimensions();

  const loadFirst = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    setError(''); setIdeas([]); setPassed(new Set()); setCursor(null); setHasMore(false); setTotal(null);
    try {
      const result = await v2IdeaHubRepository.discover({ search, category: category === 'All' ? undefined : category, limit: pageSize });
      setIdeas(rankByProfile(result.items, recommendationProfile, (idea) => ({
        skills: idea.skillsNeeded,
        tags: [...idea.tags, idea.category || '', idea.ideaType || ''],
        roles: idea.rolesNeeded,
        text: [idea.title, idea.description, idea.problemStatement, idea.proposedSolution, idea.targetAudience],
      })));
      setCursor(result.nextCursor);
      setHasMore(result.hasMore);
      setTotal(result.total);
      setPassed(new Set());
      onCategoriesChange([...new Set(result.items.map((idea) => idea.category).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Ideas could not be loaded.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [category, onCategoriesChange, recommendationProfile, search]);

  useFocusEffect(useCallback(() => { void loadFirst(true); }, [loadFirst]));

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || !cursor) return;
    setLoadingMore(true);
    try {
      const result = await v2IdeaHubRepository.discover({ search, category: category === 'All' ? undefined : category, cursor, limit: pageSize });
      setIdeas((current) => rankByProfile(
        [...current, ...result.items.filter((idea) => !current.some((loaded) => loaded.id === idea.id))],
        recommendationProfile,
        (idea) => ({
          skills: idea.skillsNeeded,
          tags: [...idea.tags, idea.category || '', idea.ideaType || ''],
          roles: idea.rolesNeeded,
          text: [idea.title, idea.description, idea.problemStatement, idea.proposedSolution, idea.targetAudience],
        }),
      ));
      setCursor(result.nextCursor);
      setHasMore(result.hasMore);
      onCategoriesChange(result.items.map((idea) => idea.category).filter((value): value is string => Boolean(value)));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'More ideas could not be loaded.'); }
    finally { setLoadingMore(false); }
  }, [category, cursor, hasMore, loadingMore, onCategoriesChange, recommendationProfile, search]);

  const remaining = useMemo(() => ideas.filter((idea) => !passed.has(idea.id)), [ideas, passed]);
  const passCurrent = () => {
    if (!idea) return;
    setPassed((current) => new Set(current).add(idea.id));
    if (remaining.length <= 3 && hasMore) void loadMore();
  };

  const submitContribution = async () => {
    if (!active || submitting || !message.trim()) return;
    setSubmitting(true); setRequestError('');
    try {
      const availability = await v2CollaborationRepository.availability({ source: 'v2', id: active.id, contentType: 'idea' });
      if (!availability?.open) throw new Error('This idea is no longer accepting contribution requests.');
      const status = await v2CollaborationRepository.status({ source: 'v2', id: active.id, contentType: 'idea' });
      if (status?.status === 'pending' || status?.status === 'accepted') throw new Error('You already have an active request for this idea.');
      await v2CollaborationRepository.submit({ source: 'v2', id: active.id, contentType: 'idea' }, role.trim() || null, message.trim());
      setIdeas((current) => current.map((idea) => idea.id === active.id ? { ...idea, requestStatus: 'pending' } : idea));
      setActive(null);
    } catch (cause) { setRequestError(cause instanceof Error ? cause.message : 'Your contribution request could not be sent.'); }
    finally { setSubmitting(false); }
  };
  const quickCollaborate = async (target: StudentIdea) => {
    if (submitting || target.isOwn) return;
    setSubmitting(true); setRequestError('');
    try {
      const availability = await v2CollaborationRepository.availability({ source: 'v2', id: target.id, contentType: 'idea' });
      if (!availability?.open) throw new Error('This idea is no longer accepting contribution requests.');
      const status = await v2CollaborationRepository.status({ source: 'v2', id: target.id, contentType: 'idea' });
      if (status?.status === 'pending' || status?.status === 'accepted') throw new Error(`Your request is already ${status.status}.`);
      await v2CollaborationRepository.submit({ source: 'v2', id: target.id, contentType: 'idea' }, null, DEFAULT_COLLABORATION_MESSAGE);
      const saved = await v2CollaborationRepository.status({ source: 'v2', id: target.id, contentType: 'idea' });
      if (!saved || saved.status !== 'pending') throw new Error('The request could not be verified. Refresh to check its status.');
      setIdeas(rows => rows.map(idea => idea.id === target.id ? { ...idea, requestStatus: 'pending' } : idea));
    } catch (cause) {
      setActive(target); setRole(''); setMessage(DEFAULT_COLLABORATION_MESSAGE);
      setRequestError(cause instanceof Error ? cause.message : 'Your request could not be sent. Please retry.');
    } finally { setSubmitting(false); }
  };

  const widePitch = width >= 560;
  const idea = remaining[0];
  const canContribute = Boolean(idea && !idea.isOwn && idea.collaborationOpen && idea.requestStatus !== 'pending' && idea.requestStatus !== 'accepted');
  const descriptionIsRedundant = Boolean(idea && idea.problemStatement && overlaps(idea.description, idea.problemStatement));
  const rolePreview = idea?.rolesNeeded.slice(0, 4) || [];
  const hiddenRoles = Math.max(0, (idea?.rolesNeeded.length || 0) - rolePreview.length);
  const progress = total != null && total > 0 ? `${passed.size + 1} of ${total} ideas` : 'Discovering ideas';
  const openDiscussion = (target: StudentIdea) => {
    if (target.isOwn) {
      router.push({ pathname: '/v2-content/[id]', params: { id: target.id } } as never);
      return;
    }
    router.push({
      pathname: '/messages',
      params: {
        recipient: target.author.id,
        intro: `Hi, I saw your idea "${target.title}" and would like to discuss it with you.`,
      },
    } as never);
  };
  if (loading) return <State title="Finding ideas" message="Loading public ideas that are open for discovery." busy/>;
  if (error && !ideas.length) return <State title="Ideas could not be loaded" message={error} action="Retry" onAction={() => void loadFirst()}/>;
  if (!idea && !ideas.length) return <State title={search || category !== 'All' ? 'No ideas match your search' : 'No ideas to discover yet'} message="Explore again later or share an idea of your own." action="Post Idea" onAction={onOpenCreate}/>;
  if (!idea && hasMore) return <State title="Loading more ideas" message="Looking for more public ideas." busy/>;
  if (!idea) return <State title="You’ve explored these ideas" message="There are no more loaded ideas in this discovery session." action={hasMore ? 'Load more' : 'Refresh'} onAction={() => hasMore ? void loadMore() : void loadFirst(true)} busy={refreshing || loadingMore}/>;

  const badgeLabel = (idea.category || idea.ideaType || 'IDEA').toUpperCase();
  const secondaryStage = idea.stage || (idea.ideaType && idea.category ? idea.ideaType : '');

  return <View style={styles.root}>
    <View style={styles.progressRow}><View style={styles.progressTrack}><View style={[styles.progressFill, total != null && total > 0 ? { width: `${Math.min(100, (passed.size / total) * 100)}%` } : styles.progressIndeterminate]}/></View><Text style={styles.progressText}>{progress}</Text></View>
    <View style={styles.deck}>
      <SwipeCardDeck itemKey={idea.id} passLabel="Pass" interestedLabel={idea.requestStatus === 'pending' ? 'Requested' : idea.requestStatus === 'accepted' ? 'Accepted' : 'Contribute'} canSwipeRight={canContribute} showDisabledRightAction rightDisabledReason={idea.isOwn ? 'Your idea' : idea.collaborationOpen ? idea.requestStatus === 'pending' ? 'Request pending' : 'Already accepted' : 'Collaboration closed'} disabled={submitting} onPass={passCurrent} onInterested={() => void quickCollaborate(idea)} onView={() => openDiscussion(idea)} viewLabel={idea.isOwn ? 'Manage Requests' : 'Discuss'} equalActions style={styles.frame}>
        <ScrollView style={styles.cardScroll} contentContainerStyle={[styles.card, { paddingHorizontal: width < 360 ? 18 : 22 }]} showsVerticalScrollIndicator={false}>
          <View style={styles.headerRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={`View ${idea.author.name}'s profile`} onPress={() => router.push(`/student/real/${idea.author.id}` as never)} style={styles.owner}>
              <Avatar uri={idea.author.avatarUrl || undefined} name={idea.author.name} size={42}/>
              <View style={styles.ownerCopy}>
                <Text style={styles.ownerName} numberOfLines={1}>{idea.author.name}</Text>
                <Text numberOfLines={1} style={styles.ownerInstitution}>{[idea.author.college, secondaryStage].filter(Boolean).join(' · ') || 'Campus innovator'}</Text>
              </View>
            </Pressable>
            <View style={styles.metaTop}>
              {idea.isOwn ? <View style={styles.ownBadge}><Text style={styles.ownBadgeText}>YOURS</Text></View> : null}
              <View style={styles.categoryBadge}><Text style={styles.categoryText} numberOfLines={1}>{badgeLabel}</Text></View>
            </View>
          </View>

          <View style={styles.headlineBlock}>
            <Text accessibilityRole="header" style={[styles.title, widePitch && styles.titleWide]} numberOfLines={3}>{idea.title}</Text>
            {idea.description && !descriptionIsRedundant ? <Text numberOfLines={3} style={styles.description}>{idea.description}</Text> : null}
          </View>

          {(idea.problemStatement || idea.proposedSolution) ? (
            <View style={[styles.pitchGrid, widePitch && styles.pitchGridRow]}>
              {idea.problemStatement ? (
                <View style={styles.pitchBox}>
                  <View style={styles.pitchEyebrowRow}><View style={styles.pitchDotMuted}/><Text style={styles.pitchEyebrowMuted}>THE PROBLEM</Text></View>
                  <Text numberOfLines={4} style={styles.highlightBody}>{idea.problemStatement}</Text>
                </View>
              ) : null}
              {idea.proposedSolution ? (
                <View style={styles.pitchBox}>
                  <View style={styles.pitchEyebrowRow}><View style={styles.pitchDotCrimson}/><Text style={styles.pitchEyebrow}>PROPOSED APPROACH</Text></View>
                  <Text numberOfLines={4} style={styles.highlightBody}>{idea.proposedSolution}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {rolePreview.length ? (
            <View style={styles.section}>
              <Text style={styles.label}>LOOKING FOR</Text>
              <View style={styles.roleWrap}>
                {rolePreview.map((item) => (
                  <View key={item} style={styles.roleBadge}>
                    <Ionicons name="person-add-outline" size={12} color={Colors.textMuted}/>
                    <Text numberOfLines={1} style={styles.roleBadgeText}>{item}</Text>
                  </View>
                ))}
                {hiddenRoles > 0 ? <View style={styles.moreBadge}><Text style={styles.moreBadgeText}>+{hiddenRoles} more</Text></View> : null}
              </View>
            </View>
          ) : null}

          <View style={styles.footer}>
            <View style={styles.statusPill}>
              <View style={[styles.statusDot, !idea.collaborationOpen && styles.statusClosed]}/>
              <Text style={styles.collabText}>{idea.collaborationOpen ? 'Open to collaborators' : 'Collaboration closed'}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={idea.isOwn ? 'View idea' : 'Read full idea'} onPress={() => router.push({ pathname: '/v2-content/[id]', params: { id: idea.id } } as never)} style={({ pressed }) => [styles.readMore, pressed && styles.readMorePressed]}>
              <Text numberOfLines={1} style={styles.readMoreText}>{idea.isOwn ? 'View idea' : 'Full pitch'}</Text>
              <Ionicons name="arrow-forward-outline" size={14} color={Colors.textPrimary}/>
            </Pressable>
          </View>
        </ScrollView>
      </SwipeCardDeck>
    </View>
    {error ? <Pressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.inlineError}><Text style={styles.inlineErrorText}>{error} Retry</Text></Pressable> : null}
    <Modal visible={Boolean(active)} transparent animationType="slide" onRequestClose={() => setActive(null)}>
      <View style={styles.scrim}><Pressable accessibilityRole="button" accessibilityLabel="Close contribution request" onPress={() => setActive(null)} style={StyleSheet.absoluteFill}/><View style={styles.sheet}>
        <View style={styles.sheetHead}><View style={{ flex: 1 }}><Text style={styles.sheetEyebrow}>CONTRIBUTE TO</Text><Text numberOfLines={2} style={styles.sheetTitle}>{active?.title}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setActive(null)} style={styles.close}><Ionicons name="close" size={20} color="#FFFFFF"/></Pressable></View>
        {active?.rolesNeeded.length ? <><Text style={styles.label}>AVAILABLE ROLE</Text><View style={styles.roleChoices}><Pressable accessibilityRole="radio" accessibilityState={{ checked: !role }} onPress={() => setRole('')} style={[styles.roleChoice, !role && styles.roleChoiceActive]}><Text style={[styles.roleText, !role && styles.roleTextActive]}>General</Text></Pressable>{active.rolesNeeded.map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: role === item }} onPress={() => setRole(item)} style={[styles.roleChoice, role === item && styles.roleChoiceActive]}><Text style={[styles.roleText, role === item && styles.roleTextActive]}>{item}</Text></Pressable>)}</View></> : null}
        <Text style={styles.label}>HOW WOULD YOU CONTRIBUTE?</Text><TextInput accessibilityLabel="Contribution message" value={message} onChangeText={setMessage} multiline maxLength={2000} placeholder="Share your relevant experience and what you could contribute…" placeholderTextColor={Colors.textMuted} style={styles.message}/>
        {requestError ? <Text accessibilityRole="alert" style={styles.requestError}>{requestError}</Text> : null}
        <Pressable accessibilityRole="button" disabled={submitting || !message.trim()} onPress={() => void submitContribution()} style={[styles.submit, (submitting || !message.trim()) && styles.disabled]}>{submitting ? <ActivityIndicator color="#FFFFFF"/> : <Text style={styles.submitText}>Send contribution request</Text>}</Pressable>
        <Text style={styles.helper}>The idea owner reviews your request. You are not added as a collaborator automatically.</Text>
      </View></View>
    </Modal>
  </View>;
}

function State({ title, message, action, onAction, busy }: { title: string; message: string; action?: string; onAction?: () => void; busy?: boolean }) {
  return <View style={styles.state}><View style={styles.stateIcon}>{busy ? <ActivityIndicator color={Colors.primary}/> : <Ionicons name="bulb-outline" size={23} color={Colors.textPrimary}/>}</View><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateText}>{message}</Text>{action && onAction ? <Pressable accessibilityRole="button" disabled={busy} onPress={onAction} style={styles.stateAction}><Text style={styles.stateActionText}>{action}</Text></Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  progressRow: { width: '100%', maxWidth: 760, minHeight: 24, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2, marginBottom: 4 },
  progressTrack: { flex: 1, height: 3, overflow: 'hidden', borderRadius: 2, backgroundColor: Colors.surfaceElevated },
  progressFill: { height: 3, borderRadius: 2, backgroundColor: Colors.primary },
  progressIndeterminate: { width: '28%' },
  progressText: { color: Colors.textMuted, fontSize: 11, fontVariant: ['tabular-nums'], textAlign: 'right' },
  deck: { flex: 1, minHeight: 0, width: '100%', maxWidth: 760, alignSelf: 'center' },
  frame: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 18, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.cardBorder },
  cardScroll: { flex: 1, minHeight: 0 },
  card: { paddingTop: 18, gap: 14, paddingBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  owner: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 11 },
  ownerCopy: { flex: 1, minWidth: 0, gap: 2 },
  ownerName: { color: Colors.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: Typography.bold },
  ownerInstitution: { color: Colors.textMuted, fontSize: 12, lineHeight: 16 },
  metaTop: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  ownBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: Colors.primarySubtle, borderWidth: 1, borderColor: Colors.primaryBorder },
  ownBadgeText: { color: Colors.primary, fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  categoryBadge: { maxWidth: 132, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.borderLight },
  categoryText: { color: Colors.textPrimary, fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  headlineBlock: { gap: 6 },
  title: { color: Colors.textPrimary, fontSize: 20, lineHeight: 27, fontWeight: Typography.bold, letterSpacing: -0.3 },
  titleWide: { fontSize: 24, lineHeight: 30 },
  description: { color: Colors.textSecondary, fontSize: 14, lineHeight: 21 },
  pitchGrid: { gap: 10 },
  pitchGridRow: { flexDirection: 'row' },
  pitchBox: { flex: 1, padding: 13, borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, gap: 6 },
  pitchEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pitchDotMuted: { width: 5, height: 5, borderRadius: 3, backgroundColor: Colors.textMuted },
  pitchDotCrimson: { width: 5, height: 5, borderRadius: 3, backgroundColor: Colors.primary },
  pitchEyebrowMuted: { color: Colors.textMuted, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, fontWeight: '700' },
  pitchEyebrow: { color: Colors.textPrimary, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, fontWeight: '700' },
  highlightBody: { color: Colors.textSecondary, fontSize: 13.5, lineHeight: 20 },
  section: { gap: 7 },
  label: { color: Colors.textMuted, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, fontWeight: '700' },
  roleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.borderLight },
  roleBadgeText: { color: Colors.textPrimary, fontSize: 12, lineHeight: 16, fontWeight: Typography.medium },
  moreBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  moreBadgeText: { color: Colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: Typography.medium },
  footer: { minHeight: 42, marginTop: 2, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statusPill: { flexShrink: 1, minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.accentGreen },
  statusClosed: { backgroundColor: Colors.textMuted },
  collabText: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.semiBold },
  readMore: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: 8, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.borderLight },
  readMorePressed: { opacity: 0.8 },
  readMoreText: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold },
  state: { flex: 1, minHeight: 190, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }, stateIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, stateTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.semiBold, textAlign: 'center' }, stateText: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 380 }, stateAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 17, borderRadius: 12, backgroundColor: Colors.white }, stateActionText: { color: Colors.textOnWhite, fontSize: 13, fontWeight: Typography.semiBold }, inlineError: { minHeight: 40, justifyContent: 'center', alignItems: 'center' }, inlineErrorText: { color: Colors.error, fontSize: 12 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, sheet: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 20, paddingBottom: 28, gap: 12, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surface, borderTopWidth: 1, borderColor: Colors.border }, sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12 }, sheetEyebrow: { color: Colors.primary, fontSize: 11, letterSpacing: 1, fontWeight: Typography.semiBold }, sheetTitle: { color: Colors.textPrimary, fontSize: 20, lineHeight: 25, fontWeight: Typography.semiBold, marginTop: 4 }, close: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, roleChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, roleChoice: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, roleChoiceActive: { backgroundColor: Colors.white, borderColor: Colors.white }, roleText: { color: Colors.textPrimary, fontSize: 12 }, roleTextActive: { color: Colors.textOnWhite, fontWeight: Typography.semiBold }, message: { minHeight: 110, maxHeight: 180, padding: 12, color: Colors.textPrimary, fontSize: 14, lineHeight: 20, textAlignVertical: 'top', borderRadius: 12, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border }, requestError: { color: Colors.error, fontSize: 13, lineHeight: 18 }, submit: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.primary }, disabled: { opacity: 0.55 }, submitText: { color: Colors.textOnPrimary, fontSize: 14, fontWeight: Typography.semiBold }, helper: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
