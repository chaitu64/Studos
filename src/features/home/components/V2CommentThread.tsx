import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography } from '@/constants/theme';
import { Avatar } from '@/components/ui/Avatar';
import { CommentThreadSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { v2InteractionRepository, type V2Comment } from '@/services/v2/interactions/v2InteractionRepository';
import { v2ProfileDirectoryRepository, type V2DirectoryProfile } from '@/services/v2/profile/v2ProfileDirectoryRepository';
import { formatStudentName } from '@/utils/studentName';
import { notifyV2CommentChanged } from '@/hooks/v2/useV2Interactions';
import { appAlert } from '@/utils/appAlert';

const PAGE_SIZE = 30;

export function V2CommentThread({ contentId }: { contentId: string }) {
  const { session } = useAuth();
  return <V2CommentThreadContent key={`${session?.user.id || 'signed-out'}:${contentId}`} contentId={contentId} />;
}

function V2CommentThreadContent({ contentId }: { contentId: string }) {
  const { session } = useAuth();
  const [rows, setRows] = useState<V2Comment[]>([]);
  const [replies, setReplies] = useState<Map<string, V2Comment[]>>(() => new Map());
  const [authorProfiles, setAuthorProfiles] = useState<Map<string, V2DirectoryProfile>>(() => new Map());
  const [authorError, setAuthorError] = useState('');
  const [reactions, setReactions] = useState<Map<string, string>>(() => new Map());
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(() => new Set());
  const [replyTo, setReplyTo] = useState<V2Comment | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<V2Comment | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const canWrite = isV2Enabled('V2_INTERACTIONS');

  const loadAuthors = useCallback(async (comments: V2Comment[]) => {
    const authorIds = [...new Set(comments.map((comment) => comment.author_id))];
    if (!authorIds.length) return;
    try {
      const profiles = await v2ProfileDirectoryRepository.byAuthIds(authorIds);
      setAuthorProfiles((current) => new Map([...current, ...profiles]));
      setAuthorError('');
    } catch (cause) {
      setAuthorError(cause instanceof Error ? cause.message : 'Comment author names could not be loaded.');
    }
  }, []);

  const load = useCallback(async (append = false) => {
    if (append && (loadingMore || !hasMore || !rows.length)) return;
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const last = append ? rows[rows.length - 1] : undefined;
      const page = await v2InteractionRepository.comments(contentId, {
        limit: PAGE_SIZE,
        before: last ? { createdAt: last.created_at, id: last.id } : undefined,
      });
      const next = append ? [...rows, ...page] : page;
      setRows(next);
      setHasMore(page.length === PAGE_SIZE);
      const current = await v2InteractionRepository.currentCommentReactions(next.map((row) => row.id));
      setReactions(current);
      void loadAuthors(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Comments could not be loaded.');
    } finally { setLoading(false); setLoadingMore(false); }
  }, [contentId, hasMore, loadAuthors, loadingMore, rows]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void v2InteractionRepository.comments(contentId, { limit: PAGE_SIZE }).then(async (page) => {
        const current = await v2InteractionRepository.currentCommentReactions(page.map((row) => row.id));
        if (active) { setRows(page); setReactions(current); setHasMore(page.length === PAGE_SIZE); setError(''); void loadAuthors(page); }
      }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Comments could not be loaded.'); })
        .finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [contentId, loadAuthors]);

  const submit = async () => {
    const body = draft.trim();
    if (!canWrite || !body || busy) return;
    setBusy(true); setError('');
    try {
      const newId = await v2InteractionRepository.createComment(contentId, body, replyTo?.id);
      const created = await v2InteractionRepository.comment(newId);
      if (created) {
        if (replyTo) setReplies((current) => new Map(current).set(replyTo.id, [...(current.get(replyTo.id) || []), created]));
        else setRows((current) => [created, ...current]);
        void loadAuthors([created]);
      }
      setDraft(''); setReplyTo(null);
      notifyV2CommentChanged(contentId);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Comment could not be posted.'); }
    finally { setBusy(false); }
  };

  const toggleReplies = async (parent: V2Comment) => {
    if (expandedReplies.has(parent.id)) {
      setExpandedReplies((current) => { const next = new Set(current); next.delete(parent.id); return next; }); return;
    }
    if (!replies.has(parent.id)) {
      try {
        const loaded = await v2InteractionRepository.comments(contentId, { parentId: parent.id, limit: PAGE_SIZE });
        setReplies((current) => new Map(current).set(parent.id, loaded));
        const currentReactions = await v2InteractionRepository.currentCommentReactions(loaded.map((row) => row.id));
        setReactions((current) => new Map([...current, ...currentReactions]));
        void loadAuthors(loaded);
      } catch (cause) { setError(cause instanceof Error ? cause.message : 'Replies could not be loaded.'); return; }
    }
    setExpandedReplies((current) => new Set(current).add(parent.id));
  };

  const toggleReaction = async (comment: V2Comment) => {
    if (!canWrite || busy) return;
    const previous = reactions.get(comment.id);
    const enabled = !previous;
    const next = new Map(reactions);
    if (enabled) next.set(comment.id, 'like'); else next.delete(comment.id);
    setReactions(next); setBusy(true);
    try {
      const confirmed = await v2InteractionRepository.setCommentReaction(comment.id, enabled, 'like');
      setReactions((current) => { const result = new Map(current); if (confirmed) result.set(comment.id, 'like'); else result.delete(comment.id); return result; });
    }
    catch (cause) { setReactions((current) => { const restored = new Map(current); if (previous) restored.set(comment.id, previous); else restored.delete(comment.id); return restored; }); setError(cause instanceof Error ? cause.message : 'Reaction could not be saved.'); }
    finally { setBusy(false); }
  };

  const saveEdit = async () => {
    if (!editing || !canWrite || busy) return;
    const body = editDraft.trim(); if (!body) return;
    setBusy(true);
    try {
      await v2InteractionRepository.editComment(editing.id, body);
      const updateRows = (current: V2Comment[]) => current.map((row) => row.id === editing.id ? { ...row, body } : row);
      setRows(updateRows); setReplies((current) => new Map([...current].map(([key, value]) => [key, updateRows(value)])));
      setEditing(null); setEditDraft('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Comment could not be edited.'); }
    finally { setBusy(false); }
  };

  const remove = (comment: V2Comment) => appAlert('Remove comment?', 'Your comment will be removed from this discussion.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => {
      setBusy(true);
      void v2InteractionRepository.removeComment(comment.id).then(() => {
        setRows((current) => current.filter((row) => row.id !== comment.id));
        setReplies((current) => new Map([...current].map(([key, value]) => [key, value.filter((row) => row.id !== comment.id)])));
        notifyV2CommentChanged(contentId);
      }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Comment could not be removed.')).finally(() => setBusy(false));
    } },
  ]);

  const renderComment = (comment: V2Comment, nested = false) => {
    const own = comment.author_id === session?.user.id;
    const isEditing = editing?.id === comment.id;
    const authorProfile = authorProfiles.get(comment.author_id);
    const authorName = formatStudentName(authorProfile);
    return <View key={comment.id} style={[styles.comment, nested && styles.reply]}>
      <Pressable accessibilityRole="link" accessibilityLabel={`View ${authorName}'s profile`} onPress={() => router.push(`/student/real/${comment.author_id}` as never)} style={styles.authorLink}>
        <Avatar uri={authorProfile?.avatar_url || ''} name={authorName} size={32}/>
        <View><Text style={styles.authorName}>{authorName}</Text>{authorProfile?.username ? <Text style={{ color: Colors.textMuted, fontSize: 10 }}>@{authorProfile.username}</Text> : null}</View>
      </Pressable>
      {isEditing ? <TextInput accessibilityLabel="Edit comment" multiline maxLength={5000} value={editDraft} onChangeText={setEditDraft} style={styles.input} /> : <Text selectable style={styles.body}>{comment.body}</Text>}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={reactions.get(comment.id) ? 'Remove like from comment' : 'Like comment'} accessibilityState={{ selected: Boolean(reactions.get(comment.id)), disabled: !canWrite || busy }} disabled={!canWrite || busy} onPress={() => void toggleReaction(comment)} style={styles.action}><Ionicons name={reactions.get(comment.id) ? 'heart' : 'heart-outline'} size={15} color={reactions.get(comment.id) ? Colors.primary : Colors.textMuted}/><Text style={styles.actionText}>Like</Text></Pressable>
        {!nested ? <Pressable accessibilityRole="button" onPress={() => { setReplyTo(comment); setDraft(''); }} style={styles.action}><Ionicons name="chatbubble-outline" size={14} color={Colors.textMuted}/><Text style={styles.actionText}>Reply</Text></Pressable> : null}
        {!nested ? <Pressable accessibilityRole="button" onPress={() => void toggleReplies(comment)} style={styles.action}><Text style={styles.actionText}>{expandedReplies.has(comment.id) ? 'Hide replies' : 'Replies'}</Text></Pressable> : null}
        {own && canWrite ? isEditing ? <><Pressable accessibilityRole="button" disabled={busy || !editDraft.trim()} onPress={() => void saveEdit()} style={styles.action}><Text style={styles.actionAccent}>Save</Text></Pressable><Pressable accessibilityRole="button" onPress={() => { setEditing(null); setEditDraft(''); }} style={styles.action}><Text style={styles.actionText}>Cancel</Text></Pressable></> : <><Pressable accessibilityRole="button" onPress={() => { setEditing(comment); setEditDraft(comment.body); }} style={styles.action}><Text style={styles.actionText}>Edit</Text></Pressable><Pressable accessibilityRole="button" onPress={() => remove(comment)} style={styles.action}><Text style={styles.actionText}>Remove</Text></Pressable></> : null}
      </View>
      {expandedReplies.has(comment.id) ? <View>{(replies.get(comment.id) || []).map((reply) => renderComment(reply, true))}</View> : null}
    </View>;
  };

  return <View style={styles.container}>
    <Text accessibilityRole="header" style={styles.heading}>Discussion</Text>
    {loading ? <CommentThreadSkeleton count={3} /> : rows.length ? rows.map((row) => renderComment(row)) : <Text style={styles.empty}>No comments yet.</Text>}
    {hasMore && !loading ? <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void load(true)} style={styles.more}>{loadingMore ? <ActivityIndicator size="small" color={Colors.primary}/> : <Text style={styles.actionAccent}>Load older comments</Text>}</Pressable> : null}
    {replyTo ? <Text style={styles.replying}>Replying to a comment <Pressable onPress={() => setReplyTo(null)}><Text style={styles.actionAccent}>Cancel</Text></Pressable></Text> : null}
    {canWrite ? <View style={styles.composer}><TextInput accessibilityLabel={replyTo ? 'Write a reply' : 'Write a comment'} multiline maxLength={5000} value={draft} onChangeText={setDraft} placeholder={replyTo ? 'Write a reply…' : 'Add to the discussion…'} placeholderTextColor={Colors.textMuted} style={styles.input}/><Pressable accessibilityRole="button" accessibilityLabel={replyTo ? 'Post reply' : 'Post comment'} accessibilityState={{ disabled: busy || !draft.trim() }} disabled={busy || !draft.trim()} onPress={() => void submit()} style={styles.send}>{busy ? <ActivityIndicator size="small" color={Colors.textOnPrimary}/> : <Ionicons name="arrow-up" size={18} color={Colors.textOnPrimary}/>}</Pressable></View> : null}
    {authorError ? <Text accessibilityRole="alert" style={styles.error}>Commenter names unavailable: {authorError}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { marginTop: 20, gap: 12 }, heading: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold },
  comment: { gap: 7, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.divider }, authorLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8 }, authorName: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  reply: { marginLeft: 16, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: Colors.divider },
  body: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'center' }, action: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 4 }, actionText: { color: Colors.textMuted, fontSize: 12 }, actionAccent: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
  empty: { color: Colors.textMuted, fontSize: 13 }, more: { minHeight: 40, justifyContent: 'center', alignItems: 'center' }, replying: { color: Colors.textMuted, fontSize: 12 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 }, input: { flex: 1, minHeight: 42, maxHeight: 110, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: 16, color: Colors.textPrimary, fontSize: 13 }, send: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: Colors.primary }, error: { color: Colors.error, fontSize: 12 },
});
