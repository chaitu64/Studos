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
      setIdeas(result.items);
      setCursor(result.nextCursor);
      setHasMore(result.hasMore);
      setTotal(result.total);
      setPassed(new Set());
      onCategoriesChange([...new Set(result.items.map((idea) => idea.category).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Ideas could not be loaded.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [category, onCategoriesChange, search]);

  useFocusEffect(useCallback(() => { void loadFirst(true); }, [loadFirst]));

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || !cursor) return;
    setLoadingMore(true);
    try {
      const result = await v2IdeaHubRepository.discover({ search, category: category === 'All' ? undefined : category, cursor, limit: pageSize });
      setIdeas((current) => {
        const seen = new Set(current.map((idea) => idea.id));
        return [...current, ...result.items.filter((idea) => !seen.has(idea.id))];
      });
      setCursor(result.nextCursor);
      setHasMore(result.hasMore);
      onCategoriesChange(result.items.map((idea) => idea.category).filter((value): value is string => Boolean(value)));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'More ideas could not be loaded.'); }
    finally { setLoadingMore(false); }
  }, [category, cursor, hasMore, loadingMore, onCategoriesChange, search]);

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

  return <View style={styles.root}>
    <View style={styles.progressRow}><View style={styles.progressTrack}><View style={[styles.progressFill, total != null && total > 0 ? { width: `${Math.min(100, (passed.size / total) * 100)}%` } : styles.progressIndeterminate]}/></View><Text style={styles.progressText}>{progress}</Text></View>
    <View style={styles.deck}>
      <SwipeCardDeck itemKey={idea.id} passLabel="Pass" interestedLabel={idea.requestStatus === 'pending' ? 'Requested' : idea.requestStatus === 'accepted' ? 'Accepted' : 'Contribute'} canSwipeRight={canContribute} showDisabledRightAction rightDisabledReason={idea.isOwn ? 'Your idea' : idea.collaborationOpen ? idea.requestStatus === 'pending' ? 'Request pending' : 'Already accepted' : 'Collaboration closed'} disabled={submitting} onPass={passCurrent} onInterested={() => void quickCollaborate(idea)} onView={() => openDiscussion(idea)} viewLabel={idea.isOwn ? 'Manage Requests' : 'Discuss'} equalActions style={styles.frame}>
        <ScrollView style={styles.cardScroll} contentContainerStyle={[styles.card, { paddingHorizontal: width < 360 ? 20 : 24 }]} showsVerticalScrollIndicator={false}>
          <View style={styles.metaTop}>
            {idea.isOwn ? <Text style={[styles.category, { color: '#F4B4B7', backgroundColor: '#512B32' }]}>Your Idea</Text> : null}
            {idea.category ? <Text style={styles.category}>{idea.category}</Text> : null}
            {idea.ideaType ? <Text style={styles.meta}>{idea.ideaType}</Text> : null}
            {idea.stage ? <Text style={styles.meta}>{idea.stage}</Text> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`View ${idea.author.name}'s profile`} onPress={() => router.push(`/student/real/${idea.author.id}` as never)} style={styles.owner}>
            <Avatar uri={idea.author.avatarUrl || undefined} name={idea.author.name} size={40}/>
            <View style={styles.ownerCopy}><Text style={styles.ownerName}>{idea.author.name}</Text>{idea.author.college ? <Text numberOfLines={1} style={styles.ownerInstitution}>{idea.author.college}</Text> : null}</View>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title} numberOfLines={3}>{idea.title}</Text>
          {idea.description && !descriptionIsRedundant ? <Text numberOfLines={3} style={styles.description}>{idea.description}</Text> : null}
          {idea.problemStatement ? <View style={[styles.section, styles.problemSection]}><Text style={styles.highlightLabel}>THE PROBLEM</Text><Text numberOfLines={3} style={styles.highlightBody}>{idea.problemStatement}</Text></View> : null}
          {idea.proposedSolution ? <View style={[styles.section, styles.approachSection]}><Text style={styles.highlightLabel}>PROPOSED APPROACH</Text><Text numberOfLines={3} style={styles.highlightBody}>{idea.proposedSolution}</Text></View> : null}
          {rolePreview.length ? <View style={styles.section}><Text style={styles.label}>LOOKING FOR</Text><View style={styles.roleRows}>
            <View style={styles.roleRow}>{rolePreview.slice(0, 2).map((item) => <Text key={item} numberOfLines={1} style={[styles.chip, styles.roleChip]}>{item}</Text>)}</View>
            {rolePreview.length > 2 || hiddenRoles > 0 ? <View style={styles.roleRow}>{rolePreview.slice(2, 4).map((item) => <Text key={item} numberOfLines={1} style={[styles.chip, styles.roleChip, hiddenRoles > 0 && styles.roleChipCompact]}>{item}</Text>)}{hiddenRoles > 0 ? <Text style={[styles.chip, styles.moreChip]}>+{hiddenRoles} more</Text> : null}</View> : null}
          </View></View> : null}
          <View style={styles.footer}><View style={styles.collaborationStatus}><View style={[styles.statusDot, !idea.collaborationOpen && styles.statusClosed]}/><Text style={styles.collabText}>{idea.collaborationOpen ? 'Open to collaboration' : 'Collaboration closed'}</Text></View>{idea.isOwn ? <Pressable accessibilityRole="button" accessibilityLabel="View idea" onPress={() => router.push({ pathname: '/v2-content/[id]', params: { id: idea.id } } as never)} style={styles.readMore}><Text numberOfLines={1} style={styles.readMoreText}>View Idea</Text><Ionicons name="arrow-forward-outline" size={14} color="#F07B80"/></Pressable> : <Pressable accessibilityRole="button" accessibilityLabel="Read full idea" onPress={() => router.push({ pathname: '/v2-content/[id]', params: { id: idea.id } } as never)} style={styles.readMore}><Text numberOfLines={1} style={styles.readMoreText}>Read full idea</Text><Ionicons name="arrow-forward-outline" size={14} color="#F07B80"/></Pressable>}</View>
        </ScrollView>
      </SwipeCardDeck>
    </View>
    {error ? <Pressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.inlineError}><Text style={styles.inlineErrorText}>{error} Retry</Text></Pressable> : null}
    <Modal visible={Boolean(active)} transparent animationType="slide" onRequestClose={() => setActive(null)}>
      <View style={styles.scrim}><Pressable accessibilityRole="button" accessibilityLabel="Close contribution request" onPress={() => setActive(null)} style={StyleSheet.absoluteFill}/><View style={styles.sheet}>
        <View style={styles.sheetHead}><View style={{ flex: 1 }}><Text style={styles.sheetEyebrow}>CONTRIBUTE TO</Text><Text numberOfLines={2} style={styles.sheetTitle}>{active?.title}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setActive(null)} style={styles.close}><Ionicons name="close" size={20} color="#FFFFFF"/></Pressable></View>
        {active?.rolesNeeded.length ? <><Text style={styles.label}>AVAILABLE ROLE</Text><View style={styles.roleChoices}><Pressable accessibilityRole="radio" accessibilityState={{ checked: !role }} onPress={() => setRole('')} style={[styles.roleChoice, !role && styles.roleChoiceActive]}><Text style={styles.roleText}>General</Text></Pressable>{active.rolesNeeded.map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: role === item }} onPress={() => setRole(item)} style={[styles.roleChoice, role === item && styles.roleChoiceActive]}><Text style={styles.roleText}>{item}</Text></Pressable>)}</View></> : null}
        <Text style={styles.label}>HOW WOULD YOU CONTRIBUTE?</Text><TextInput accessibilityLabel="Contribution message" value={message} onChangeText={setMessage} multiline maxLength={2000} placeholder="Share your relevant experience and what you could contribute…" placeholderTextColor="#858A98" style={styles.message}/>
        {requestError ? <Text accessibilityRole="alert" style={styles.requestError}>{requestError}</Text> : null}
        <Pressable accessibilityRole="button" disabled={submitting || !message.trim()} onPress={() => void submitContribution()} style={[styles.submit, (submitting || !message.trim()) && styles.disabled]}>{submitting ? <ActivityIndicator color="#FFFFFF"/> : <Text style={styles.submitText}>Send contribution request</Text>}</Pressable>
        <Text style={styles.helper}>The idea owner reviews your request. You are not added as a collaborator automatically.</Text>
      </View></View>
    </Modal>
  </View>;
}

function State({ title, message, action, onAction, busy }: { title: string; message: string; action?: string; onAction?: () => void; busy?: boolean }) {
  return <View style={styles.state}><View style={styles.stateIcon}>{busy ? <ActivityIndicator color="#E65B61"/> : <Ionicons name="bulb-outline" size={23} color="#E65B61"/>}</View><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateText}>{message}</Text>{action && onAction ? <Pressable accessibilityRole="button" disabled={busy} onPress={onAction} style={styles.stateAction}><Text style={styles.stateActionText}>{action}</Text></Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 }, progressRow: { width: '100%', maxWidth: 760, minHeight: 26, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 2 }, progressTrack: { flex: 1, height: 3, overflow: 'hidden', borderRadius: 2, backgroundColor: '#292C38' }, progressFill: { height: 3, borderRadius: 2, backgroundColor: '#E65B61' }, progressIndeterminate: { width: '28%' }, progressText: { color: '#A4A9B6', fontSize: 11, minWidth: 94, textAlign: 'right' }, deck: { flex: 1, minHeight: 0, width: '100%', maxWidth: 760, alignSelf: 'center' }, frame: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 20, backgroundColor: '#191B25', borderColor: '#292C38' },
  cardScroll: { flex: 1, minHeight: 0 }, card: { paddingTop: 17, gap: 12, paddingBottom: 14 }, metaTop: { minHeight: 26, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }, category: { color: '#F07B80', fontSize: 10, fontWeight: Typography.semiBold, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: '#38262B', overflow: 'hidden' }, meta: { color: '#A4A9B6', fontSize: 10, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: '#252833', overflow: 'hidden' }, owner: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }, ownerCopy: { flex: 1, minWidth: 0, gap: 2 }, ownerName: { color: '#FFFFFF', fontSize: 13, lineHeight: 17, fontWeight: Typography.semiBold }, ownerInstitution: { color: '#9EA3B1', fontSize: 11, lineHeight: 15 }, title: { color: '#FFFFFF', fontSize: 24, lineHeight: 30, fontWeight: Typography.bold }, description: { color: '#B7BBC6', fontSize: 13, lineHeight: 19 }, section: { gap: 5 }, problemSection: { paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: Colors.primary }, approachSection: { paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: Colors.primaryBorder }, highlightLabel: { color: Colors.primary, fontSize: 10, lineHeight: 14, letterSpacing: 0.8, fontWeight: Typography.bold }, highlightBody: { color: '#F2F3F6', fontSize: 14, lineHeight: 21 }, label: { color: '#9FA4B2', fontSize: 9, lineHeight: 13, letterSpacing: 0.9, fontWeight: Typography.semiBold }, body: { color: '#D2D4DC', fontSize: 13, lineHeight: 19 }, collabText: { color: '#C8CBD4', fontSize: 11, fontWeight: Typography.medium }, roleRows: { gap: 5 }, roleRow: { flexDirection: 'row', gap: 6 }, chip: { color: '#E1E2E8', fontSize: 11, lineHeight: 15, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9, backgroundColor: '#292C38', overflow: 'hidden' }, roleChip: { flex: 1, maxWidth: '49%' }, roleChipCompact: { maxWidth: '32%' }, moreChip: { flexShrink: 0, color: '#F1A0A4', backgroundColor: '#38262B' }, footer: { minHeight: 42, marginTop: 1, paddingTop: 9, borderTopWidth: 1, borderTopColor: '#30333E', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, collaborationStatus: { minHeight: 30, flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7 }, statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#E65B61' }, statusClosed: { backgroundColor: '#757B89' }, readMore: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 6 }, readMoreText: { color: '#F07B80', fontSize: 11, fontWeight: Typography.semiBold },
  state: { flex: 1, minHeight: 190, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }, stateIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#27242D' }, stateTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: Typography.semiBold, textAlign: 'center' }, stateText: { color: '#A4A9B6', fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 380 }, stateAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 17, borderRadius: 12, backgroundColor: '#6D292E' }, stateActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: Typography.semiBold }, inlineError: { minHeight: 40, justifyContent: 'center', alignItems: 'center' }, inlineErrorText: { color: '#F18A8F', fontSize: 12 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.62)' }, sheet: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 20, paddingBottom: 28, gap: 12, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#191B25' }, sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12 }, sheetEyebrow: { color: '#E65B61', fontSize: 10, letterSpacing: 1, fontWeight: Typography.semiBold }, sheetTitle: { color: '#FFFFFF', fontSize: 19, lineHeight: 25, fontWeight: Typography.semiBold, marginTop: 4 }, close: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#292C38' }, roleChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, roleChoice: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#292C38' }, roleChoiceActive: { backgroundColor: '#6D292E' }, roleText: { color: '#FFFFFF', fontSize: 12 }, message: { minHeight: 110, maxHeight: 180, padding: 12, color: '#FFFFFF', fontSize: 14, lineHeight: 20, textAlignVertical: 'top', borderRadius: 12, backgroundColor: '#10121A' }, requestError: { color: '#F18A8F', fontSize: 13, lineHeight: 18 }, submit: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E65B61' }, disabled: { opacity: 0.55 }, submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: Typography.semiBold }, helper: { color: '#A4A9B6', fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
