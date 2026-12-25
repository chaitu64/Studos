import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { CommentThreadSkeleton, DetailPageSkeleton } from '@/components/ui/Skeleton';
import { CommunityRecordComposer, CommunityDraft } from '@/features/home/components/CommunityRecordComposer';
import { DetailColors } from '@/constants/detailTheme';
import { safeBack } from '@/navigation/safeBack';
import { useAuth } from '@/context/AuthContext';
import { studentCommunityService, StudentHelpRequest, StudentHelpRequestComment, StudentProblem } from '@/services/studentCommunityService';
import { problemInteractionService, type ProblemSuggestion } from '@/services/problemInteractionService';
import { chatRequestsEnabled, chatService } from '@/services/shared/messaging/chatService';
import { appAlert } from '@/utils/appAlert';
import { formatBranch, formatCollege, formatDegree } from '@/utils/academicDisplay';

type Kind = 'problem' | 'help';
const HelpColors = {
  background: DetailColors.background,
  primary: DetailColors.textPrimary,
  secondary: DetailColors.textSecondary,
  muted: DetailColors.textMuted,
  divider: DetailColors.border,
  accent: DetailColors.accent,
  success: DetailColors.success,
} as const;

function formatCommentTimestamp(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date unavailable';
  const age = Math.max(0, Date.now() - date.getTime());
  if (age < 60_000) return 'Just now';
  if (age < 3_600_000) return `${Math.floor(age / 60_000)}m ago`;
  if (age < 86_400_000) return `${Math.floor(age / 3_600_000)}h ago`;
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}

export default function StudentCommunityDetailsScreen() {
  const params = useLocalSearchParams<{ kind: string; id: string; suggest?: string | string[]; discussion?: string | string[] }>();
  const kind: Kind = params.kind === 'help' ? 'help' : 'problem';
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { width } = useWindowDimensions();
  const wideLayout = width >= 768;
  const { session } = useAuth();
  const [record, setRecord] = useState<StudentProblem | StudentHelpRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<ProblemSuggestion[]>([]);
  const [suggestionText, setSuggestionText] = useState('');
  const [suggestionOpen, setSuggestionOpen] = useState(() => (Array.isArray(params.suggest) ? params.suggest[0] : params.suggest) === '1');
  const [discussionError, setDiscussionError] = useState('');
  const [discussionY, setDiscussionY] = useState(0);
  const [requesterFocused, setRequesterFocused] = useState(false);
  const [offerBusy, setOfferBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [moreActionsVisible, setMoreActionsVisible] = useState(false);
  const [helpComments, setHelpComments] = useState<StudentHelpRequestComment[]>([]);
  const [helpCommentCount, setHelpCommentCount] = useState(0);
  const [helpCommentsLoading, setHelpCommentsLoading] = useState(kind === 'help');
  const [helpCommentsError, setHelpCommentsError] = useState('');
  const [helpCommentFeedback, setHelpCommentFeedback] = useState('');
  const [helpCommentText, setHelpCommentText] = useState('');
  const [helpCommentBusy, setHelpCommentBusy] = useState(false);
  const [helpCommentActionId, setHelpCommentActionId] = useState('');
  const [editingHelpCommentId, setEditingHelpCommentId] = useState('');
  const [editingHelpCommentText, setEditingHelpCommentText] = useState('');
  const scrollRef = useRef<ScrollViewInstance>(null);
  const commentsLoadRequest = useRef(0);
  const commentsLoadedForId = useRef('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const next = kind === 'problem' ? await studentCommunityService.problem(id) : await studentCommunityService.helpRequest(id);
      setRecord(next);
      if (kind === 'problem') {
        try { setSuggestions(await problemInteractionService.suggestions(id)); setDiscussionError(''); }
        catch (cause) { setDiscussionError(cause instanceof Error ? cause.message : 'Discussion could not be loaded.'); }
      }
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'This community record could not be loaded.'); }
    finally { setLoading(false); }
  }, [id, kind]);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  const loadHelpComments = useCallback(async () => {
    if (kind !== 'help' || !id) return;
    const requestId = ++commentsLoadRequest.current;
    if (commentsLoadedForId.current !== id) {
      commentsLoadedForId.current = id;
      setHelpComments([]);
      setHelpCommentCount(0);
      setHelpCommentText('');
      setHelpCommentFeedback('');
      setEditingHelpCommentId('');
      setEditingHelpCommentText('');
    }
    setHelpCommentsLoading(true);
    setHelpCommentsError('');
    try {
      const result = await studentCommunityService.helpRequestComments(id);
      if (requestId === commentsLoadRequest.current) {
        setHelpComments(result.comments);
        setHelpCommentCount(result.total);
      }
    } catch (cause) {
      if (requestId === commentsLoadRequest.current) {
        setHelpCommentsError(cause instanceof Error ? cause.message : 'Comments could not be loaded.');
      }
    } finally {
      if (requestId === commentsLoadRequest.current) setHelpCommentsLoading(false);
    }
  }, [id, kind]);
  useEffect(() => {
    if (kind !== 'help') return;
    const timer = setTimeout(() => { void loadHelpComments(); }, 0);
    return () => {
      clearTimeout(timer);
      commentsLoadRequest.current += 1;
    };
  }, [id, kind, loadHelpComments]);
  useEffect(() => { if ((Array.isArray(params.suggest) ? params.suggest[0] : params.suggest) === '1') { const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150); return () => clearTimeout(timer); } }, [params.suggest]);
  useEffect(() => { if ((Array.isArray(params.discussion) ? params.discussion[0] : params.discussion) === '1') { const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150); return () => clearTimeout(timer); } }, [params.discussion]);
  const isOwner = Boolean(session?.user.id && record?.authorId === session.user.id);
  const paragraphs = (record?.description || '').split(/\n\s*\n/).filter(Boolean);
  const helpRequest = kind === 'help' && record ? record as StudentHelpRequest : null;
  const authorFacts = record ? [
    { label: 'College', value: formatCollege(record.author.college) },
    { label: 'Program', value: formatDegree(record.author.degree) },
    { label: 'Department', value: formatBranch(record.author.branch) },
    { label: 'Academic year', value: record.author.studyYear ? `Year ${record.author.studyYear}` : '' },
  ].filter((fact) => fact.value.trim()) : [];
  const statusKey = (record?.status || 'open').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const statusTone = statusKey === 'resolved' || statusKey === 'closed'
    ? 'resolved'
    : statusKey === 'in_progress' || statusKey === 'inprogress'
      ? 'progress'
      : statusKey === 'open'
        ? 'open'
        : 'neutral';
  const requestDate = helpRequest?.createdAt && Number.isFinite(new Date(helpRequest.createdAt).getTime())
    ? new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(helpRequest.createdAt))
    : '';
  const requesterIdentity = helpRequest ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${helpRequest.author.name}'s profile`}
      onPress={() => router.push(`/student/${helpRequest.author.identity.type}/${helpRequest.author.id}` as never)}
      onFocus={() => setRequesterFocused(true)}
      onBlur={() => setRequesterFocused(false)}
      style={({ pressed }) => [styles.helpRequesterButton, requesterFocused && styles.helpRequesterFocused, pressed && styles.primaryPressed]}
    >
      <Avatar uri={helpRequest.author.avatar} name={helpRequest.author.name} size={38}/>
      <View style={styles.helpRequesterIdentity}>
        <Text style={styles.author}>{helpRequest.author.name}</Text>
        <Text style={styles.authorSubline}>{requestDate ? `Request author · ${requestDate}` : 'Request author'}</Text>
      </View>
      <View style={styles.helpProfileAction}>
        <Text style={styles.helpProfileActionText}>View profile</Text>
        <Ionicons name="chevron-forward" size={15} color={HelpColors.secondary}/>
      </View>
    </Pressable>
  ) : null;
  const saveProblem = async (draft: CommunityDraft) => {
    if (kind !== 'problem' || !record) return;
    await studentCommunityService.updateProblem(record.id, draft);
    await load();
  };
  const saveHelpRequest = async (draft: CommunityDraft) => {
    if (kind !== 'help' || !record) return;
    await studentCommunityService.updateHelpRequest(record.id, draft);
    await load();
  };
  const removeRecord = async () => {
    if (!record || busy) return;
    setBusy(true);
    try { if (kind === 'problem') await studentCommunityService.deleteProblem(record.id); else await studentCommunityService.deleteHelpRequest(record.id); setConfirmDelete(false); safeBack('/(tabs)'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'This community post could not be deleted.'); setConfirmDelete(false); }
    finally { setBusy(false); }
  };

  const toggleHelpSave = async () => {
    if (!helpRequest || saveBusy) return;
    setSaveBusy(true);
    try {
      const isSavedByViewer = await studentCommunityService.toggleHelpSaved(helpRequest.id);
      setRecord((current) => current && 'isSavedByViewer' in current ? { ...current, isSavedByViewer } : current);
    } catch (cause) {
      appAlert('Request not saved', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setSaveBusy(false);
    }
  };

  const offerHelp = async () => {
    if (!chatRequestsEnabled || !helpRequest || offerBusy) return;
    if (!session?.user.id) {
      appAlert('Sign in required', 'Sign in to offer help.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign in', onPress: () => router.push('/login' as never) }]);
      return;
    }
    if (helpRequest.authorId === session.user.id) {
      appAlert('Your help request', 'You cannot offer help to yourself.');
      return;
    }
    setOfferBusy(true);
    try {
      const result = await chatService.startOrRequest(helpRequest.authorId, `Hi, I can help with your request: ${helpRequest.title}.`);
      if (result.kind === 'conversation') router.push({ pathname: '/chat/[id]', params: { id: result.conversationId } } as never);
      else if (result.kind === 'pending') appAlert('Request pending', 'A message request is already pending for this student.');
      else appAlert('Offer sent', 'Your message request is pending.');
    } catch (cause) {
      appAlert('Could not offer help', cause instanceof Error ? cause.message : 'Please try again.');
    } finally { setOfferBusy(false); }
  };

  const shareHelpRequest = async () => {
    if (!helpRequest) return;
    setMoreActionsVisible(false);
    const shareUrl = Platform.OS === 'web' && typeof window !== 'undefined'
      ? `${window.location.origin}/community/help/${encodeURIComponent(helpRequest.id)}`
      : `studos://community/help/${encodeURIComponent(helpRequest.id)}`;
    const message = `${helpRequest.title}\n\n${shareUrl}`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: helpRequest.title, text: helpRequest.description, url: shareUrl });
      } else if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        appAlert('Link copied', 'The Help Request link is ready to share.');
      } else {
        await Share.share({ title: helpRequest.title, message });
      }
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return;
      appAlert('Could not share request', cause instanceof Error ? cause.message : 'Please try again.');
    }
  };

  const reportHelpRequest = (reason: 'spam' | 'misleading' | 'inappropriate' | 'other') => {
    if (!helpRequest || reportBusy) return;
    setReportBusy(true);
    void studentCommunityService.reportHelpRequest(helpRequest.id, reason)
      .then(() => appAlert('Report sent', 'Thank you for helping keep STUDOS useful.'))
      .catch((cause) => appAlert('Report not sent', cause instanceof Error ? cause.message : 'Please try again.'))
      .finally(() => setReportBusy(false));
  };

  const chooseHelpRequestReportReason = () => {
    if (!helpRequest || reportBusy) return;
    setMoreActionsVisible(false);
    appAlert('Report this Help Request', 'Choose the closest reason. Your report is sent privately to the STUDOS moderation team.', [
      { text: 'Cancel', style: 'cancel' },
      ...([
        ['Spam', 'spam'],
        ['Misleading', 'misleading'],
        ['Inappropriate', 'inappropriate'],
        ['Other', 'other'],
      ] as const).map(([label, reason]) => ({
        text: label,
        onPress: () => reportHelpRequest(reason),
      })),
    ]);
  };

  const submitHelpComment = async () => {
    if (!helpRequest || helpCommentBusy || !helpCommentText.trim()) return;
    setHelpCommentBusy(true);
    setHelpCommentsError('');
    setHelpCommentFeedback('');
    try {
      const saved = await studentCommunityService.addHelpRequestComment(helpRequest.id, helpCommentText);
      setHelpComments((current) => [...current, saved]);
      setHelpCommentCount((current) => current + 1);
      setHelpCommentText('');
      setHelpCommentFeedback('Comment posted.');
    } catch (cause) {
      setHelpCommentsError(cause instanceof Error ? cause.message : 'Your comment was not posted. Try again.');
    } finally {
      setHelpCommentBusy(false);
    }
  };

  const saveHelpCommentEdit = async (commentId: string) => {
    if (helpCommentActionId || !editingHelpCommentText.trim()) return;
    setHelpCommentActionId(commentId);
    setHelpCommentsError('');
    setHelpCommentFeedback('');
    try {
      const updated = await studentCommunityService.updateHelpRequestComment(commentId, editingHelpCommentText);
      setHelpComments((current) => current.map((comment) => comment.id === commentId
        ? { ...comment, body: updated.body, updatedAt: updated.updatedAt }
        : comment));
      setEditingHelpCommentId('');
      setEditingHelpCommentText('');
      setHelpCommentFeedback('Comment updated.');
    } catch (cause) {
      setHelpCommentsError(cause instanceof Error ? cause.message : 'Your comment could not be updated.');
    } finally {
      setHelpCommentActionId('');
    }
  };

  const deleteHelpComment = (commentId: string) => {
    if (helpCommentActionId) return;
    appAlert('Delete this comment?', 'This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setHelpCommentActionId(commentId);
          setHelpCommentsError('');
          setHelpCommentFeedback('');
          void studentCommunityService.deleteHelpRequestComment(commentId)
            .then(() => {
              setHelpComments((current) => current.filter((comment) => comment.id !== commentId));
              setHelpCommentCount((current) => Math.max(0, current - 1));
              setHelpCommentFeedback('Comment deleted.');
            })
            .catch((cause) => setHelpCommentsError(cause instanceof Error ? cause.message : 'Your comment could not be deleted.'))
            .finally(() => setHelpCommentActionId(''));
        },
      },
    ]);
  };

  const toggleProblemVote = async () => {
    if (!record || kind !== 'problem' || busy) return;
    setBusy(true);
    try { await problemInteractionService.toggleVote(record.id); setRecord(await studentCommunityService.problem(record.id)); }
    catch (cause) { appAlert('Could not upvote problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };
  const toggleProblemSave = async () => {
    if (!record || kind !== 'problem' || busy) return;
    setBusy(true);
    try { const isSaved = await problemInteractionService.toggleSaved(record.id); setRecord((current) => current && 'engagement' in current ? { ...current, engagement: { voteCount: current.engagement?.voteCount || 0, hasUpvoted: Boolean(current.engagement?.hasUpvoted), suggestionCount: current.engagement?.suggestionCount || 0, isSaved } } : current); }
    catch (cause) { appAlert('Could not save problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };
  const submitSuggestion = async () => {
    if (!record || kind !== 'problem' || busy) return;
    setBusy(true);
    try { const created = await problemInteractionService.addSuggestion(record.id, suggestionText); setSuggestions((items) => [...items, created]); setSuggestionText(''); setSuggestionOpen(false); setDiscussionError(''); setRecord(await studentCommunityService.problem(record.id)); }
    catch (cause) { setDiscussionError(cause instanceof Error ? cause.message : 'Suggestion could not be submitted.'); }
    finally { setBusy(false); }
  };
  return <SafeAreaView style={[styles.safe, kind === 'help' && styles.helpSafe]} edges={['top','bottom']}>
    <View style={[styles.header, kind === 'help' && styles.helpHeader, kind === 'help' && wideLayout && styles.helpHeaderWide]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => safeBack('/(tabs)')} style={styles.iconButton}><Ionicons name="arrow-back" size={20} color={DetailColors.textPrimary}/></Pressable>
      <Text style={[styles.headerTitle, kind === 'help' && styles.helpHeaderTitle]}>{kind === 'problem' ? 'Problem Details' : 'Help Request'}</Text>
      {kind === 'help'
        ? <Pressable accessibilityRole="button" accessibilityLabel="More Help Request actions" accessibilityState={{ expanded: moreActionsVisible }} onPress={() => setMoreActionsVisible(true)} style={styles.iconButton}><Ionicons name="ellipsis-horizontal" size={20} color={DetailColors.textPrimary}/></Pressable>
        : isOwner ? <Pressable accessibilityRole="button" accessibilityLabel="Delete community post" onPress={() => setConfirmDelete(true)} style={styles.iconButton}><Ionicons name="ellipsis-horizontal" size={20} color={DetailColors.textPrimary}/></Pressable> : <View style={styles.iconButton}/>}
    </View>
    <KeyboardAvoidingView style={styles.keyboardBody} behavior={kind === 'help' ? (Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined) : undefined}>
    {loading ? <DetailPageSkeleton showHeader={false} /> : error && !record ? <View style={styles.state}><Text style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.link}>Retry</Text></Pressable></View> : record ? <ScrollView ref={scrollRef} style={kind === 'help' ? styles.helpScroll : styles.detailScroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, kind === 'help' && styles.helpContent, kind === 'help' && wideLayout && styles.helpContentWide]}>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {kind === 'help' && helpRequest ? (
        <View style={styles.helpPage}>
          <View style={styles.helpMain}>
            <View style={styles.helpHeading}>
              <View style={styles.helpMetadata} accessibilityLabel={`Help needed, ${helpRequest.category || 'category not provided'}, ${(helpRequest.status || 'open').replace(/[_-]+/g, ' ')}`}>
                <Text style={styles.helpKindLabel}>HELP NEEDED</Text>
                {helpRequest.category ? <><Text style={styles.metadataSeparator}>·</Text><Text style={styles.helpCategory}>{helpRequest.category}</Text></> : null}
                <Text style={styles.metadataSeparator}>·</Text>
                <Text style={[styles.helpStatus, statusTone === 'open' && styles.helpStatusOpen]}>{(helpRequest.status || 'Open').replace(/[_-]+/g, ' ').toUpperCase()}</Text>
              </View>
              <Text accessibilityRole="header" style={[styles.title, styles.helpTitle, wideLayout && styles.helpTitleWide]}>{helpRequest.title}</Text>
            </View>

            {requesterIdentity}

            {paragraphs.length ? (
              <View style={styles.helpSection}>
                <Text style={styles.helpSectionTitle}>Description</Text>
                {paragraphs.map((paragraph, index) => <Text key={`${index}-${paragraph.slice(0, 12)}`} style={styles.helpParagraph}>{paragraph}</Text>)}
              </View>
            ) : null}

            {helpRequest.attachments.length ? (
              <View style={styles.helpSection}>
                <Text style={styles.helpSectionTitle}>Attachments & links</Text>
                <View style={styles.helpAttachments}>
                  {helpRequest.attachments.map((url) => (
                    <Pressable key={url} accessibilityRole="link" accessibilityLabel={`Open ${url}`} onPress={() => void Linking.openURL(url)} style={({ pressed }) => [styles.helpAttachment, pressed && styles.primaryPressed]}>
                      <Text style={styles.helpAttachmentText}>{url}</Text>
                      <Ionicons name="open-outline" size={15} color={DetailColors.textMuted}/>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {helpRequest.helpType.trim() ? (
              <View style={styles.helpSection}>
                <Text style={styles.helpDetailLabel}>REQUEST TYPE</Text>
                <View style={styles.helpDetailValue}>
                  <Ionicons name="construct-outline" size={18} color={HelpColors.secondary}/>
                  <Text style={styles.helpDetailText}>{helpRequest.helpType}</Text>
                </View>
              </View>
            ) : null}

            {helpRequest.skillsNeeded.some((skill) => skill.trim()) ? (
              <View style={styles.helpSection}>
                <Text style={styles.helpDetailLabel}>SKILLS NEEDED</Text>
                <View style={styles.helpSkills}>
                  {helpRequest.skillsNeeded.filter((skill) => skill.trim()).map((skill) => (
                    <View key={skill} style={styles.helpSkill}>
                      <Ionicons name="hardware-chip-outline" size={15} color={HelpColors.secondary}/>
                      <Text style={styles.helpSkillText}>{skill}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.helpComments}>
              <Text style={styles.helpCommentsTitle}>Comments ({helpCommentCount})</Text>
              {helpCommentsLoading ? (
                <CommentThreadSkeleton count={2} />
              ) : helpCommentsError ? (
                <View style={styles.helpCommentsState}>
                  <Text accessibilityRole="alert" style={styles.helpCommentsError}>{helpCommentsError}</Text>
                  <Pressable accessibilityRole="button" onPress={() => void loadHelpComments()} style={styles.helpRetryButton}><Text style={styles.helpRetryText}>Retry</Text></Pressable>
                </View>
              ) : helpComments.length ? helpComments.map((comment, index) => {
                const openAuthor = () => router.push(`/student/real/${comment.authorId}` as never);
                return (
                <View key={comment.id} style={[styles.helpCommentRow, index < helpComments.length - 1 && styles.helpCommentDivider]}>
                  <Pressable accessibilityRole="link" accessibilityLabel={`View ${comment.authorName}'s profile`} onPress={openAuthor}>
                    <Avatar uri={comment.authorAvatar} name={comment.authorName} size={34}/>
                  </Pressable>
                  <View style={styles.helpCommentBody}>
                    <View style={styles.helpCommentHeading}>
                      <Pressable accessibilityRole="link" accessibilityLabel={`View ${comment.authorName}'s profile`} onPress={openAuthor}>
                        <Text style={styles.helpCommentAuthor}>{comment.authorName}</Text>
                      </Pressable>
                      {comment.authorUsername ? <Text style={{ color: HelpColors.muted, fontSize: 10 }}>@{comment.authorUsername}</Text> : null}
                      <Text style={styles.helpCommentMeta}>{formatCommentTimestamp(comment.createdAt)}{comment.updatedAt !== comment.createdAt ? ' · edited' : ''}</Text>
                    </View>
                    {editingHelpCommentId === comment.id ? (
                      <View style={styles.helpCommentEdit}>
                        <TextInput
                          accessibilityLabel="Edit your comment"
                          value={editingHelpCommentText}
                          onChangeText={setEditingHelpCommentText}
                          placeholder="Write a comment..."
                          placeholderTextColor={HelpColors.muted}
                          selectionColor={HelpColors.accent}
                          multiline
                          maxLength={4000}
                          style={styles.helpCommentInput}
                        />
                        <View style={styles.helpCommentEditActions}>
                          <Pressable accessibilityRole="button" disabled={Boolean(helpCommentActionId)} onPress={() => { setEditingHelpCommentId(''); setEditingHelpCommentText(''); }} style={styles.helpCommentTextButton}><Text style={styles.helpCommentMeta}>Cancel</Text></Pressable>
                          <Pressable accessibilityRole="button" disabled={Boolean(helpCommentActionId) || !editingHelpCommentText.trim()} onPress={() => void saveHelpCommentEdit(comment.id)} style={[styles.helpCommentTextButton, styles.helpCommentSaveTextButton, (Boolean(helpCommentActionId) || !editingHelpCommentText.trim()) && styles.disabled]}>
                            {helpCommentActionId === comment.id ? <ActivityIndicator size="small" color={HelpColors.accent}/> : <Text style={styles.helpRetryText}>Save</Text>}
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <>
                        <Text selectable style={styles.helpCommentText}>{comment.body}</Text>
                        {comment.isOwn ? (
                          <View style={styles.helpCommentActions}>
                            <Pressable accessibilityRole="button" disabled={Boolean(helpCommentActionId)} onPress={() => { setEditingHelpCommentId(comment.id); setEditingHelpCommentText(comment.body); setHelpCommentsError(''); }} style={styles.helpCommentTextButton}><Ionicons name="create-outline" size={15} color={HelpColors.secondary}/><Text style={styles.helpCommentMeta}>Edit</Text></Pressable>
                            <Pressable accessibilityRole="button" disabled={Boolean(helpCommentActionId)} onPress={() => deleteHelpComment(comment.id)} style={styles.helpCommentTextButton}><Ionicons name="trash-outline" size={15} color={HelpColors.accent}/><Text style={styles.helpCommentDeleteText}>{helpCommentActionId === comment.id ? 'Deleting…' : 'Delete'}</Text></Pressable>
                          </View>
                        ) : null}
                      </>
                    )}
                  </View>
                </View>
                );
              }) : (
                <View style={styles.helpCommentsEmpty}>
                  <Ionicons name="chatbubble-ellipses-outline" size={22} color={HelpColors.muted}/>
                  <Text style={styles.helpCommentEmptyTitle}>No comments yet.</Text>
                  <Text style={styles.helpCommentMeta}>Be the first to share your thoughts.</Text>
                </View>
              )}
              {helpCommentsError && !helpCommentsLoading && helpComments.length ? <Text accessibilityRole="alert" style={styles.helpCommentsError}>{helpCommentsError}</Text> : null}
              {helpCommentFeedback ? <Text accessibilityLiveRegion="polite" style={styles.helpCommentSuccess}>{helpCommentFeedback}</Text> : null}
              <View style={styles.helpComposer}>
                <Text style={styles.helpDetailLabel}>ADD A COMMENT</Text>
                <TextInput
                  accessibilityLabel="Write a comment"
                  value={helpCommentText}
                  onChangeText={(value) => { setHelpCommentText(value); setHelpCommentFeedback(''); }}
                  placeholder="Write a comment..."
                  placeholderTextColor={HelpColors.muted}
                  selectionColor={HelpColors.accent}
                  multiline
                  maxLength={4000}
                  textAlignVertical="top"
                  style={styles.helpCommentInput}
                />
                <View style={styles.helpComposerFooter}>
                  <Text style={styles.helpCommentMeta}>{helpCommentText.length}/4000</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Send comment"
                    accessibilityState={{ disabled: helpCommentBusy || !helpCommentText.trim(), busy: helpCommentBusy }}
                    disabled={helpCommentBusy || !helpCommentText.trim()}
                    onPress={() => void submitHelpComment()}
                    style={({ pressed }) => [styles.helpSendButton, (helpCommentBusy || !helpCommentText.trim()) && styles.disabled, pressed && !helpCommentBusy && styles.primaryPressed]}
                  >
                    {helpCommentBusy ? <ActivityIndicator size="small" color={HelpColors.primary}/> : <Ionicons name="send" size={16} color={HelpColors.primary}/>}
                    <Text style={styles.helpSendText}>{helpCommentBusy ? 'Sending…' : 'Send'}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.heroCard}>
            <View style={styles.badges}>
              <View style={styles.kindBadge}><Ionicons name="help-circle-outline" size={15} color={DetailColors.accent}/><Text style={styles.kindText}>STUDENT PROBLEM</Text></View>
              <View style={styles.metadata}>
                <Text style={styles.categoryBadge}>{record.category || 'Community'}</Text>
                <View style={[styles.statusBadge, statusTone === 'resolved' ? styles.statusBadgeResolved : statusTone === 'progress' ? styles.statusBadgeProgress : statusTone === 'open' ? styles.statusBadgeOpen : styles.statusBadgeNeutral]}>
                  <View style={[styles.statusDot, statusTone === 'resolved' ? styles.statusDotResolved : statusTone === 'progress' ? styles.statusDotProgress : statusTone === 'open' ? styles.statusDotOpen : styles.statusDotNeutral]}/>
                  <Text style={[styles.statusText, statusTone === 'resolved' ? styles.statusTextResolved : statusTone === 'progress' ? styles.statusTextProgress : statusTone === 'open' ? styles.statusTextOpen : styles.statusTextNeutral]}>{(record.status || 'Open').replace(/[_-]+/g, ' ').toUpperCase()}</Text>
                </View>
              </View>
            </View>
            <Text style={styles.title}>{record.title}</Text>
            <View style={styles.authorRow}>
              <Pressable accessibilityRole="button" accessibilityLabel={`View ${record.author.name}'s profile`} onPress={() => router.push(`/student/${record.author.identity.type}/${record.author.id}` as never)}><Avatar uri={record.author.avatar} name={record.author.name} size={46}/></Pressable>
              <View style={styles.authorCopy}>
                <Pressable accessibilityRole="button" onPress={() => router.push(`/student/${record.author.identity.type}/${record.author.id}` as never)}><Text style={styles.author}>{record.author.name}</Text></Pressable>
                <Text style={styles.authorSubline}>Request author</Text>
              </View>
            </View>
            {authorFacts.length ? <View style={styles.authorFacts}>{authorFacts.map((fact) => <View key={fact.label} style={styles.authorFact}><Text style={styles.factLabel}>{fact.label}</Text><Text style={styles.factValue}>{fact.value}</Text></View>)}</View> : null}
          </View>
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Description</Text>
            {paragraphs.map((paragraph, index) => <Text key={`${index}-${paragraph.slice(0,12)}`} style={styles.paragraph}>{paragraph}</Text>)}
          </View>
          <View style={styles.interactionRow}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean((record as StudentProblem).engagement?.hasUpvoted), disabled: busy }} disabled={busy} onPress={() => void toggleProblemVote()} style={styles.interaction}><Ionicons name={(record as StudentProblem).engagement?.hasUpvoted ? 'arrow-up-circle' : 'arrow-up-circle-outline'} size={17} color={DetailColors.accent}/><Text style={styles.interactionText}>Upvote {typeof (record as StudentProblem).engagement?.voteCount === 'number' ? (record as StudentProblem).engagement?.voteCount : ''}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => scrollRef.current?.scrollTo({ y: discussionY, animated: true })} style={styles.interaction}><Ionicons name="chatbubble-outline" size={16} color={DetailColors.textPrimary}/><Text style={styles.interactionText}>Discuss</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean((record as StudentProblem).engagement?.isSaved), disabled: busy }} disabled={busy} onPress={() => void toggleProblemSave()} style={styles.interaction}><Ionicons name={(record as StudentProblem).engagement?.isSaved ? 'bookmark' : 'bookmark-outline'} size={16} color={DetailColors.textPrimary}/><Text style={styles.interactionText}>{(record as StudentProblem).engagement?.isSaved ? 'Saved' : 'Save'}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setSuggestionOpen(true); scrollRef.current?.scrollTo({ y: discussionY, animated: true }); }} style={styles.interaction}><Ionicons name="bulb-outline" size={16} color={DetailColors.accent}/><Text style={styles.interactionText}>Suggest</Text></Pressable>
          </View>
          {(record as StudentProblem).context ? <View style={styles.sectionCard}><Text style={styles.sectionTitle}>Context</Text><Text style={styles.secondary}>{(record as StudentProblem).context}</Text></View> : null}
          {(record as StudentProblem).expectedSolution ? <View style={styles.sectionCard}><Text style={styles.sectionTitle}>Expected solution</Text><Text style={styles.secondary}>{(record as StudentProblem).expectedSolution}</Text></View> : null}
          {(record as StudentProblem).skillsNeeded?.length ? <View style={styles.sectionCard}><Text style={styles.sectionTitle}>Skills that could help</Text><View style={styles.tags}>{(record as StudentProblem).skillsNeeded.map((skill) => <Text key={skill} style={styles.tag}>{skill}</Text>)}</View></View> : null}
          {record.attachments.length ? <View style={styles.sectionCard}><Text style={styles.sectionTitle}>Attachments & links</Text>{record.attachments.map((url) => <Pressable key={url} accessibilityRole="link" accessibilityLabel={`Open ${url}`} onPress={() => void Linking.openURL(url)} style={styles.attachment}><Ionicons name="link-outline" size={16} color={DetailColors.information}/><Text numberOfLines={2} style={styles.attachmentText}>{url}</Text><Ionicons name="open-outline" size={15} color={DetailColors.textMuted}/></Pressable>)}</View> : null}
          <View style={styles.tags}>{(record as StudentProblem).tags.map((tag) => <Text key={tag} style={styles.tag}>#{tag.replace(/^#/, '')}</Text>)}</View>
          <View onLayout={(event) => setDiscussionY(event.nativeEvent.layout.y)} style={styles.discussion}>
            <Text style={styles.sectionTitle}>Solutions <Text style={styles.mutedInline}>{(record as StudentProblem).engagement?.suggestionCount ?? suggestions.length}</Text></Text>
            {discussionError ? <View style={styles.discussionError}><Text style={styles.error}>{discussionError}</Text><Pressable accessibilityRole="button" onPress={() => void problemInteractionService.suggestions(record.id).then(setSuggestions).then(() => setDiscussionError('')).catch((cause) => setDiscussionError(cause instanceof Error ? cause.message : 'Retry failed.'))}><Text style={styles.link}>Retry</Text></Pressable></View> : null}
            {suggestions.map((suggestion) => <View key={suggestion.id} style={styles.suggestion}><Pressable accessibilityRole="link" accessibilityLabel={`View ${suggestion.authorName}'s profile`} onPress={() => router.push(`/student/real/${suggestion.authorId}` as never)}><Avatar uri={suggestion.avatarUrl} name={suggestion.authorName} size={30}/></Pressable><View style={styles.suggestionBody}><Pressable accessibilityRole="link" accessibilityLabel={`View ${suggestion.authorName}'s profile`} onPress={() => router.push(`/student/real/${suggestion.authorId}` as never)}><Text style={styles.suggestionAuthor}>{suggestion.authorName}</Text></Pressable>{suggestion.authorUsername ? <Text style={{ color: DetailColors.textMuted, fontSize: 10 }}>@{suggestion.authorUsername}</Text> : null}<Text style={styles.secondary}>{suggestion.body}</Text>{suggestion.canRemove ? <Pressable accessibilityRole="button" onPress={() => appAlert('Remove solution?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { try { await problemInteractionService.deleteSuggestion(suggestion.id); setSuggestions((items) => items.filter((item) => item.id !== suggestion.id)); } catch (cause) { appAlert('Could not remove suggestion', cause instanceof Error ? cause.message : 'Please try again.'); } } }])}><Text style={styles.link}>Remove</Text></Pressable> : null}</View></View>)}
            {suggestionOpen ? <><TextInput accessibilityLabel="Suggest a solution" value={suggestionText} onChangeText={setSuggestionText} placeholder="Share a constructive suggestion or solution…" placeholderTextColor={DetailColors.textMuted} selectionColor={DetailColors.accent} multiline maxLength={4000} style={styles.suggestionInput}/><View style={styles.suggestionActions}><Pressable accessibilityRole="button" onPress={() => setSuggestionOpen(false)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={busy || suggestionText.trim().length < 2} onPress={() => void submitSuggestion()} style={[styles.primaryButton, busy && styles.disabled]}><Text style={styles.primaryText}>{busy ? 'Sending…' : 'Submit solution'}</Text></Pressable></View></> : <Pressable accessibilityRole="button" onPress={() => setSuggestionOpen(true)} style={styles.addSuggestion}><Ionicons name="add" size={16} color={DetailColors.accent}/><Text style={styles.link}>Submit a solution</Text></Pressable>}
          </View>
          {isOwner ? <View style={styles.ownerActions}><Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Edit problem</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={styles.deleteButton}><Text style={styles.deleteText}>Delete</Text></Pressable></View> : null}
        </>
      )}
    </ScrollView> : null}
    {helpRequest ? (
      <View style={styles.helpActionBar}>
        <View style={[styles.helpActionInner, wideLayout && styles.helpActionInnerWide]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={helpRequest.isSavedByViewer ? 'Remove saved request' : 'Save request'}
            accessibilityState={{ selected: Boolean(helpRequest.isSavedByViewer), disabled: saveBusy, busy: saveBusy }}
            disabled={saveBusy}
            onPress={() => void toggleHelpSave()}
            style={({ pressed }) => [styles.helpSaveButton, wideLayout && styles.helpSaveButtonWide, helpRequest.isSavedByViewer && styles.helpSaveButtonActive, saveBusy && styles.disabled, pressed && !saveBusy && styles.primaryPressed]}
          >
            {saveBusy ? <ActivityIndicator size="small" color={HelpColors.accent}/> : <Ionicons name={helpRequest.isSavedByViewer ? 'bookmark' : 'bookmark-outline'} size={18} color={HelpColors.accent}/>}
            <Text style={styles.helpSaveButtonText}>{helpRequest.isSavedByViewer ? 'Saved' : 'Save'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Offer Help"
            accessibilityHint={isOwner ? 'You cannot offer help on your own request.' : undefined}
            accessibilityState={{ disabled: !chatRequestsEnabled || offerBusy || isOwner, busy: offerBusy }}
            disabled={!chatRequestsEnabled || offerBusy || isOwner}
            onPress={() => void offerHelp()}
            style={({ pressed }) => [styles.helpOfferButton, wideLayout && styles.helpOfferButtonWide, (!chatRequestsEnabled || offerBusy) && styles.disabled, isOwner && styles.helpOfferDisabled, pressed && chatRequestsEnabled && !offerBusy && !isOwner && styles.primaryPressed]}
          >
            {offerBusy ? <ActivityIndicator size="small" color={HelpColors.primary}/> : <Ionicons name="hand-right-outline" size={18} color={HelpColors.primary}/>}
            <Text style={styles.helpOfferButtonText}>{!chatRequestsEnabled ? 'Messaging unavailable' : offerBusy ? 'Sending…' : 'Offer Help'}</Text>
          </Pressable>
        </View>
      </View>
    ) : null}
    </KeyboardAvoidingView>
    {record ? <CommunityRecordComposer key={`${record.id}:${editing ? 'editing' : 'view'}`} visible={editing} kind={kind} initial={record} onClose={() => setEditing(false)} onSubmit={kind === 'problem' ? saveProblem : saveHelpRequest}/> : null}
    <Modal visible={moreActionsVisible && kind === 'help'} transparent animationType="fade" onRequestClose={() => setMoreActionsVisible(false)}>
      <View style={styles.scrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close request actions" style={StyleSheet.absoluteFill} onPress={() => setMoreActionsVisible(false)}/>
        <View style={styles.helpMenu}>
          <View style={styles.helpMenuHeader}>
            <Text style={styles.helpMenuTitle}>Request actions</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => setMoreActionsVisible(false)} style={styles.helpMenuClose}><Ionicons name="close" size={20} color={HelpColors.secondary}/></Pressable>
          </View>
          <Pressable accessibilityRole="button" onPress={() => void shareHelpRequest()} style={styles.helpMenuItem}><Ionicons name="share-outline" size={19} color={HelpColors.secondary}/><Text style={styles.helpMenuText}>Share request</Text></Pressable>
          {isOwner ? (
            <>
              <Pressable accessibilityRole="button" onPress={() => { setMoreActionsVisible(false); setEditing(true); }} style={styles.helpMenuItem}><Ionicons name="create-outline" size={19} color={HelpColors.secondary}/><Text style={styles.helpMenuText}>Edit request</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setMoreActionsVisible(false); setConfirmDelete(true); }} style={styles.helpMenuItem}><Ionicons name="trash-outline" size={19} color={DetailColors.danger}/><Text style={styles.helpMenuDeleteText}>Delete request</Text></Pressable>
            </>
          ) : (
            <Pressable accessibilityRole="button" disabled={reportBusy} onPress={chooseHelpRequestReportReason} style={[styles.helpMenuItem, reportBusy && styles.disabled]}><Ionicons name="flag-outline" size={19} color={DetailColors.danger}/><Text style={styles.helpMenuDeleteText}>{reportBusy ? 'Sending report…' : 'Report request'}</Text></Pressable>
          )}
        </View>
      </View>
    </Modal>
    <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={() => setConfirmDelete(false)}><View style={styles.scrim}><View style={styles.confirm}><Text style={styles.confirmTitle}>Delete this {kind === 'problem' ? 'problem' : 'help request'}?</Text><Text style={styles.muted}>This removes your post from the community feed.</Text><View style={styles.ownerActions}><Pressable onPress={() => setConfirmDelete(false)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={() => void removeRecord()} style={styles.deleteButton}><Text style={styles.deleteText}>{busy ? 'Deleting…' : 'Delete'}</Text></Pressable></View></View></View></Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DetailColors.background },
  helpSafe: { backgroundColor: HelpColors.background },
  keyboardBody: { flex: 1, minHeight: 0 },
  detailScroll: { flex: 1 },
  header: { minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border, backgroundColor: DetailColors.background },
  helpHeader: { width: '100%', maxWidth: 900, minHeight: 64, alignSelf: 'center', justifyContent: 'flex-start', gap: 12, paddingHorizontal: 20, borderBottomColor: HelpColors.divider, backgroundColor: HelpColors.background },
  helpHeaderWide: { paddingHorizontal: 36 },
  helpHeaderTitle: { textAlign: 'left', color: HelpColors.primary, fontSize: 20, fontWeight: '500' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  headerTitle: { flex: 1, textAlign: 'center', color: DetailColors.textPrimary, fontSize: 16, fontWeight: '600' },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 22, paddingBottom: 48, gap: 14 },
  helpContent: { width: '100%', maxWidth: 900, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  helpContentWide: { paddingHorizontal: 36, paddingTop: 32, paddingBottom: 40 },
  helpScroll: { flex: 1 },
  helpPage: { width: '100%' },
  helpMain: { minWidth: 0, gap: 24 },
  helpHeading: { gap: 10 },
  helpMetadata: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 9, rowGap: 5 },
  helpKindLabel: { color: HelpColors.accent, fontSize: 12, lineHeight: 18, fontWeight: '600', letterSpacing: 0.35 },
  metadataSeparator: { color: HelpColors.muted, fontSize: 14, lineHeight: 18 },
  helpCategory: { color: HelpColors.secondary, fontSize: 13, lineHeight: 18, textTransform: 'uppercase' },
  helpStatus: { color: HelpColors.secondary, fontSize: 12, lineHeight: 18, fontWeight: '500', letterSpacing: 0.25 },
  helpStatusOpen: { color: HelpColors.success },
  helpTitle: { color: HelpColors.primary, fontSize: 27, lineHeight: 35, fontWeight: '600', letterSpacing: -0.25 },
  helpTitleWide: { fontSize: 32, lineHeight: 39 },
  helpRequesterButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2, borderWidth: 1, borderColor: 'transparent', borderRadius: 4 },
  helpRequesterFocused: { borderColor: HelpColors.accent },
  helpRequesterIdentity: { flex: 1, minWidth: 0, gap: 2 },
  helpProfileAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3 },
  helpProfileActionText: { color: HelpColors.secondary, fontSize: 12, fontWeight: '500' },
  helpSection: { maxWidth: 720, gap: 10 },
  helpSectionTitle: { color: HelpColors.primary, fontSize: 17, lineHeight: 24, fontWeight: '500' },
  helpDetailLabel: { color: HelpColors.muted, fontSize: 12, lineHeight: 17, fontWeight: '500', letterSpacing: 0.5 },
  helpParagraph: { color: HelpColors.secondary, fontSize: 16, lineHeight: 26 },
  helpDetailValue: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 9 },
  helpDetailText: { color: HelpColors.secondary, fontSize: 15, lineHeight: 24, textTransform: 'capitalize' },
  helpSkills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  helpSkill: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: HelpColors.divider, borderRadius: 8 },
  helpSkillText: { color: HelpColors.secondary, fontSize: 13, lineHeight: 19 },
  helpAttachments: { gap: 2 },
  helpAttachment: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: HelpColors.divider },
  helpAttachmentText: { flex: 1, minWidth: 0, color: HelpColors.secondary, fontSize: 14, lineHeight: 20 },
  helpComments: { maxWidth: 760, paddingTop: 22, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: HelpColors.divider },
  helpCommentsTitle: { marginBottom: 4, color: HelpColors.primary, fontSize: 17, lineHeight: 26, fontWeight: '600' },
  helpCommentsState: { minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 16 },
  helpCommentsEmpty: { alignItems: 'center', gap: 7, paddingVertical: 28 },
  helpCommentEmptyTitle: { color: HelpColors.primary, fontSize: 14, fontWeight: '500' },
  helpCommentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 16 },
  helpCommentDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: HelpColors.divider },
  helpCommentBody: { flex: 1, minWidth: 0, gap: 8 },
  helpCommentHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 2 },
  helpCommentAuthor: { color: HelpColors.primary, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  helpCommentMeta: { color: HelpColors.muted, fontSize: 12, lineHeight: 18 },
  helpCommentText: { color: HelpColors.secondary, fontSize: 15, lineHeight: 23, flexShrink: 1 },
  helpCommentActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 2 },
  helpCommentTextButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 },
  helpCommentDeleteText: { color: HelpColors.accent, fontSize: 12, lineHeight: 18 },
  helpCommentEdit: { gap: 8 },
  helpCommentEditActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
  helpCommentSaveTextButton: { minWidth: 48, justifyContent: 'center' },
  helpCommentsError: { flex: 1, color: DetailColors.danger, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  helpRetryButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
  helpRetryText: { color: HelpColors.accent, fontSize: 13, fontWeight: '600' },
  helpCommentSuccess: { marginTop: 12, color: HelpColors.success, fontSize: 13, lineHeight: 20 },
  helpComposer: { gap: 10, marginTop: 18, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: HelpColors.divider },
  helpCommentInput: { minHeight: 92, maxHeight: 180, width: '100%', color: HelpColors.primary, fontSize: 15, lineHeight: 22, backgroundColor: DetailColors.surface, borderWidth: 1, borderColor: HelpColors.divider, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top' },
  helpComposerFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  helpSendButton: { minWidth: 94, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 8, backgroundColor: HelpColors.accent },
  helpSendText: { color: HelpColors.primary, fontSize: 13, fontWeight: '600' },
  helpActionBar: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: HelpColors.divider, backgroundColor: HelpColors.background },
  helpActionInner: { width: '100%', maxWidth: 900, flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  helpActionInnerWide: { paddingHorizontal: 36, justifyContent: 'flex-end' },
  helpSaveButton: { flex: 1, minWidth: 82, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: HelpColors.divider, borderRadius: 9, backgroundColor: HelpColors.background },
  helpSaveButtonWide: { flex: 0, width: 120 },
  helpSaveButtonActive: { borderColor: HelpColors.accent, backgroundColor: DetailColors.accentSubtle },
  helpSaveButtonText: { color: HelpColors.primary, fontSize: 14, fontWeight: '600' },
  helpOfferButton: { flex: 2.1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 12, borderRadius: 9, backgroundColor: HelpColors.accent },
  helpOfferButtonWide: { flex: 0, width: 260 },
  helpOfferDisabled: { opacity: 0.55 },
  helpOfferButtonText: { color: HelpColors.primary, fontSize: 14, fontWeight: '600' },
  helpMenu: { width: '100%', maxWidth: 420, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 12, backgroundColor: DetailColors.surface, borderWidth: 1, borderColor: HelpColors.divider, borderRadius: 14 },
  helpMenuHeader: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: HelpColors.divider },
  helpMenuTitle: { color: HelpColors.primary, fontSize: 16, fontWeight: '600' },
  helpMenuClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  helpMenuItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: HelpColors.divider },
  helpMenuText: { color: HelpColors.primary, fontSize: 14, fontWeight: '500' },
  helpMenuDeleteText: { color: DetailColors.danger, fontSize: 14, fontWeight: '500' },
  state: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 },
  muted: { color: DetailColors.textSecondary, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  error: { color: DetailColors.danger, fontSize: 13, lineHeight: 20 },
  link: { color: DetailColors.accent, fontWeight: '600' },
  heroCard: { gap: 18, padding: 18, backgroundColor: DetailColors.surface, borderRadius: 20, borderWidth: 1, borderColor: DetailColors.border },
  badges: { gap: 12 },
  kindBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: DetailColors.accentSubtle },
  kindText: { color: DetailColors.accent, fontSize: 11, fontWeight: '600', letterSpacing: 0.6 },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  categoryBadge: { color: DetailColors.textSecondary, fontSize: 12, fontWeight: '500', backgroundColor: DetailColors.surfaceSecondary, borderWidth: 1, borderColor: DetailColors.border, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, overflow: 'hidden' },
  statusBadge: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderWidth: 1, borderRadius: 999 },
  statusBadgeOpen: { backgroundColor: DetailColors.successSubtle, borderColor: 'rgba(143, 181, 154, 0.35)' },
  statusBadgeProgress: { backgroundColor: DetailColors.warningSubtle, borderColor: 'rgba(201, 169, 120, 0.35)' },
  statusBadgeResolved: { backgroundColor: DetailColors.successSubtle, borderColor: 'rgba(143, 181, 154, 0.35)' },
  statusBadgeNeutral: { backgroundColor: DetailColors.surfaceSecondary, borderColor: DetailColors.border },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusDotOpen: { backgroundColor: DetailColors.success },
  statusDotProgress: { backgroundColor: DetailColors.warning },
  statusDotResolved: { backgroundColor: DetailColors.success },
  statusDotNeutral: { backgroundColor: DetailColors.textMuted },
  statusText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4 },
  statusTextOpen: { color: DetailColors.success },
  statusTextProgress: { color: DetailColors.warning },
  statusTextResolved: { color: DetailColors.success },
  statusTextNeutral: { color: DetailColors.textSecondary },
  title: { color: DetailColors.textPrimary, fontSize: 26, lineHeight: 34, fontWeight: '600' },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  authorCopy: { flex: 1, minWidth: 0, gap: 2 },
  author: { color: DetailColors.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  authorSubline: { color: DetailColors.textMuted, fontSize: 12, lineHeight: 17 },
  authorFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  authorFact: { flexGrow: 1, flexBasis: '46%', minWidth: 125, gap: 3, padding: 10, backgroundColor: DetailColors.surfaceSecondary, borderRadius: 11 },
  factLabel: { color: DetailColors.textMuted, fontSize: 11, lineHeight: 15, fontWeight: '500' },
  factValue: { color: DetailColors.textSecondary, fontSize: 12, lineHeight: 17 },
  sectionCard: { gap: 12, padding: 18, backgroundColor: DetailColors.surface, borderRadius: 18, borderWidth: 1, borderColor: DetailColors.border },
  sectionTitle: { color: DetailColors.textPrimary, fontSize: 17, lineHeight: 25, fontWeight: '600' },
  paragraph: { color: DetailColors.textSecondary, fontSize: 15, lineHeight: 25, marginBottom: 4 },
  interactionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: DetailColors.border },
  interaction: { minHeight: 42, flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 11, backgroundColor: DetailColors.surface },
  interactionText: { color: DetailColors.textSecondary, fontSize: 12, fontWeight: '600' },
  secondary: { color: DetailColors.textSecondary, fontSize: 15, lineHeight: 24 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { color: DetailColors.textSecondary, fontSize: 12, lineHeight: 17, backgroundColor: DetailColors.surfaceSecondary, borderWidth: 1, borderColor: DetailColors.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  attachment: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 11, backgroundColor: DetailColors.surfaceSecondary, borderRadius: 11 },
  attachmentText: { flex: 1, minWidth: 0, color: DetailColors.information, fontSize: 13, lineHeight: 18 },
  primaryPressed: { opacity: 0.84 },
  primaryButton: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, marginTop: 12, borderRadius: 12, backgroundColor: DetailColors.accent },
  disabled: { opacity: 0.55 },
  primaryText: { color: DetailColors.textPrimary, fontSize: 14, fontWeight: '600' },
  ownerActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  secondaryButton: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: DetailColors.border },
  secondaryButtonText: { color: DetailColors.textPrimary, fontSize: 13, fontWeight: '500' },
  deleteButton: { minWidth: 100, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: DetailColors.dangerSubtle },
  deleteText: { color: DetailColors.danger, fontSize: 13, fontWeight: '600' },
  scrim: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0, 0, 0, 0.72)' },
  confirm: { gap: 12, padding: 20, backgroundColor: DetailColors.surface, borderRadius: 18, borderWidth: 1, borderColor: DetailColors.border },
  confirmTitle: { color: DetailColors.textPrimary, fontSize: 20, lineHeight: 26, fontWeight: '600' },
  discussion: { gap: 12, marginTop: 2, padding: 18, borderWidth: 1, borderColor: DetailColors.border, borderRadius: 18, backgroundColor: DetailColors.surface },
  mutedInline: { color: DetailColors.textMuted, fontWeight: '400' },
  discussionError: { padding: 10, borderRadius: 10, backgroundColor: DetailColors.surfaceSecondary, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  suggestion: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderColor: DetailColors.border },
  suggestionBody: { flex: 1, minWidth: 0, gap: 4 },
  suggestionAuthor: { color: DetailColors.textPrimary, fontSize: 13, fontWeight: '600' },
  suggestionInput: { minHeight: 88, maxHeight: 180, color: DetailColors.textPrimary, backgroundColor: DetailColors.surfaceSecondary, borderWidth: 1, borderColor: DetailColors.border, borderRadius: 12, padding: 12, textAlignVertical: 'top', marginTop: 10 },
  suggestionActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addSuggestion: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 7 },
});
