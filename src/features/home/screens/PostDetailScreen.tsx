import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/navigation/safeBack';
import { DetailHeader } from '@/components/navigation/Header';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { CommentThreadSkeleton, DetailPageSkeleton } from '@/components/ui/Skeleton';
import { CommunityPollCard } from '@/features/home/components/CommunityPollCard';
import { Button } from '@/components/ui/Button';
import type { ContentVisibility } from '@/components/ui/VisibilitySelector';
import { DetailColors } from '@/constants/detailTheme';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { postService } from '@/services/postService';
import type { CommunityPost, CommunityPostComment } from '@/types/index';
import { subscribeSavedContentChanges } from '@/services/shared/events/savedContentEvents';
import { appAlert } from '@/utils/appAlert';
import { normalizeHashtagList } from '@/utils/hashtag';

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function PostDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  useEffect(() => { if (id) router.replace({ pathname: '/v2-content/[id]', params: { id } } as never); }, [id]);
  const { width } = useWindowDimensions();
  const isWideScreen = width >= 640;
  const { session } = useAuth();
  const { toggleLikePost, toggleSavePost, addPostComment, deleteCommunityPost } = useApp();
  const [post, setPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<CommunityPostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [commentsError, setCommentsError] = useState('');
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentInputFocused, setCommentInputFocused] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentSuccess, setCommentSuccess] = useState('');
  const [focusedAction, setFocusedAction] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [commentActionBusy, setCommentActionBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [postActionsOpen, setPostActionsOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editLinks, setEditLinks] = useState('');
  const [editGithub, setEditGithub] = useState('');
  const [editDemo, setEditDemo] = useState('');
  const [editTechnologies, setEditTechnologies] = useState('');
  const [editRoles, setEditRoles] = useState('');
  const [editVisibility, setEditVisibility] = useState<ContentVisibility>('public');
  const [busy, setBusy] = useState(false);
  const deleteInFlight = useRef(false);
  const [interactionError, setInteractionError] = useState('');
  const [actionError, setActionError] = useState('');

  const loadComments = useCallback(async () => {
    if (!id) return;
    setCommentsLoading(true);
    setCommentsError('');
    try {
      setComments(await postService.comments(id));
    } catch (cause) {
      setCommentsError(cause instanceof Error ? cause.message : 'Comments could not be loaded.');
    } finally {
      setCommentsLoading(false);
    }
  }, [id]);

  const load = useCallback(async (isRefresh = false) => {
    if (!id) {
      setError('This post link is incomplete.');
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const value = await postService.getById(id);
      setPost(value);
      setTitle(value.title);
      setBody(value.content);
      setEditTags((value.tags || []).join(', '));
      setEditLinks((value.links || []).join(', '));
      setEditVisibility(value.visibility || 'public');
      setEditGithub(value.githubUrl || '');
      setEditDemo(value.demoUrl || '');
      setEditTechnologies((value.technologies || []).join(', '));
      setEditRoles((value.rolesNeeded || []).join(', '));
      await loadComments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This post could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, loadComments]);

  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);
  useEffect(() => subscribeSavedContentChanges((change) => {
    if (change.kind === 'post' && change.id === id) setPost((current) => current ? { ...current, isSaved: change.saved } : current);
  }), [id]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.id = 'post-editor-description-scrollbar';
    style.textContent = '#post-edit-description { overflow-y: auto !important; scrollbar-width: none; -ms-overflow-style: none; } #post-edit-description::-webkit-scrollbar { display: none; width: 0; height: 0; }';
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const own = Boolean(session && post && session.user.id === post.author.id);
  const commentCount = comments.length;
  const authorRoute = useMemo(() => {
    const identity = post?.author.identity;
    if (!identity) return null;
    return `/student/${identity.type}/${identity.id}`;
  }, [post?.author.identity]);

  const retry = () => { void load(); };
  const handleLike = async () => {
    if (!post || busy) return;
    setInteractionError('');
    setBusy(true);
    try {
      await toggleLikePost(post.id);
      setPost((current) => current ? { ...current, isLiked: !current.isLiked, likesCount: Math.max(0, (current.likesCount || 0) + (current.isLiked ? -1 : 1)) } : current);
    } catch (cause) { setInteractionError(cause instanceof Error ? cause.message : 'Could not update reaction. Please try again.'); }
    finally { setBusy(false); }
  };
  const handleSave = async () => {
    if (!post || busy) return;
    setInteractionError('');
    setBusy(true);
    try {
      await toggleSavePost(post.id);
    } catch (cause) { setInteractionError(cause instanceof Error ? cause.message : 'Could not update saved posts. Please try again.'); }
    finally { setBusy(false); }
  };
  const handleComment = async () => {
    const value = commentText.trim();
    if (!post || !value || commentBusy) return;
    setCommentBusy(true);
    try {
      const created = await addPostComment(post.id, value);
      setComments((current) => [...current, created]);
      setPost((current) => current ? { ...current, commentsCount: (current.commentsCount || 0) + 1 } : current);
      setCommentText('');
      setCommentSuccess('Comment added.');
    } catch (cause) { appAlert('Comment not sent', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setCommentBusy(false); }
  };
  const saveCommentEdit = async () => {
    const value = editingCommentText.trim();
    if (!editingCommentId || !value || commentActionBusy) return;
    setCommentActionBusy(true);
    try {
      const updated = await postService.updateComment(editingCommentId, value);
      setComments((current) => current.map((comment) => comment.id === updated.id ? updated : comment));
      setEditingCommentId(null); setEditingCommentText('');
    } catch (cause) { appAlert('Could not edit comment', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setCommentActionBusy(false); }
  };
  const deleteComment = (commentId: string) => appAlert('Delete your comment?', 'This cannot be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      if (commentActionBusy) return;
      setCommentActionBusy(true);
      try {
        await postService.deleteComment(commentId);
        setComments((current) => current.filter((comment) => comment.id !== commentId));
        setPost((current) => current ? { ...current, commentsCount: Math.max(0, (current.commentsCount || 0) - 1) } : current);
      } catch (cause) { appAlert('Could not delete comment', cause instanceof Error ? cause.message : 'Please try again.'); }
      finally { setCommentActionBusy(false); }
    } },
  ]);
  const saveEdit = async () => {
    const nextTitle = title.trim(); const nextBody = body.trim();
    if (!post || !nextTitle || !nextBody || busy) return;
    setActionError('');
    const links = editLinks.split(/[\s,]+/).map((value) => value.trim()).filter(Boolean);
    const projectLinks = post.type === 'project' ? [editGithub.trim(), editDemo.trim()].filter(Boolean) : [];
    for (const value of [...links, ...projectLinks]) {
      try { const parsed = new URL(value); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(); }
      catch { setActionError('Use complete http or https links.'); return; }
    }
    const tags = normalizeHashtagList(editTags.split(','));
    setBusy(true);
    try {
      const metadata = post.type === 'project' ? { ...post.metadata, githubUrl: editGithub.trim() || null, demoUrl: editDemo.trim() || null, technologies: editTechnologies.split(',').map((value) => value.trim()).filter(Boolean), rolesNeeded: editRoles.split(',').map((value) => value.trim()).filter(Boolean) } : post.metadata;
      const value = await postService.update(id, { title: nextTitle, content: nextBody, tags, links, metadata, visibility: editVisibility });
      setPost(value);
      setEditing(false);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not save changes. Please try again.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!post || busy || deleteInFlight.current) return;
    deleteInFlight.current = true;
    setActionError('');
    setBusy(true);
    try {
      const recoverable = await deleteCommunityPost(post.id);
      setDeleteConfirmOpen(false);
      safeBack();
      appAlert('Post deleted', recoverable
        ? 'You can restore it from Settings → Recently Deleted.'
        : 'This content type does not support restoration.');
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not delete post. Please try again.');
    } finally {
      deleteInFlight.current = false;
      setBusy(false);
    }
  };

  if (loading) return <SafeAreaView style={styles.safe} edges={['top']}><DetailHeader title="Post" /><DetailPageSkeleton showHeader={false} showImage /></SafeAreaView>;
  if (!post) return <SafeAreaView style={styles.safe} edges={['top']}><DetailHeader title="Post" /><View style={styles.state}><View style={styles.stateIcon}><Ionicons name="cloud-offline-outline" size={24} color={DetailColors.textMuted} /></View><Text style={styles.stateTitle}>Post unavailable</Text><Text style={styles.muted}>{error || 'This post may have been removed.'}</Text><Button title="Try again" onPress={retry} /><Button title="Go back" variant="ghost" onPress={() => safeBack()} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <DetailHeader title="Post" rightAccessory={own ? <View style={styles.ownerActions}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit post" onPress={() => { setActionError(''); setEditing(true); }} style={styles.editPostButton}>
          <Ionicons name="create-outline" size={17} color={DetailColors.textPrimary} />
          <Text style={styles.editPostButtonText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="More post options" accessibilityState={{ expanded: postActionsOpen }} onPress={() => setPostActionsOpen(true)} style={styles.iconButton}><Ionicons name="ellipsis-horizontal" size={21} color={DetailColors.textPrimary} /></TouchableOpacity>
      </View> : undefined} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={DetailColors.accent} colors={[DetailColors.accent]} />}>
      <View style={styles.postContent}>
        <View style={styles.authorRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`View ${post.author.name}'s profile`} disabled={!authorRoute} onPress={() => authorRoute && router.push(authorRoute as never)} style={styles.authorPress}>
            <Avatar uri={post.author.avatar} name={post.author.name} size={46} />
            <View style={styles.authorCopy}>
              <Text style={styles.authorName} numberOfLines={1}>{post.author.name}</Text>
              {post.author.username ? <Text style={{ color: DetailColors.textMuted, fontSize: 11 }}>@{post.author.username}</Text> : null}
              <Text style={styles.meta} numberOfLines={2}>{formatAcademicInfo({ college: post.author.college, branch: post.author.role }) || 'STUDOS student'}</Text>
              <Text style={styles.authorDate}>{formatDate(post.createdAt)}</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.typeBadgeWrap}><Text style={styles.typeBadge}>{post.type === 'project' ? 'BUILD' : post.type === 'poll' ? 'POLL' : post.type === 'question' ? 'PROBLEM' : post.type === 'event_collab' ? 'HELP NEEDED' : 'POST'}</Text></View>
        </View>
        <Text style={styles.postTitle}>{post.title}</Text>
        <Text style={styles.postBody}>{post.content}</Text>
        {post.tags?.length ? <View style={styles.tags}>{post.tags.map((tag) => <Text key={tag} style={styles.tagText}>#{tag.replace(/^#/, '')}</Text>)}</View> : null}
        {post.images?.map((uri, index) => <Image key={`${uri}-${index}`} accessibilityLabel={`Post image ${index + 1}`} source={{ uri }} style={styles.image} />)}
        {[...(post.links || []), ...(post.githubUrl ? [post.githubUrl] : []), ...(post.demoUrl ? [post.demoUrl] : [])].map((url) => <TouchableOpacity key={url} accessibilityRole="link" onPress={() => { try { const parsed = new URL(url); if (['https:', 'http:'].includes(parsed.protocol)) void Linking.openURL(parsed.toString()); } catch { /* Ignore invalid stored URLs. */ } }} style={styles.resourceLink}><Ionicons name="link-outline" size={17} color={DetailColors.information}/><Text numberOfLines={2} style={styles.resourceLinkText}>{url}</Text><Ionicons name="open-outline" size={15} color={DetailColors.textMuted}/></TouchableOpacity>)}
        {post.attachments?.map((url, index) => <TouchableOpacity key={`${url}:${index}`} accessibilityRole="link" onPress={() => { try { const parsed = new URL(url); if (['https:', 'http:'].includes(parsed.protocol)) void Linking.openURL(parsed.toString()); } catch { /* Ignore invalid stored URLs. */ } }} style={styles.resourceLink}><Ionicons name="document-attach-outline" size={17} color={DetailColors.information}/><Text numberOfLines={1} style={styles.resourceLinkText}>Open attachment {index + 1}</Text><Ionicons name="open-outline" size={15} color={DetailColors.textMuted}/></TouchableOpacity>)}
        {post.type === 'poll' && typeof post.metadata?.pollId === 'string' ? <CommunityPollCard pollId={post.metadata.pollId} variant="detail"/> : null}
        {post.technologies?.length ? <View style={styles.technologyNote}><Ionicons name="code-slash-outline" size={15} color={DetailColors.accent}/><Text style={styles.technologyText}>Built with {post.technologies.join(' · ')}</Text></View> : null}
        <View style={styles.actions}>
          {post.likesAvailable !== false ? <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`${post.isLiked ? 'Unlike' : 'Like'} post, ${post.likesCount ?? 0} likes`} accessibilityState={{ selected: Boolean(post.isLiked), disabled: busy }} disabled={busy} onFocus={() => setFocusedAction('like')} onBlur={() => setFocusedAction(null)} onPress={() => void handleLike()} style={[styles.action, post.isLiked && styles.actionSelected, focusedAction === 'like' && styles.actionFocused]}><Ionicons name={post.type === 'project' ? (post.isLiked ? 'flash' : 'flash-outline') : (post.isLiked ? 'heart' : 'heart-outline')} size={17} color={post.isLiked ? DetailColors.accent : DetailColors.textSecondary} /><Text style={[styles.actionCount, post.isLiked && styles.actionActive]}>{post.likesCount ?? 0}</Text></TouchableOpacity> : <Text style={styles.actionUnavailable}>Likes unavailable</Text>}
          {post.savesAvailable !== false ? <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={post.isSaved ? 'Remove from saved posts' : 'Save post'} accessibilityState={{ selected: Boolean(post.isSaved), disabled: busy }} disabled={busy} onFocus={() => setFocusedAction('save')} onBlur={() => setFocusedAction(null)} onPress={() => void handleSave()} style={[styles.action, styles.saveAction, post.isSaved && styles.actionSelected, focusedAction === 'save' && styles.actionFocused]}><Ionicons name={post.isSaved ? 'bookmark' : 'bookmark-outline'} size={17} color={post.isSaved ? DetailColors.accent : DetailColors.textSecondary} /><Text style={[styles.actionCount, post.isSaved && styles.actionActive]}>{post.isSaved ? 'Saved' : 'Save'}</Text></TouchableOpacity> : null}
        </View>
        {interactionError ? <Text accessibilityRole="alert" style={styles.inlineErrorText}>{interactionError}</Text> : null}
      </View>

      <View style={styles.commentsHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Comments ({commentCount})</Text>
      </View>
      {post.commentsAvailable === false ? <Text style={styles.commentsUnavailable}>Comments unavailable.</Text> : <>
        <View style={styles.composer}>
          <TextInput
            accessibilityLabel="Write a comment"
            value={commentText}
            onChangeText={(value) => { setCommentText(value); setCommentSuccess(''); }}
            onFocus={() => setCommentInputFocused(true)}
            onBlur={() => setCommentInputFocused(false)}
            placeholder="Share your thoughts..."
            placeholderTextColor={DetailColors.textMuted}
            multiline
            maxLength={3000}
            selectionColor={DetailColors.accent}
            style={[styles.commentInput, commentInputFocused && styles.commentInputFocused]}
          />
          <TouchableOpacity
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Send comment"
            accessibilityState={{ disabled: !commentText.trim() || commentBusy, busy: commentBusy }}
            disabled={!commentText.trim() || commentBusy}
            onPress={() => void handleComment()}
            style={[styles.sendButton, (!commentText.trim() || commentBusy) && styles.sendDisabled]}
          >
            {commentBusy ? <ActivityIndicator size="small" color={DetailColors.textPrimary} /> : <Ionicons name="arrow-up" size={19} color={DetailColors.textPrimary} />}
          </TouchableOpacity>
        </View>
        {commentSuccess ? <Text accessibilityLiveRegion="polite" style={styles.commentSuccess}>{commentSuccess}</Text> : null}
        {commentsLoading ? <CommentThreadSkeleton count={3} />
          : commentsError ? <View style={styles.inlineError}><Text style={styles.errorText}>{commentsError}</Text><TouchableOpacity accessibilityRole="button" onPress={() => void loadComments()} style={styles.retry}><Text style={styles.retryText}>Retry</Text></TouchableOpacity></View>
            : comments.length ? comments.map((comment) => {
              const openAuthor = () => router.push(`/student/real/${comment.userId}` as never);
              return <View key={comment.id} style={styles.commentRow}>
                <TouchableOpacity accessibilityRole="link" accessibilityLabel={`View ${comment.userName}'s profile`} onPress={openAuthor}>
                  <Avatar uri={comment.userAvatar} name={comment.userName} size={38} />
                </TouchableOpacity>
                <View style={styles.commentCopy}>
                  <View style={styles.commentMeta}>
                    <TouchableOpacity accessibilityRole="link" accessibilityLabel={`View ${comment.userName}'s profile`} onPress={openAuthor}><Text style={styles.commentName}>{comment.userName}</Text></TouchableOpacity>
                    {comment.userUsername ? <Text style={{ color: DetailColors.textMuted, fontSize: 11 }}>@{comment.userUsername}</Text> : null}
                    {comment.userRole ? <Text style={styles.commentRole}> · {comment.userRole}</Text> : null}
                  </View>
                  {editingCommentId === comment.id ? <>
                    <TextInput accessibilityLabel="Edit comment" value={editingCommentText} onChangeText={setEditingCommentText} multiline maxLength={3000} selectionColor={DetailColors.accent} style={styles.editCommentInput} />
                    <View style={styles.commentActions}>
                      <TouchableOpacity accessibilityRole="button" disabled={!editingCommentText.trim() || commentActionBusy} onPress={() => void saveCommentEdit()}><Text style={styles.commentActionPrimary}>{commentActionBusy ? 'Saving…' : 'Save'}</Text></TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button" onPress={() => { setEditingCommentId(null); setEditingCommentText(''); }}><Text style={styles.commentAction}>Cancel</Text></TouchableOpacity>
                    </View>
                  </> : <>
                    <Text style={styles.commentBody}>{comment.content}</Text>
                    <Text style={styles.commentTime}>{formatDate(comment.createdAt)}{comment.updatedAt && comment.updatedAt !== comment.createdAt ? ' · edited' : ''}</Text>
                    {comment.isOwn ? <View style={styles.commentActions}>
                      <TouchableOpacity accessibilityRole="button" onPress={() => { setEditingCommentId(comment.id); setEditingCommentText(comment.content); }}><Text style={styles.commentAction}>Edit</Text></TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button" disabled={commentActionBusy} onPress={() => deleteComment(comment.id)}><Text style={styles.commentActionDanger}>Delete</Text></TouchableOpacity>
                    </View> : null}
                  </>}
                </View>
              </View>;
            })
              : <View accessibilityLabel="No comments yet. Be the first to share your thoughts." style={styles.emptyComments}><Ionicons name="chatbubbles-outline" size={20} color={DetailColors.textMuted} accessible={false} /><View style={styles.emptyCopy}><Text style={styles.emptyTitle}>No comments yet</Text><Text style={styles.muted}>Be the first to share your thoughts.</Text></View></View>}
      </>}
    </ScrollView>

    <Modal visible={postActionsOpen} transparent animationType="fade" onRequestClose={() => setPostActionsOpen(false)}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close post options" style={StyleSheet.absoluteFill} onPress={() => setPostActionsOpen(false)} />
        <View style={styles.actionMenu}>
          <TouchableOpacity accessibilityRole="button" onPress={() => { setActionError(''); setPostActionsOpen(false); setDeleteConfirmOpen(true); }} style={styles.menuItem}>
            <Ionicons name="trash-outline" size={19} color={DetailColors.danger} />
            <Text style={styles.menuItemDanger}>Delete post</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={() => setPostActionsOpen(false)} style={styles.menuCancel}>
            <Text style={styles.menuItemText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>

    <Modal visible={deleteConfirmOpen} transparent animationType="fade" onRequestClose={() => { if (!busy) setDeleteConfirmOpen(false); }}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close delete confirmation" style={StyleSheet.absoluteFill} onPress={() => { if (!busy) setDeleteConfirmOpen(false); }} />
        <View style={styles.confirmCard}>
          <Text style={styles.sectionTitle}>Delete this post?</Text>
          <Text style={styles.confirmText}>This removes the post from your campus feed. If its content type supports recovery, you can restore it from Settings → Recently Deleted.</Text>
          {actionError ? <Text accessibilityRole="alert" style={styles.inlineErrorText}>{actionError}</Text> : null}
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => void remove()} style={[styles.deleteButton, busy && styles.disabledButton]}>
            {busy ? <ActivityIndicator size="small" color={DetailColors.textPrimary} /> : null}
            <Text style={styles.deleteButtonText}>{busy ? 'Deleting…' : 'Delete post'}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => setDeleteConfirmOpen(false)} style={styles.cancelButton}>
            <Text style={styles.menuItemText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>

    <Modal visible={editing} transparent animationType="slide" onRequestClose={() => { if (!busy) setEditing(false); }}>
      <KeyboardAvoidingView style={[styles.editOverlay, isWideScreen && styles.editOverlayWide]} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close editor" disabled={busy} style={StyleSheet.absoluteFill} onPress={() => setEditing(false)} />
        <View style={[styles.editCard, isWideScreen && styles.editCardWide]}>
          <View style={styles.modalHeader}>
            <View style={styles.editorHeading}>
              <Text style={styles.sectionTitle}>Edit {post.type === 'project' ? 'Build' : 'post'}</Text>
              <Text style={styles.editorHint}>Update your post details below.</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close editor" disabled={busy} onPress={() => setEditing(false)} style={styles.iconButton}><Ionicons name="close" size={20} color={DetailColors.textPrimary} /></TouchableOpacity>
          </View>
          {actionError ? <Text accessibilityRole="alert" style={styles.inlineErrorText}>{actionError}</Text> : null}
          <ScrollView style={styles.editFormScroll} contentContainerStyle={styles.editFormContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Title <Text style={styles.requiredMark}>*</Text></Text>
              <TextInput accessibilityLabel="Post title" value={title} onChangeText={setTitle} placeholder="Give your post a clear title" placeholderTextColor={DetailColors.textMuted} selectionColor={DetailColors.accent} maxLength={160} style={styles.input} />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Description <Text style={styles.requiredMark}>*</Text></Text>
              <TextInput
                accessibilityLabel="Post details"
                nativeID="post-edit-description"
                value={body}
                onChangeText={setBody}
                placeholder="What would you like to share?"
                placeholderTextColor={DetailColors.textMuted}
                selectionColor={DetailColors.accent}
                multiline
                maxLength={5000}
                scrollEnabled
                style={[styles.input, styles.bodyTextArea]}
              />
            </View>
            {post.type === 'project' ? <>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>GitHub URL</Text>
                <TextInput accessibilityLabel="GitHub URL" value={editGithub} onChangeText={setEditGithub} placeholder="https://github.com/..." placeholderTextColor={DetailColors.textMuted} autoCapitalize="none" selectionColor={DetailColors.accent} style={styles.input} />
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Live demo URL</Text>
                <TextInput accessibilityLabel="Live demo URL" value={editDemo} onChangeText={setEditDemo} placeholder="https://..." placeholderTextColor={DetailColors.textMuted} autoCapitalize="none" selectionColor={DetailColors.accent} style={styles.input} />
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Technologies</Text>
                <TextInput accessibilityLabel="Technologies" value={editTechnologies} onChangeText={setEditTechnologies} placeholder="Separate technologies with commas" placeholderTextColor={DetailColors.textMuted} selectionColor={DetailColors.accent} style={styles.input} />
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Collaboration roles</Text>
                <TextInput accessibilityLabel="Collaboration roles" value={editRoles} onChangeText={setEditRoles} placeholder="Separate roles with commas" placeholderTextColor={DetailColors.textMuted} selectionColor={DetailColors.accent} style={styles.input} />
              </View>
            </> : null}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Tags</Text>
              <TextInput accessibilityLabel="Tags" value={editTags} onChangeText={setEditTags} placeholder="Separate tags with commas" placeholderTextColor={DetailColors.textMuted} selectionColor={DetailColors.accent} multiline style={[styles.input, styles.listTextArea]} />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Links</Text>
              <TextInput nativeID="post-edit-links" accessibilityLabel="Links" value={editLinks} onChangeText={setEditLinks} placeholder="Links, comma-separated" placeholderTextColor={DetailColors.textMuted} autoCapitalize="none" selectionColor={DetailColors.accent} style={styles.input} />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Visibility</Text>
              <View style={styles.visibilityRow}>
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: editVisibility === 'public' }} onPress={() => setEditVisibility('public')} style={styles.visibilityOption}>
                  <Ionicons name="globe-outline" size={17} color={editVisibility === 'public' ? DetailColors.accent : DetailColors.textSecondary} />
                  <Text style={[styles.visibilityText, editVisibility === 'public' && styles.visibilitySelected]}>Public</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: editVisibility === 'private' }} onPress={() => setEditVisibility('private')} style={styles.visibilityOption}>
                  <Ionicons name="lock-closed-outline" size={17} color={editVisibility === 'private' ? DetailColors.accent : DetailColors.textSecondary} />
                  <Text style={[styles.visibilityText, editVisibility === 'private' && styles.visibilitySelected]}>Private</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
          <View style={styles.editFooter}>
            <Button title="Save changes" onPress={() => void saveEdit()} disabled={busy || !title.trim() || !body.trim()} loading={busy} style={styles.saveEditButton} />
            <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => setEditing(false)} style={styles.cancelEditButton}>
              <Text style={styles.cancelEditButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DetailColors.background },
  topBar: { minHeight: 60, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border, backgroundColor: DetailColors.background },
  topTitle: { color: DetailColors.textPrimary, fontSize: 16, fontWeight: '600' },
  iconButton: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconSpacer: { width: 44 },
  ownerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editPostButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 12, backgroundColor: DetailColors.surfaceElevated },
  editPostButtonText: { color: DetailColors.textPrimary, fontSize: 14, fontWeight: '600' },
  content: { width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 24, paddingBottom: 48, gap: 18 },
  postContent: { width: '100%', gap: 14 },
  authorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  authorPress: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11 },
  authorCopy: { flex: 1, minWidth: 0, gap: 2 },
  authorName: { color: DetailColors.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  authorDate: { color: DetailColors.textMuted, fontSize: 12, lineHeight: 17 },
  meta: { color: DetailColors.textSecondary, fontSize: 13, lineHeight: 18 },
  typeBadgeWrap: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, backgroundColor: DetailColors.surfaceElevated, borderWidth: 1, borderColor: DetailColors.border },
  typeBadge: { maxWidth: 112, color: DetailColors.textPrimary, fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.7, textAlign: 'center' },
  postTitle: { color: DetailColors.textPrimary, fontSize: 24, lineHeight: 32, fontWeight: '700', marginTop: 3 },
  postBody: { color: DetailColors.textSecondary, fontSize: 15, lineHeight: 24 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 6 },
  tagText: { color: DetailColors.textSecondary, fontSize: 12, lineHeight: 18, fontWeight: '500' },
  image: { width: '100%', aspectRatio: 16 / 10, maxHeight: 360, resizeMode: 'cover', borderRadius: 12, borderWidth: 1, borderColor: DetailColors.border, backgroundColor: DetailColors.surfaceElevated },
  resourceLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border },
  resourceLinkText: { flex: 1, minWidth: 0, color: DetailColors.information, fontSize: 13, lineHeight: 18 },
  technologyNote: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  technologyText: { flex: 1, minWidth: 0, color: DetailColors.textSecondary, fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, paddingVertical: 12, borderTopWidth: 1, borderTopColor: DetailColors.border, borderBottomWidth: 1, borderBottomColor: DetailColors.border },
  action: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: DetailColors.border, backgroundColor: DetailColors.surfaceElevated, borderRadius: 8 },
  saveAction: { marginLeft: 'auto' },
  actionSelected: { backgroundColor: DetailColors.accentSubtle, borderColor: DetailColors.accent },
  actionFocused: { borderColor: DetailColors.accent },
  actionCount: { color: DetailColors.textSecondary, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  actionUnavailable: { minHeight: 44, minWidth: 88, textAlign: 'center', textAlignVertical: 'center', color: DetailColors.textMuted, fontSize: 12 },
  actionActive: { color: DetailColors.accent, fontWeight: '700' },
  commentsHeader: { minHeight: 40, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2, marginTop: 2 },
  sectionTitle: { color: DetailColors.textPrimary, fontSize: 20, lineHeight: 26, fontWeight: '600' },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border },
  commentCopy: { flex: 1, minWidth: 0 },
  commentMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  commentName: { color: DetailColors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  commentRole: { color: DetailColors.textMuted, fontSize: 12, lineHeight: 18 },
  commentBody: { color: DetailColors.textSecondary, fontSize: 14, lineHeight: 22, marginTop: 7 },
  commentTime: { color: DetailColors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 8 },
  commentActions: { flexDirection: 'row', gap: 16, marginTop: 7 },
  commentAction: { color: DetailColors.textMuted, fontSize: 12, fontWeight: '600', paddingVertical: 7 },
  commentActionPrimary: { color: DetailColors.accent, fontSize: 12, fontWeight: '600', paddingVertical: 7 },
  commentActionDanger: { color: DetailColors.danger, fontSize: 12, fontWeight: '600', paddingVertical: 7 },
  editCommentInput: { minHeight: 64, marginTop: 10, padding: 12, color: DetailColors.textPrimary, backgroundColor: DetailColors.surfaceSecondary, borderColor: DetailColors.border, borderWidth: 1, borderRadius: 12, textAlignVertical: 'top' },
  emptyComments: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border },
  emptyCopy: { flex: 1, minWidth: 0, gap: 4 },
  emptyTitle: { color: DetailColors.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: '500' },
  commentsUnavailable: { color: DetailColors.textMuted, fontSize: 13, lineHeight: 20, paddingVertical: 16 },
  commentSuccess: { color: DetailColors.textSecondary, fontSize: 12, lineHeight: 18, paddingTop: 6 },
  muted: { color: DetailColors.textSecondary, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  inlineState: { minHeight: 64, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9 },
  inlineError: { padding: 14, backgroundColor: DetailColors.dangerSubtle, borderRadius: 12, gap: 8 },
  errorText: { color: DetailColors.danger, fontSize: 13, lineHeight: 19 },
  retry: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: 5 },
  retryText: { color: DetailColors.accent, fontWeight: '600' },
  composer: { minHeight: 64, flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: DetailColors.border },
  commentInput: { flex: 1, maxHeight: 140, minHeight: 44, color: DetailColors.textPrimary, fontSize: 14, lineHeight: 21, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top', borderWidth: 1, borderColor: DetailColors.border, borderRadius: 11 },
  commentInputFocused: { borderColor: DetailColors.accent },
  sendButton: { width: 44, height: 44, borderRadius: 999, backgroundColor: DetailColors.accent, alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { opacity: 0.5 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 13 },
  stateIcon: { width: 56, height: 56, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: DetailColors.surfaceElevated },
  stateTitle: { color: DetailColors.textPrimary, fontSize: 20, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.78)' },
  editOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.78)' },
  editOverlayWide: { justifyContent: 'center', alignItems: 'center', padding: 16 },
  actionMenu: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26, backgroundColor: DetailColors.surfaceSecondary, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 4 },
  menuItem: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 },
  menuItemText: { color: DetailColors.textPrimary, fontSize: 15, fontWeight: '500' },
  menuItemDanger: { color: DetailColors.danger, fontSize: 15, fontWeight: '500' },
  menuCancel: { minHeight: 46, justifyContent: 'center', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: DetailColors.border, marginTop: 4 },
  confirmCard: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 20, backgroundColor: DetailColors.surfaceSecondary, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 12 },
  confirmText: { color: DetailColors.textSecondary, fontSize: 14, lineHeight: 21 },
  deleteButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: DetailColors.danger, borderRadius: 12 },
  deleteButtonText: { color: DetailColors.textPrimary, fontSize: 14, fontWeight: '600' },
  cancelButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  disabledButton: { opacity: 0.6 },
  inlineErrorText: { color: DetailColors.danger, fontSize: 13, lineHeight: 19, paddingHorizontal: 2 },
  editCard: { width: '100%', height: '100%', maxHeight: '100%', backgroundColor: DetailColors.surfaceSecondary, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 18, paddingHorizontal: 20, paddingBottom: 0 },
  editCardWide: { width: '100%', maxWidth: 640, height: '100%', maxHeight: '100%', borderRadius: 20, paddingBottom: 0 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  editorHeading: { flex: 1, gap: 3 },
  editorHint: { color: DetailColors.textSecondary, fontSize: 13, lineHeight: 18 },
  editFormScroll: { flex: 1, minHeight: 0 },
  editFormContent: { paddingTop: 2, paddingBottom: 18, gap: 12 },
  fieldGroup: { gap: 5 },
  fieldLabel: { color: DetailColors.textPrimary, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  requiredMark: { color: DetailColors.accent },
  input: { width: '100%', minHeight: 44, color: DetailColors.textPrimary, backgroundColor: 'transparent', borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: DetailColors.border, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 10, fontSize: 15 },
  bodyTextArea: { height: 180, minHeight: 180, textAlignVertical: 'top', overflow: 'scroll' },
  listTextArea: { minHeight: 72, textAlignVertical: 'top', overflow: 'hidden' },
  visibilityRow: { flexDirection: 'row', alignItems: 'center', gap: 24, minHeight: 44 },
  visibilityOption: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8 },
  visibilityText: { color: DetailColors.textSecondary, fontSize: 14, fontWeight: '500' },
  visibilitySelected: { color: DetailColors.accent },
  editFooter: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10, paddingBottom: 18 },
  saveEditButton: { flex: 1 },
  cancelEditButton: { minHeight: 48, minWidth: 76, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  cancelEditButtonText: { color: DetailColors.textSecondary, fontSize: 14, fontWeight: '500' },
});
