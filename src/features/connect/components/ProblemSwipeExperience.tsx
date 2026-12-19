import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Avatar } from '@/components/ui/Avatar';
import { Colors, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { studentCommunityService, type StudentProblem } from '@/services/studentCommunityService';
import { SwipeCardDeck } from '@/components/discovery/SwipeCardDeck';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import { v2CollaborationRepository } from '@/services/v2/collaboration/v2CollaborationRepository';
import { v2ProfileDirectoryRepository, type V2DirectoryProfile } from '@/services/v2/profile/v2ProfileDirectoryRepository';
import type { V2FeedCursor } from '@/services/v2/content/v2FeedRepository';
import { rankByProfile } from '@/features/connect/utils/profileRelevance';
import { appAlert } from '@/utils/appAlert';

type Perspective = 'discover' | 'mine' | 'offers';
type OfferRow = { id: string; problem_id: string; author_id: string; title: string | null; body: string; status: string; created_at: string; submission_type: string; proposed_reward_amount: number | null; proposed_reward_description: string | null; estimated_delivery_days: number | null; proposed_approach: string | null; evidence_url: string | null; availability_note: string | null; proposal_status: string | null };
const detailsUnavailable = 'Secure bounty offer and agreement operations are not deployed. Your draft is not sent or saved.';
const DEFAULT_COLLABORATION_MESSAGE = 'I would like to help solve your problem.';
const dateLabel = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
const moneyLabel = (amount: number, currency: string) => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: /^[A-Z]{3}$/.test(currency) ? currency : 'INR', maximumFractionDigits: 0 }).format(amount); }
  catch { return `${currency || 'INR'} ${amount.toLocaleString()}`; }
};
const rewardLabel = (problem: StudentProblem) => {
  if (problem.rewardType === 'money') {
    if (problem.rewardAmount == null) return problem.rewardNegotiable ? 'Reward negotiable' : 'Monetary reward';
    const amount = moneyLabel(problem.rewardAmount, problem.rewardCurrency || 'INR');
    return `${amount}${problem.rewardNegotiable ? ' · Negotiable' : ''}`;
  }
  const labels: Record<string, string> = { free: 'Community help', skill_exchange: 'Skill exchange', favor: 'Favor offered', community_help: 'Community help' };
  return labels[problem.rewardType] || problem.rewardDescription || 'Reward details unavailable';
};
const timeAgo = (value: string) => {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const days = Math.floor(elapsed / 86400000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
};

export function ProblemSwipeExperience({ search = '' }: { search?: string }) {
  const { user } = useApp();
  const { width } = useWindowDimensions();
  const compact = width < 390;
  const [perspective, setPerspective] = useState<Perspective>('discover');
  const [problems, setProblems] = useState<StudentProblem[]>([]);
  const [nextCursor, setNextCursor] = useState<V2FeedCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [mine, setMine] = useState<StudentProblem[]>([]);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [incomingOffers, setIncomingOffers] = useState<Map<string, OfferRow[]>>(new Map());
  const [solverProfiles, setSolverProfiles] = useState<Map<string, V2DirectoryProfile>>(new Map());
  const [offerProblems, setOfferProblems] = useState<Map<string, StudentProblem>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passed, setPassed] = useState<Set<string>>(new Set());
  const [collaborationStatuses, setCollaborationStatuses] = useState<Record<string, string>>({});
  const [requestBusy, setRequestBusy] = useState(false);
  const [selected, setSelected] = useState<StudentProblem | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [offerTarget, setOfferTarget] = useState<StudentProblem | null>(null);
  const [approach, setApproach] = useState('');
  const [quote, setQuote] = useState('');
  const [days, setDays] = useState('');
  const [availability, setAvailability] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [category, setCategory] = useState('All');
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [domain, setDomain] = useState('');
  const [context, setContext] = useState('');
  const [expected, setExpected] = useState('');
  const [skills, setSkills] = useState('');
  const loadingMoreRef = useRef(false);
  const recommendationProfile = useMemo(() => ({
    skills: user.skills,
    interests: user.interests,
    shortBio: user.shortBio,
    goals: user.goals,
  }), [user.skills, user.interests, user.shortBio, user.goals]);

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    setError('');
    try {
      const [discovered, own] = await Promise.all([
        studentCommunityService.problemsPage(null, 20),
        user.id ? studentCommunityService.problemsByAuthor(user.id) : Promise.resolve([]),
      ]);
      setProblems(discovered.items);
      setNextCursor(discovered.nextCursor);
      setHasMore(discovered.hasMore);
      setMine(own);
        if (own.length) {
          const { data: incomingData, error: incomingError } = await v2ReadRepository.schema().from('problem_solutions')
            .select('id,problem_id,author_id,title,body,status,created_at,submission_type,proposed_reward_amount,proposed_reward_description,estimated_delivery_days,proposed_approach,evidence_url,availability_note,proposal_status')
            .in('problem_id', own.map((item) => item.id)).order('created_at', { ascending: false }).limit(200);
          if (incomingError) throw incomingError;
          const incoming = (incomingData || []) as unknown as OfferRow[];
          setIncomingOffers(new Map(own.map((item) => [item.id, incoming.filter((row) => row.problem_id === item.id)])));
          setSolverProfiles(await v2ProfileDirectoryRepository.byAuthIds([...new Set(incoming.map((row) => row.author_id))]));
        } else { setIncomingOffers(new Map()); setSolverProfiles(new Map()); }
      if (user.id) {
        const { data, error: queryError } = await v2ReadRepository.schema().from('problem_solutions')
          .select('id,problem_id,author_id,title,body,status,created_at,submission_type,proposed_reward_amount,proposed_reward_description,estimated_delivery_days,proposed_approach,evidence_url,availability_note,proposal_status')
          .eq('author_id', user.id).order('created_at', { ascending: false }).limit(100);
        if (queryError) throw queryError;
        const ownOffers = (data || []) as unknown as OfferRow[];
        setOffers(ownOffers);
        const ids = [...new Set(ownOffers.map((row) => row.problem_id))];
        const related = ids.length ? await studentCommunityService.problemsByIds(ids) : [];
        setOfferProblems(new Map(related.map((problem) => [problem.id, problem])));
      } else { setOffers([]); setOfferProblems(new Map()); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Problems could not be loaded.'); }
    finally { setLoading(false); }
  }, [user.id]);
  useEffect(() => { const timer = setTimeout(() => { void load(true); }, 0); return () => clearTimeout(timer); }, [load]);

  const categories = useMemo(() => ['All', ...new Set(problems.map((item) => item.category.trim()).filter(Boolean))], [problems]);
  const discoverable = useMemo(() => rankByProfile(problems.filter((item) => item.authorId !== user.id && item.status === 'open' && ['open', 'reviewing'].includes(item.bountyStatus) && item.visibility === 'public')
    .filter((item) => category === 'All' || item.category === category)
    .filter((item) => !search.trim() || `${item.title} ${item.description} ${item.category} ${item.skillsNeeded.join(' ')}`.toLowerCase().includes(search.trim().toLowerCase())),
  recommendationProfile, (item) => ({
    skills: item.skillsNeeded,
    tags: [...item.tags, item.category],
    text: [item.title, item.description, item.context, item.expectedSolution],
  })), [category, problems, recommendationProfile, search, user.id]);
  const pendingDiscoveries = useMemo(() => discoverable.filter((item) => !passed.has(item.id) && collaborationStatuses[item.id] !== 'pending' && collaborationStatuses[item.id] !== 'accepted'), [collaborationStatuses, discoverable, passed]);
  const current = pendingDiscoveries[0];
  const pass = (id: string) => setPassed((prior) => new Set(prior).add(id));
  const loadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loading || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true); setError('');
    try {
      const page = await studentCommunityService.problemsPage(nextCursor, 20);
      setProblems((currentRows) => {
        const existingIds = new Set(currentRows.map((item) => item.id));
        return [...currentRows, ...page.items.filter((item) => !existingIds.has(item.id))];
      });
      setNextCursor(page.nextCursor); setHasMore(page.hasMore);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'More problems could not be loaded.'); }
    finally { loadingMoreRef.current = false; setLoadingMore(false); }
  }, [hasMore, loading, nextCursor]);
  useEffect(() => {
    if (perspective !== 'discover' || !hasMore || loading || loadingMore || pendingDiscoveries.length > 3) return;
    const timer = setTimeout(() => { void loadMore(); }, 0);
    return () => clearTimeout(timer);
  }, [hasMore, loadMore, loading, loadingMore, pendingDiscoveries.length, perspective]);
  const openDetails = (item: StudentProblem) => { setSelected(item); setEditMode(false); setEditTitle(item.title); setEditDescription(item.description); };
  const saveBasicEdit = async () => {
    if (!selected || editBusy) return;
    setEditBusy(true);
    try {
      await studentCommunityService.updateProblem(selected.id, { title: editTitle, description: editDescription, context: '', expectedSolution: '', attachments: [], category: '', tags: [], skillsNeeded: [] });
      const updated = await studentCommunityService.problem(selected.id);
      setSelected(updated); setMine((currentRows) => currentRows.map((item) => item.id === updated.id ? updated : item)); setEditMode(false);
    } catch (cause) { appAlert('Could not update problem', cause instanceof Error ? cause.message : 'Please retry.'); }
    finally { setEditBusy(false); }
  };
  const reportProblem = (item: StudentProblem) => appAlert('Report this problem', 'Your report is sent privately to the StudOS moderation team.', [
    ...(['spam', 'misleading', 'inappropriate', 'other'] as const).map((reason) => ({ text: reason[0].toUpperCase() + reason.slice(1), onPress: () => { void studentCommunityService.reportProblem(item.id, reason).then(() => appAlert('Report sent', 'Thank you for helping keep StudOS safe.')).catch((cause) => appAlert('Could not send report', cause instanceof Error ? cause.message : 'Please retry.')); } })),
    { text: 'Cancel', style: 'cancel' },
  ]);
  const requestCollaboration = async (item: StudentProblem) => {
    if (requestBusy || item.authorId === user.id) return;
    const id = item.id.replace(/^v2:/, '');
    setRequestBusy(true);
    try {
      const target = { source: 'v2' as const, id, contentType: 'problem' as const };
      const availability = await v2CollaborationRepository.availability(target);
      if (!availability?.open) throw new Error('This problem is no longer accepting collaboration requests.');
      const existing = await v2CollaborationRepository.status(target);
      if (existing && ['pending', 'accepted'].includes(existing.status)) {
        setCollaborationStatuses(rows => ({ ...rows, [item.id]: existing.status }));
        throw new Error(`Your request is already ${existing.status}.`);
      }
      await v2CollaborationRepository.submit(target, null, DEFAULT_COLLABORATION_MESSAGE);
      const saved = await v2CollaborationRepository.status(target);
      if (!saved || saved.status !== 'pending') throw new Error('Request submitted but could not be verified. Refresh to check its status.');
      setCollaborationStatuses(rows => ({ ...rows, [item.id]: saved.status }));
    } catch (cause) {
      if (__DEV__) console.warn('[Problem collaboration] Request failed.', cause);
      appAlert('Request not sent', 'Your request could not be sent. Please try again.');
    } finally { setRequestBusy(false); }
  };
  const closeOffer = () => setOfferTarget(null);
  const publishBasicProblem = async () => {
    if (createBusy) return;
    if (!title.trim() || !description.trim() || !domain.trim()) { setCreateError('Add a title, description and domain to continue.'); return; }
    setCreateBusy(true); setCreateError('');
    try {
      await studentCommunityService.createProblem({ title: title.trim(), description: description.trim(), category: domain.trim(), context: context.trim(), expectedSolution: expected.trim(), skillsNeeded: skills.split(',').map((item) => item.trim()).filter(Boolean), tags: [] });
      setCreateOpen(false); setTitle(''); setDescription(''); setDomain(''); setContext(''); setExpected(''); setSkills('');
      await load(); setPerspective('mine');
    } catch (cause) { setCreateError(cause instanceof Error ? cause.message : 'Your problem could not be published.'); }
    finally { setCreateBusy(false); }
  };

  return <View style={s.root}>
    <View style={s.modeRow}>{([['discover', 'Discover'], ['mine', 'My Problems'], ['offers', 'My Offers']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: perspective === key }} onPress={() => setPerspective(key)} style={[s.mode, perspective === key && s.modeSelected]}><Text style={[s.modeText, perspective === key && s.modeTextSelected]}>{label}</Text></Pressable>)}</View>
    <View style={s.headingRow}><View style={s.headingCopy}><Text style={s.heading}>{perspective === 'discover' ? 'Find problems worth solving' : perspective === 'mine' ? 'Problems you posted' : 'Offers you sent'}</Text><Text style={s.subheading}>{perspective === 'discover' ? 'Build something useful. Make a thoughtful offer.' : perspective === 'mine' ? 'Review real solutions and track their status.' : 'See the problems you have responded to.'}</Text></View>{perspective === 'discover' ? <View style={s.headingActions}><Pressable accessibilityRole="button" accessibilityLabel="Filter problems by domain" onPress={() => setFilterOpen(true)} style={s.filter}><Ionicons name="options-outline" size={20} color={Colors.textPrimary}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Post a problem" onPress={() => { setCreateError(''); setCreateOpen(true); }} style={[s.filter, s.add]}><Ionicons name="add" size={23} color={Colors.textOnPrimary}/></Pressable></View> : perspective === 'mine' ? <Pressable accessibilityRole="button" accessibilityLabel="Post a problem" onPress={() => { setCreateError(''); setCreateOpen(true); }} style={[s.filter, s.add]}><Ionicons name="add" size={23} color={Colors.textOnPrimary}/></Pressable> : null}</View>

    {perspective === 'discover' ? <View style={s.deckArea}>
      {loading ? <State title="Loading problems" message="Finding public problems you can help solve." busy/> : error ? <State title="Problems could not be loaded" message={error} action="Retry" onAction={() => void load(true)}/> : current ? <View style={s.deck}>
        <SwipeCardDeck itemKey={current.id} passLabel="Pass" interestedLabel="Request help" disabled={requestBusy} onPass={() => pass(current.id)} onInterested={() => void requestCollaboration(current)} onView={() => openDetails(current)} viewLabel="View details" style={s.deckCard}>
          <ScrollView contentContainerStyle={[s.cardContent, compact && s.cardContentCompact]} showsVerticalScrollIndicator={false} nestedScrollEnabled>
            <ProblemCard problem={current} compact={compact} onOwner={() => router.push(`/student/real/${current.authorId}` as never)}/>
          </ScrollView>
        </SwipeCardDeck>
        <Text style={s.counter}>{discoverable.filter((item) => !passed.has(item.id)).length} problems to explore</Text>
      </View> : discoverable.length === 0 && hasMore ? <State title="More problems available" message="Continue loading public problems to find one that matches." action="Load more" onAction={() => void loadMore()}/> : discoverable.length === 0 ? <State title="No open problems yet" message="Public problems with an open status will appear here. You can post a problem for the community from My Problems." action="My Problems" onAction={() => setPerspective('mine')}/> : hasMore ? <State title="More problems available" message="You’ve reviewed this page. Load the next set to continue." action="Load more" onAction={() => void loadMore()}/> : <State title="You’ve seen every problem" message="Start again to review the current open problems." action="Start again" onAction={() => { setPassed(new Set()); void load(true); }}/>}</View> : null}

    {perspective === 'mine' ? <ScrollView style={s.listScroll} contentContainerStyle={s.list} refreshControl={undefined}>
      {loading ? <State title="Loading your problems" message="" busy/> : error && !mine.length ? <State title="Your problems could not be loaded" message={error} action="Retry" onAction={() => void load(true)}/> : mine.length ? mine.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Open ${item.title}`} onPress={() => openDetails(item)} style={s.ownerCard}><View style={s.ownerTop}><Text style={s.ownerTitle} numberOfLines={2}>{item.title}</Text><Text style={s.ownerReward}>{rewardLabel(item)}</Text></View><Text style={s.ownerMeta}>{item.status} · {item.category || 'Domain not specified'}{item.deadlineAt ? ` · Due ${dateLabel(item.deadlineAt)}` : ''}</Text><View style={s.ownerBottom}><Text style={s.ownerMeta}>{(incomingOffers.get(item.id) || []).length} active proposals</Text><Text style={s.ownerLink}>View problem and offers</Text></View></Pressable>) : <State title="No problems posted yet" message="Describe a real challenge and invite the student community to help." action="Post a problem" onAction={() => setCreateOpen(true)}/>}
    </ScrollView> : null}

    {perspective === 'offers' ? <ScrollView style={s.listScroll} contentContainerStyle={s.list}>
      {loading ? <State title="Loading your offers" message="" busy/> : error && !offers.length ? <State title="Your offers could not be loaded" message={error} action="Retry" onAction={() => void load(true)}/> : offers.length ? offers.map((offer) => {
        const problem = offerProblems.get(offer.problem_id);
        return <View key={offer.id} style={s.ownerCard}><Text style={s.ownerTitle}>{problem?.title || 'Problem unavailable'}</Text><Text style={s.ownerMeta}>Status: {offer.proposal_status || offer.status}</Text>{offer.proposed_reward_amount != null ? <Text style={s.offerQuote}>{offer.proposed_reward_amount.toLocaleString()} {problem?.rewardCurrency || ''}</Text> : offer.proposed_reward_description ? <Text style={s.ownerMeta}>{offer.proposed_reward_description}</Text> : null}{offer.estimated_delivery_days != null ? <Text style={s.ownerMeta}>Estimated delivery: {offer.estimated_delivery_days} days</Text> : null}<Text style={s.body}>{offer.proposed_approach || offer.body}</Text><Text style={s.ownerMeta}>{problem?.selectedSolutionId === offer.id ? 'Selected' : offer.status === 'active' ? 'Active offer' : offer.status}</Text></View>;
      }) : <State title="No offers yet" message="Offers you send for open problems will appear here."/>}
    </ScrollView> : null}

    <Modal visible={Boolean(selected)} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={() => setSelected(null)}>
      <View style={s.modalRoot}><View style={s.modalHeader}><Text style={s.modalTitle}>Problem details</Text><Pressable accessibilityRole="button" accessibilityLabel="Close problem details" onPress={() => setSelected(null)} style={s.close}><Ionicons name="close" size={24} color={Colors.textPrimary}/></Pressable></View>
        {selected ? <ScrollView contentContainerStyle={s.detailContent} showsVerticalScrollIndicator={false}><ProblemCard problem={selected} onOwner={() => router.push(`/student/real/${selected.authorId}` as never)}/><Section title="Overview"><Info label="Background" value={selected.context}/><Info label="Success criteria" value={selected.successCriteria}/></Section><Section title="Requirements"><Info label="Deliverables" value={selected.deliverables}/><Info label="Constraints" value={selected.constraints}/><Info label="Deadline" value={dateLabel(selected.deadlineAt)}/><Info label="Expected outcome" value={selected.expectedSolution}/></Section><Section title="Reward"><Info label="Offer" value={rewardLabel(selected)}/><Info label="Reward terms" value={selected.rewardDescription}/><Text style={s.note}>StudOS does not hold or guarantee external payments. Agree on terms directly before work begins.</Text></Section><Section title="About the owner"><Pressable accessibilityRole="button" onPress={() => router.push(`/student/real/${selected.authorId}` as never)} style={s.profileButton}><Avatar uri={selected.author.avatar} name={selected.author.name} size={40}/><View><Text style={s.profileName}>{selected.author.name}</Text><Text style={s.ownerMeta}>{selected.author.college || 'Institution not shared'}</Text></View></Pressable>{selected.authorId === user.id ? <><Pressable accessibilityRole="button" onPress={() => setEditMode((value) => !value)} style={s.editAction}><Text style={s.ownerLink}>{editMode ? 'Cancel edit' : 'Edit title and description'}</Text></Pressable>{editMode ? <><TextInput value={editTitle} onChangeText={setEditTitle} accessibilityLabel="Edit problem title" style={s.input}/><TextInput value={editDescription} onChangeText={setEditDescription} accessibilityLabel="Edit problem description" multiline style={[s.input, s.multiline]}/><Pressable accessibilityRole="button" disabled={editBusy} onPress={() => void saveBasicEdit()} style={s.submit}>{editBusy ? <ActivityIndicator color="#FFFFFF"/> : <Text style={s.submitText}>Save changes</Text>}</Pressable></> : null}</> : <Pressable accessibilityRole="button" onPress={() => reportProblem(selected)} style={s.editAction}><Text style={s.ownerLink}>Report problem</Text></Pressable>}</Section>{selected.authorId === user.id ? <Section title={`Incoming proposals · ${(incomingOffers.get(selected.id) || []).length}`}><Text style={s.note}>Proposals are read through existing row security. Selecting a solver and confirming bounty terms are unavailable until secure bounty RPCs are deployed.</Text>{(incomingOffers.get(selected.id) || []).map((offer) => { const profile = solverProfiles.get(offer.author_id); const name = [profile?.first_name, profile?.middle_name, profile?.last_name].filter(Boolean).join(' ') || 'Student profile unavailable'; return <View key={offer.id} style={s.offerCard}><View style={s.profileButton}><Avatar uri={profile?.avatar_url || ''} name={name} size={40}/><View><Text style={s.profileName}>{name}</Text><Text style={s.ownerMeta}>{profile?.college || profile?.branch || 'Public profile details unavailable'}</Text></View></View><Text style={s.body}>{offer.proposed_approach || offer.body}</Text>{offer.proposed_reward_amount != null ? <Text style={s.offerQuote}>{moneyLabel(offer.proposed_reward_amount, selected.rewardCurrency || 'INR')}</Text> : offer.proposed_reward_description ? <Text style={s.ownerMeta}>{offer.proposed_reward_description}</Text> : null}{offer.estimated_delivery_days != null ? <Text style={s.ownerMeta}>Estimated delivery: {offer.estimated_delivery_days} days</Text> : null}{offer.availability_note ? <Text style={s.ownerMeta}>Availability: {offer.availability_note}</Text> : null}{offer.evidence_url && /^https:\/\//i.test(offer.evidence_url) ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(offer.evidence_url!)} style={s.evidence}><Text style={s.ownerLink}>Open public evidence</Text></Pressable> : null}<Text style={s.ownerMeta}>Status: {offer.proposal_status || offer.status}</Text></View>; })}</Section> : null}</ScrollView> : null}
      </View>
    </Modal>

    <Modal visible={Boolean(offerTarget)} transparent animationType="slide" onRequestClose={closeOffer}><View style={s.scrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheet}><View style={s.modalHeader}><View><Text style={s.modalTitle}>Make an offer</Text><Text numberOfLines={1} style={s.ownerMeta}>{offerTarget?.title}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Cancel offer" onPress={closeOffer} style={s.close}><Ionicons name="close" size={24} color={Colors.textPrimary}/></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}><Text style={s.fieldLabel}>HOW WOULD YOU SOLVE THIS?</Text><TextInput multiline value={approach} onChangeText={setApproach} placeholder="Outline your approach" placeholderTextColor={Colors.textMuted} style={[s.input, s.multiline]}/>{offerTarget?.rewardType === 'money' ? <><Text style={s.fieldLabel}>YOUR OFFER ({offerTarget.rewardCurrency})</Text><TextInput editable={offerTarget.rewardNegotiable} keyboardType="decimal-pad" value={quote} onChangeText={setQuote} placeholder="Amount" placeholderTextColor={Colors.textMuted} style={s.input}/></> : offerTarget?.rewardType === 'skill_exchange' || offerTarget?.rewardType === 'favor' ? <><Text style={s.fieldLabel}>WHAT CAN YOU OFFER?</Text><TextInput value={quote} onChangeText={setQuote} placeholder="Describe the exchange" placeholderTextColor={Colors.textMuted} style={s.input}/></> : null}<Text style={s.fieldLabel}>ESTIMATED DELIVERY (DAYS)</Text><TextInput keyboardType="number-pad" value={days} onChangeText={setDays} placeholder="Days" placeholderTextColor={Colors.textMuted} style={s.input}/><Text style={s.fieldLabel}>AVAILABILITY</Text><TextInput value={availability} onChangeText={setAvailability} placeholder="When can you work on this?" placeholderTextColor={Colors.textMuted} style={s.input}/><Text style={s.fieldLabel}>OPTIONAL PUBLIC PROJECT OR PORTFOLIO URL</Text><TextInput value={evidenceUrl} onChangeText={setEvidenceUrl} keyboardType="url" autoCapitalize="none" placeholder="https://" placeholderTextColor={Colors.textMuted} style={s.input}/><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: acknowledged }} onPress={() => setAcknowledged((value) => !value)} style={s.checkRow}><Ionicons name={acknowledged ? 'checkbox' : 'square-outline'} size={20} color={acknowledged ? Colors.primary : Colors.textMuted}/><Text style={s.body}>I have reviewed the requirements and proposed terms.</Text></Pressable><Text style={s.blocked}>{detailsUnavailable}</Text><Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} disabled style={[s.submit, s.disabled]}><Text style={s.submitText}>Offer submission unavailable</Text></Pressable><Pressable accessibilityRole="button" onPress={closeOffer} style={s.cancel}><Text style={s.ownerMeta}>Cancel</Text></Pressable></ScrollView></KeyboardAvoidingView></View></Modal>

    <Modal visible={filterOpen} transparent animationType="fade" onRequestClose={() => setFilterOpen(false)}><View style={s.scrim}><View style={s.filterSheet}><View style={s.modalHeader}><Text style={s.modalTitle}>Filter by domain</Text><Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={() => setFilterOpen(false)} style={s.close}><Ionicons name="close" size={22} color={Colors.textPrimary}/></Pressable></View><ScrollView horizontal contentContainerStyle={s.chips}>{categories.map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: category === value }} onPress={() => { setCategory(value); setPassed(new Set()); }} style={[s.chip, category === value && s.chipSelected]}><Text style={[s.chipText, category === value && s.chipTextSelected]}>{value}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" onPress={() => setFilterOpen(false)} style={s.submit}><Text style={s.submitText}>Done</Text></Pressable></View></View></Modal>

    <Modal visible={createOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { if (!createBusy) setCreateOpen(false); }}><View style={s.modalRoot}><View style={s.modalHeader}><View><Text style={s.modalTitle}>Post a problem</Text><Text style={s.ownerMeta}>A free community problem using the existing V2 publish contract</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close problem form" disabled={createBusy} onPress={() => setCreateOpen(false)} style={s.close}><Ionicons name="close" size={24} color={Colors.textPrimary}/></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}><Text style={s.fieldLabel}>DESCRIBE THE PROBLEM</Text><TextInput value={title} onChangeText={setTitle} placeholder="Problem title" placeholderTextColor={Colors.textMuted} style={s.input}/><TextInput multiline value={description} onChangeText={setDescription} placeholder="What needs solving?" placeholderTextColor={Colors.textMuted} style={[s.input, s.multiline]}/><Text style={s.fieldLabel}>DOMAIN</Text><TextInput value={domain} onChangeText={setDomain} placeholder="e.g. Accessibility" placeholderTextColor={Colors.textMuted} style={s.input}/><Text style={s.fieldLabel}>BACKGROUND</Text><TextInput multiline value={context} onChangeText={setContext} placeholder="Relevant context" placeholderTextColor={Colors.textMuted} style={[s.input, s.multiline]}/><Text style={s.fieldLabel}>EXPECTED OUTCOME</Text><TextInput multiline value={expected} onChangeText={setExpected} placeholder="What would a useful solution include?" placeholderTextColor={Colors.textMuted} style={[s.input, s.multiline]}/><Text style={s.fieldLabel}>REQUIRED SKILLS · COMMA SEPARATED</Text><TextInput value={skills} onChangeText={setSkills} placeholder="Research, React Native" placeholderTextColor={Colors.textMuted} style={s.input}/>{createError ? <Text style={s.error}>{createError}</Text> : null}<Text style={s.note}>This existing publish contract stores a free community problem. Bounty fields, deadlines and reward terms cannot be saved until a secure V2 problem-publish operation is deployed.</Text><Pressable accessibilityRole="button" disabled={createBusy} onPress={() => void publishBasicProblem()} style={[s.submit, createBusy && s.disabled]}>{createBusy ? <ActivityIndicator color="#FFFFFF"/> : <Text style={s.submitText}>Publish problem</Text>}</Pressable></ScrollView></View></Modal>
  </View>;
}

function ProblemCard({ problem, onOwner, compact = false }: { problem: StudentProblem; onOwner: () => void; compact?: boolean }) {
  return <View style={[s.problemCard, compact && s.problemCardCompact]}><View style={s.personRow}><Pressable accessibilityRole="button" accessibilityLabel={`View ${problem.author.name}'s profile`} onPress={onOwner} style={s.person}><Avatar uri={problem.author.avatar} name={problem.author.name} size={44}/><View style={s.personCopy}><Text numberOfLines={1} style={[s.personName, compact && s.personNameCompact]}>{problem.author.name}</Text><Text numberOfLines={1} ellipsizeMode="tail" style={s.personMeta}>{problem.author.college || 'Institution not shared'} · {timeAgo(problem.createdAt)}</Text></View></Pressable><Text style={[s.status, compact && s.statusCompact]}>{problem.bountyStatus}</Text></View><Text style={[s.reward, compact && s.rewardCompact]}>{rewardLabel(problem)}</Text><Text style={[s.title, compact && s.titleCompact]}>{problem.title}</Text><View style={s.metaRow}>{problem.category ? <Text style={[s.meta, compact && s.metaCompact]}>{problem.category}</Text> : null}{problem.problemType ? <Text style={[s.meta, compact && s.metaCompact]}>{problem.problemType}</Text> : null}{problem.difficulty ? <Text style={[s.meta, compact && s.metaCompact]}>{problem.difficulty}</Text> : null}</View><Text style={[s.summary, compact && s.summaryCompact]}>{problem.description}</Text>{problem.skillsNeeded.length ? <View style={s.chips}>{problem.skillsNeeded.map((skill) => <Text key={skill} style={[s.chip, compact && s.chipCompact]}>{skill}</Text>)}</View> : null}{problem.deadlineAt ? <View style={s.deadline}><Ionicons name="calendar-outline" size={16} color={Colors.textSecondary}/><Text style={s.personMeta}>Deadline · {dateLabel(problem.deadlineAt)}</Text></View> : null}{problem.deliverables ? <Info label="DELIVERABLES" value={problem.deliverables}/> : null}{problem.successCriteria ? <Info label="SUCCESS CRITERIA" value={problem.successCriteria}/> : null}{problem.constraints ? <Info label="CONSTRAINTS" value={problem.constraints}/> : null}</View>;
}
function Info({ label, value }: { label: string; value?: string | null }) { return value ? <View style={s.info}><Text style={s.infoLabel}>{label}</Text><Text style={s.body}>{value}</Text></View> : null; }
function Section({ title, children }: { title: string; children: React.ReactNode }) { return <View style={s.section}><Text style={s.sectionTitle}>{title}</Text>{children}</View>; }
function State({ title, message, busy, action, onAction }: { title: string; message: string; busy?: boolean; action?: string; onAction?: () => void }) { return <View style={s.state}>{busy ? <ActivityIndicator color={Colors.primary}/> : <Ionicons name="bulb-outline" size={27} color={Colors.textMuted}/>}<Text style={s.stateTitle}>{title}</Text>{message ? <Text style={s.stateMessage}>{message}</Text> : null}{action && onAction ? <Pressable accessibilityRole="button" onPress={onAction} style={s.stateAction}><Text style={s.submitText}>{action}</Text></Pressable> : null}</View>; }

const s = StyleSheet.create({
  root: { flex: 1, minHeight: 0, paddingHorizontal: 12, paddingBottom: 4, backgroundColor: Colors.background }, modeRow: { minHeight: 46, flexDirection: 'row', gap: 4, padding: 3, borderRadius: 13, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, mode: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, borderRadius: 10 }, modeSelected: { backgroundColor: Colors.white }, modeText: { color: Colors.textMuted, fontSize: 12, fontWeight: Typography.medium }, modeTextSelected: { color: Colors.textOnWhite, fontWeight: Typography.bold },
  headingRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }, headingCopy: { flex: 1, gap: 3 }, heading: { color: Colors.textPrimary, fontSize: 20, lineHeight: 24, fontWeight: Typography.bold }, subheading: { color: Colors.textMuted, fontSize: 12, lineHeight: 17 }, headingActions: { flexDirection: 'row', gap: 6 }, filter: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, add: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  deckArea: { flex: 1, minHeight: 0 }, deck: { flex: 1, maxWidth: 760, width: '100%', alignSelf: 'center', gap: 6 }, deckCard: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 20, backgroundColor: Colors.card, borderColor: Colors.border }, cardContent: { padding: 17, flexGrow: 1 }, cardContentCompact: { padding: 14 }, problemCard: { gap: 12 }, problemCardCompact: { gap: 9 }, personRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, person: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, personCopy: { flex: 1, minWidth: 0, gap: 3 }, personName: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, personNameCompact: { fontSize: 13 }, personMeta: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 }, status: { color: Colors.textSecondary, fontSize: 11, textTransform: 'capitalize', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, statusCompact: { fontSize: 11, paddingHorizontal: 7, paddingVertical: 4 }, reward: { color: Colors.textPrimary, fontSize: 22, lineHeight: 29, fontWeight: Typography.bold, marginTop: 3 }, rewardCompact: { fontSize: 18, lineHeight: 24 }, title: { color: Colors.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: Typography.bold }, titleCompact: { fontSize: 20, lineHeight: 26 }, metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, meta: { color: Colors.textSecondary, fontSize: 11, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 }, metaCompact: { fontSize: 11, paddingHorizontal: 7, paddingVertical: 4 }, summary: { color: Colors.textSecondary, fontSize: 15, lineHeight: 22 }, summaryCompact: { fontSize: 14, lineHeight: 20 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { color: Colors.textPrimary, fontSize: 11, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, chipCompact: { fontSize: 11, paddingHorizontal: 7, paddingVertical: 5 }, deadline: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 7 }, info: { gap: 4 }, infoLabel: { color: Colors.textMuted, fontSize: 11, letterSpacing: 0.5, fontWeight: Typography.semiBold }, counter: { minHeight: 18, color: Colors.textMuted, textAlign: 'center', fontSize: 11 },
  listScroll: { flex: 1, minHeight: 0 }, list: { gap: 11, paddingBottom: 24 }, ownerCard: { padding: 16, gap: 9, borderRadius: 16, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border }, ownerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, ownerTitle: { flex: 1, color: Colors.textPrimary, fontSize: 17, lineHeight: 23, fontWeight: Typography.semiBold }, ownerReward: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, ownerMeta: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, textTransform: 'capitalize' }, ownerBottom: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, ownerLink: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, offerQuote: { color: Colors.textPrimary, fontSize: 18, fontWeight: Typography.bold }, body: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  state: { flex: 1, minHeight: 210, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 22 }, stateTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.semiBold, textAlign: 'center' }, stateMessage: { maxWidth: 390, color: Colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' }, stateAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 11, backgroundColor: Colors.primary },
  modalRoot: { flex: 1, backgroundColor: Colors.background, paddingTop: Platform.OS === 'android' ? 20 : 52 }, modalHeader: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 18 }, modalTitle: { color: Colors.textPrimary, fontSize: 20, fontWeight: Typography.bold }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, detailContent: { maxWidth: 760, width: '100%', alignSelf: 'center', padding: 18, gap: 17, paddingBottom: 32 }, section: { gap: 11, paddingTop: 15, borderTopWidth: 1, borderTopColor: Colors.border }, sectionTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.semiBold }, note: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, profileButton: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10 }, profileName: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, editAction: { minHeight: 44, justifyContent: 'center' },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, sheet: { maxHeight: '94%', paddingTop: 12, paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: Colors.surface, borderTopWidth: 1, borderColor: Colors.border }, form: { gap: 10, padding: 18, paddingBottom: 28 }, fieldLabel: { marginTop: 6, color: Colors.textMuted, fontSize: 11, letterSpacing: 0.6, fontWeight: Typography.semiBold }, input: { minHeight: 48, paddingHorizontal: 12, borderRadius: 11, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary, fontSize: 14 }, multiline: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top' }, checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }, blocked: { padding: 12, borderRadius: 11, color: Colors.textSecondary, fontSize: 12, lineHeight: 18, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, submit: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.primary }, disabled: { opacity: 0.45 }, submitText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold }, cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, filterSheet: { padding: 14, gap: 12, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: Colors.surface, borderTopWidth: 1, borderColor: Colors.border }, offerCard: { padding: 13, gap: 9, borderRadius: 13, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border }, evidence: { minHeight: 40, justifyContent: 'center' }, chipSelected: { backgroundColor: Colors.white, borderColor: Colors.white }, chipText: { color: Colors.textSecondary, fontSize: 12 }, chipTextSelected: { color: Colors.textOnWhite, fontWeight: Typography.semiBold }, error: { color: Colors.error, fontSize: 13 },
});
