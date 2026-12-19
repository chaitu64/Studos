import React, { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { Colors, Typography } from '@/constants/theme';
import type { StudentIdea } from '@/services/ideasService';
import type { StudentService } from '@/services/homeDiscoveryData';
import type { StudentHelpRequest, StudentProblem } from '@/services/studentCommunityService';
import type { CommunityPost, CommunityPostComment } from '@/types/index';
import { CommunityPollCard } from '@/features/home/components/CommunityPollCard';
import { formatInstitutionName } from '@/utils/institutionDisplay';
import { subscribeSavedContentChanges } from '@/services/shared/events/savedContentEvents';
import { useV2Interactions } from '@/hooks/v2/useV2Interactions';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { appAlert } from '@/utils/appAlert';

export type HomeFeedEntry =
  | { kind: 'idea'; id: string; createdAt: string; data: StudentIdea }
  | { kind: 'problem'; id: string; createdAt: string; data: StudentProblem }
  | { kind: 'help'; id: string; createdAt: string; data: StudentHelpRequest }
  | { kind: 'post'; id: string; createdAt: string; data: CommunityPost }
  | { kind: 'service'; id: string; createdAt: string; data: StudentService };

type Props = {
  entry: HomeFeedEntry;
  presentation?: 'feed' | 'detail';
  busyAction?: string | null;
  onOpen: () => void;
  onCardPress?: () => void;
  onAuthor: () => void;
  onSpark?: () => void;
  onSaveIdea?: () => void;
  onLike?: () => void;
  onSavePost?: () => void;
  onDeletePost?: () => void;
  canDeletePost?: boolean;
  onAddComment?: (entry: HomeFeedEntry, text: string) => Promise<CommunityPostComment | null>;
  onShare?: () => void;
  onCollaborate?: () => void;
  onVoteProblem?: () => void;
  onDiscussProblem?: () => void;
  onSaveProblem?: () => void;
  onSuggestProblem?: () => void;
  onSaveHelp?: () => void;
  onOfferHelp?: () => void;
  onSaveService?: () => void;
  onContactService?: () => void;
  onServiceDetails?: () => void;
  onManageService?: () => void;
  isServiceOwner?: boolean;
};

function relativeTime(value: string) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return 'now';
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)}m`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)}h`;
  const days = Math.floor(elapsed / 86_400_000);
  return days < 7 ? `${days}d` : new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const HomeFeedItem = React.memo(function HomeFeedItem({ entry, presentation = 'feed', busyAction, onOpen, onCardPress, onAuthor, onSpark, onSaveIdea, onLike, onSavePost, onDeletePost, canDeletePost, onAddComment, onShare, onCollaborate, onVoteProblem, onDiscussProblem, onSaveProblem, onSuggestProblem, onSaveHelp, onOfferHelp, onSaveService, onContactService, onServiceDetails, onManageService, isServiceOwner }: Props) {
  const { width, height } = useWindowDimensions();
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);
  const [measuredDescription, setMeasuredDescription] = useState<{ text: string; lineCount: number } | null>(null);
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [postMenuMode, setPostMenuMode] = useState<'options' | 'delete' | 'save-unavailable' | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggered = useRef(false);
  const idea = entry.kind === 'idea' ? entry.data : null;
  const post = entry.kind === 'post' ? entry.data : null;
  const v2Record = Boolean(post?.metadata?.v2Preview === true || idea?.source === 'v2');
  const interactions = useV2Interactions({ source: v2Record ? 'v2' : 'legacy', id: entry.id });
  const seedInteractions = interactions.seed;
  const v2ControlsEnabled = v2Record && isV2Enabled('V2_INTERACTIONS');
  useEffect(() => {
    if (v2Record) seedInteractions({ reaction: Boolean(post?.isLiked || idea?.isSparkedByViewer), reactionCount: post?.likesCount ?? idea?.sparkCount ?? null, commentCount: post?.commentsCount ?? null, bookmarked: Boolean(post?.isSaved || idea?.isSavedByViewer) });
  }, [v2Record, seedInteractions, post?.isLiked, post?.likesCount, post?.commentsCount, post?.isSaved, idea?.isSparkedByViewer, idea?.sparkCount, idea?.isSavedByViewer]);
  const toggleV2Reaction = async () => {
    try { await interactions.setReaction(!interactions.reaction); }
    catch (cause) { appAlert('Interaction unavailable', cause instanceof Error ? cause.message : 'Please try again later.'); }
  };
  const toggleV2Bookmark = async () => {
    try { await interactions.setBookmarked(!interactions.bookmarked); }
    catch (cause) { appAlert('Bookmark unavailable', cause instanceof Error ? cause.message : 'Please try again later.'); }
  };
  useEffect(() => () => { if (tapTimer.current) clearTimeout(tapTimer.current); }, []);
  useEffect(() => subscribeSavedContentChanges((change) => {
    if (change.id === entry.id && ((entry.kind === 'idea' && change.kind === 'idea') || (entry.kind === 'post' && change.kind === 'post') || (entry.kind === 'service' && change.kind === 'service') || (entry.kind === 'problem' && change.kind === 'problem') || (entry.kind === 'help' && change.kind === 'help'))) setSavedOverride(change.saved);
  }), [entry.id, entry.kind]);
  const service = entry.kind === 'service' ? entry.data : null;
  const communityRecord = entry.kind === 'problem' || entry.kind === 'help' ? entry.data : null;
  const author = idea ? { name: idea.author?.name || 'STUDOS member', avatar: idea.author?.avatarUrl || '', college: formatInstitutionName(idea.author?.college), branch: idea.author?.branch || '' }
    : post ? { name: post.author?.name || 'STUDOS member', avatar: post.author?.avatar || '', college: formatInstitutionName(post.author?.college), branch: post.author?.role || '' }
      : service ? { name: service.provider?.name || 'STUDOS member', avatar: service.provider?.avatar || '', college: formatInstitutionName(service.provider?.college), branch: service.provider?.branch || service.provider?.degree || '' }
      : communityRecord?.author ? { name: communityRecord.author.name || 'STUDOS member', avatar: communityRecord.author.avatar || '', college: communityRecord.author.college || '', branch: communityRecord.author.branch || '' } : null;
  if (!author) return null;

  const isDetail = presentation === 'detail';
  const rawTitle = idea ? idea.title : post ? post.title : communityRecord ? communityRecord.title : service ? service.title : '';
  const rawDescription = idea ? idea.description : post ? post.content : communityRecord ? communityRecord.description : service ? service.description : '';
  const normalizedTitle = rawTitle.trim().replace(/\s+/g, ' ');
  const normalizedDescription = rawDescription.trim().replace(/\s+/g, ' ');
  const descriptionDuplicatesTitle = Boolean(normalizedDescription && normalizedTitle
    && normalizedDescription.toLocaleLowerCase() === normalizedTitle.toLocaleLowerCase());
  const title = isDetail ? rawTitle : normalizedTitle;
  const description = descriptionDuplicatesTitle ? '' : isDetail ? rawDescription.trim() : normalizedDescription;
  const longText = !isDetail && measuredDescription?.text === description && measuredDescription.lineCount > 3;
  const mediaWidth = Math.max(1, Math.min(width - 40, 788));
  const images = post?.images?.length ? post.images : idea?.images || [];
  const rawTags = idea?.tags || post?.tags || service?.skills || (entry.kind === 'problem' ? entry.data.tags : entry.kind === 'help' ? entry.data.skillsNeeded : []) || [];
  const tagKeys = new Set<string>();
  const tags = rawTags.filter((tag) => { const key = tag.trim().replace(/^#/, '').toLocaleLowerCase(); if (!key || tagKeys.has(key)) return false; tagKeys.add(key); return true; });
  const isPrivate = idea?.visibility === 'private' || post?.visibility === 'private' || service?.visibility === 'private' || communityRecord?.visibility === 'private';
  const shareAction = onShare && !isPrivate
    ? <Action label="Share" icon="share-social-outline" showLabel onPress={onShare}/>
    : null;
  const isSaved = v2Record ? interactions.bookmarked : savedOverride ?? (idea ? idea.isSavedByViewer : post ? Boolean(post.isSaved) : service ? Boolean(service.isSavedByViewer) : entry.kind === 'problem' ? Boolean(entry.data.engagement?.isSaved) : entry.kind === 'help' ? Boolean(entry.data.isSavedByViewer) : false);
  const reactionSelected = v2Record ? interactions.reaction : Boolean(post?.isLiked);
  const likeCount = v2Record ? interactions.reactionCount ?? post?.likesCount : post?.likesCount;
  const likeValue = likeCount === 1 ? undefined : likeCount;
  const v2Spark = v2Record && (post?.type === 'idea' || Boolean(idea));
  const v2Upvote = v2Record && post?.type === 'question';
  const v2ReactionLabel = v2Spark ? 'Spark' : v2Upvote ? 'Upvote' : 'Like';
  const likeIcon: React.ComponentProps<typeof Ionicons>['name'] = reactionSelected || likeCount === 1 ? 'heart' : 'heart-outline';
  const v2ReactionIcon = v2Spark ? (reactionSelected ? 'flash' : 'flash-outline') : v2Upvote ? (reactionSelected ? 'arrow-up-circle' : 'arrow-up-circle-outline') : likeIcon;
  const reactionValue = v2Spark || v2Upvote ? interactions.reactionCount : likeValue;
  const onToggleSave = v2Record
    ? v2ControlsEnabled ? () => { void toggleV2Bookmark(); } : undefined
    : entry.kind === 'post' ? post?.savesAvailable !== false ? onSavePost : undefined
      : entry.kind === 'idea' ? idea?.bookmarkAvailable ? onSaveIdea : undefined
        : entry.kind === 'problem' ? onSaveProblem
          : entry.kind === 'help' ? onSaveHelp
            : onSaveService;
  const saveFromMenu = () => {
    if (!onToggleSave) {
      setPostMenuMode('save-unavailable');
      return;
    }
    setPostMenuMode(null);
    onToggleSave();
  };

  const handleCardTap = () => {
    if (longPressTriggered.current) {
      longPressTriggered.current = false;
      return;
    }
    if (entry.kind !== 'post' || (!onLike && !v2ControlsEnabled)) {
      onCardPress?.();
      return;
    }
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
      if (v2ControlsEnabled) void toggleV2Reaction();
      else onLike?.();
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      onCardPress?.();
    }, 280);
  };

  const handleCardLongPress = () => {
    if (entry.kind !== 'post' || !onAddComment || commentOpen) return;
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
    }
    longPressTriggered.current = true;
    setCommentError('');
    setCommentOpen(true);
  };

  const submitComment = async () => {
    const body = commentText.trim();
    if (!body || !onAddComment || commentBusy) return;
    setCommentBusy(true);
    setCommentError('');
    try {
      const created = await onAddComment(entry, body);
      if (created) {
        setCommentText('');
        setCommentOpen(false);
      }
    } catch (cause) {
      setCommentError(cause instanceof Error ? cause.message : 'Comment could not be added. Try again.');
    } finally {
      setCommentBusy(false);
    }
  };
  const stop = (event: GestureResponderEvent) => event.stopPropagation();
  const cardContent = <>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={`View ${author.name}'s profile`} onPress={(event) => { stop(event); onAuthor(); }} style={styles.authorButton}>
        <Avatar uri={author.avatar} name={author.name} size={36}/>
        <View style={styles.authorCopy}>
          <Text style={styles.authorName} numberOfLines={1}>{author.name}</Text>
          <Text style={styles.authorMeta} numberOfLines={1}>{[author.college, author.branch, relativeTime(entry.createdAt)].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
      <View style={styles.labels}>
        {isPrivate ? <View accessibilityLabel="Private content" style={styles.privateBadge}><Ionicons name="lock-closed" size={10} color={Colors.textMuted}/><Text style={styles.privateText}>Private</Text></View> : null}
        <View style={styles.headerActions}>
          {post ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Post options" onPress={(event) => { stop(event); setPostMenuMode('options'); }} style={styles.headerActionButton}><Ionicons name="ellipsis-horizontal" size={20} color={Colors.textMuted}/></TouchableOpacity>
            : onToggleSave ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from saved posts' : 'Save post'} accessibilityState={{ selected: isSaved, disabled: busyAction === `save:${entry.id}` }} disabled={busyAction === `save:${entry.id}`} onPress={(event) => { stop(event); onToggleSave(); }} style={styles.headerActionButton}><Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={18} color={isSaved ? Colors.primary : Colors.textMuted}/></TouchableOpacity> : null}
          {!post && onShare && !isPrivate ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Share post" onPress={(event) => { stop(event); onShare(); }} style={styles.headerActionButton}><Ionicons name="share-social-outline" size={18} color={Colors.textMuted}/></TouchableOpacity> : null}
        </View>
      </View>
    </View>

    <View style={styles.content}>
      {title ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={(event) => { stop(event); handleCardTap(); }} style={styles.titlePressable}>
          <Text style={styles.title} numberOfLines={isDetail ? undefined : 1} ellipsizeMode="tail">{title}</Text>
        </Pressable>
      ) : null}
    </View>
    {description ? <>
      {!isDetail ? <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.descriptionMeasure}
      >
        <Text
          style={styles.description}
          numberOfLines={4}
          onTextLayout={(event) => {
            const lineCount = event.nativeEvent.lines.length;
            setMeasuredDescription((current) => current?.text === description && current.lineCount === lineCount
              ? current
              : { text: description, lineCount });
          }}
        >
          {description}
        </Text>
      </View> : null}
      <Text style={styles.description} numberOfLines={isDetail ? undefined : 3}>{description}</Text>
      {longText ? <Pressable
        accessibilityRole="button"
        accessibilityLabel="See more"
        accessibilityHint="Opens the full post"
        onPress={(event) => { stop(event); onOpen(); }}
        style={styles.seeMoreButton}
      >
        <Text style={styles.seeMore}>See more</Text>
      </Pressable> : null}
    </> : null}
    {service?.startingPrice != null ? <Text style={styles.attachmentMeta}>Starting at ₹{service.startingPrice.toLocaleString('en-IN')}</Text> : null}

    {post?.document ? <Pressable accessibilityRole="button" accessibilityLabel="Open attached study resource" onPress={(event) => { stop(event); onOpen(); }} style={styles.attachment}><Ionicons name="document-text-outline" size={18} color={Colors.textMuted}/><View style={styles.attachmentCopy}><Text numberOfLines={1} style={styles.attachmentTitle}>{post.document.fileName}</Text><Text numberOfLines={1} style={styles.attachmentMeta}>{post.document.subject}</Text></View><Ionicons name="chevron-forward" size={17} color={Colors.textMuted}/></Pressable> : null}
    {post?.attachments?.map((url, index) => <Pressable key={`${url}:${index}`} accessibilityRole="link" accessibilityLabel={`Open attachment ${index + 1}`} onPress={(event) => { stop(event); try { const parsed = new URL(url); if (['https:', 'http:'].includes(parsed.protocol)) void Linking.openURL(parsed.toString()); } catch { /* Ignore invalid stored URLs. */ } }} style={styles.attachment}><Ionicons name="document-attach-outline" size={18} color={Colors.textMuted}/><View style={styles.attachmentCopy}><Text numberOfLines={1} style={styles.attachmentTitle}>Attachment {index + 1}</Text><Text numberOfLines={1} style={styles.attachmentMeta}>{url.split('?')[0].split('/').pop()}</Text></View><Ionicons name="open-outline" size={17} color={Colors.textMuted}/></Pressable>)}
    {images.length ? <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.media} contentContainerStyle={styles.mediaContent}>
      {images.map((uri, index) => <Image key={`${entry.id}:image:${index}`} source={{ uri }} accessibilityLabel={`Post image ${index + 1}`} style={[styles.image, { width: mediaWidth }]} />)}
    </ScrollView> : null}
    {post?.type === 'poll' && (typeof post.metadata?.pollId === 'string' || post.metadata?.v2Preview === true) ? <CommunityPollCard pollId={typeof post.metadata?.pollId === 'string' ? post.metadata.pollId : post.id} duplicateDescription={post.content} onInteraction={stop} v2Options={post.metadata?.v2Preview === true && Array.isArray(post.metadata.v2PollOptions) ? post.metadata.v2PollOptions as { id: string; text: string; votes?: number }[] : undefined} v2ResultError={typeof post.metadata?.v2PollResultError === 'string' ? post.metadata.v2PollResultError : undefined} v2PollId={typeof post.metadata?.v2PollId === 'string' ? post.metadata.v2PollId : undefined} v2PollMode={typeof post.metadata?.v2PollMode === 'string' ? post.metadata.v2PollMode : undefined} v2PollClosesAt={typeof post.metadata?.v2PollClosesAt === 'string' ? post.metadata.v2PollClosesAt : null} v2PollExternalUrl={typeof post.metadata?.v2PollExternalUrl === 'string' ? post.metadata.v2PollExternalUrl : null}/> : null}
    {post ? [...new Set([...(post.links || []), post.githubUrl, post.demoUrl].filter((value): value is string => typeof value === 'string'))].slice(0, 4).map((url) => <Pressable key={url} accessibilityRole="link" accessibilityLabel={`Open link ${url}`} onPress={(event) => { stop(event); try { const parsed = new URL(url); if (['https:', 'http:'].includes(parsed.protocol)) void Linking.openURL(parsed.toString()); } catch { /* Ignore invalid stored URLs. */ } }} style={styles.resourceLink}><Ionicons name="link-outline" size={15} color={Colors.primary}/><Text numberOfLines={1} style={styles.resourceLinkText}>{url}</Text></Pressable>) : null}
    {tags?.length ? <View style={styles.tags}>{tags.slice(0, 3).map((tag, index) => <View key={`${entry.id}:tag:${index}`} style={styles.tag}><Text numberOfLines={1} style={styles.tagText}>#{tag.replace(/^#/, '')}</Text></View>)}</View> : null}

    {idea ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onSpark && idea.sparkCount != null) ? <Action label="Spark" icon={v2Record ? (reactionSelected ? 'flash' : 'flash-outline') : idea.isSparkedByViewer ? 'flash' : 'flash-outline'} value={v2Record ? interactions.reactionCount : idea.sparkCount} busy={interactions.pending || busyAction === 'spark'} selected={v2Record ? reactionSelected : idea.isSparkedByViewer} onPress={v2Record ? () => { void toggleV2Reaction(); } : onSpark}/> : null}
        <Action label="Discuss" icon="chatbubble-outline" onPress={onOpen}/>
      </>}
      right={idea.collaborationOpen ? <Action label="Collaborate" icon="people-outline" primary showLabel onPress={onOpen}/> : null}
    /> : post?.type === 'poll' ? <FeedActionRow layout="split" left={<>
      {onLike && post.likesAvailable !== false ? <Action label="Like" icon={likeIcon} value={likeValue} busy={busyAction === 'like'} selected={post.isLiked} onPress={onLike}/> : null}
      {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
    </>} right={shareAction}/> : post?.type === 'project' ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
        {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
      </>}
      right={<View style={styles.actionRightGroup}><Action label="View Project" icon="open-outline" primary showLabel onPress={onOpen}/>{shareAction}</View>}
    /> : post?.type === 'idea' ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
        {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
      </>}
      right={<View style={styles.actionRightGroup}>{onCollaborate ? <Action label="Collaborate" icon="people-outline" primary showLabel onPress={onCollaborate}/> : null}{shareAction}</View>}
    /> : post?.type === 'event_collab' ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
        {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
      </>}
      right={<View style={styles.actionRightGroup}>{onCollaborate ? <Action label="Offer Help" icon="hand-right-outline" primary showLabel onPress={onCollaborate}/> : null}{shareAction}</View>}
    /> : post ? <FeedActionRow layout="split" left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
      {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
    </>} right={shareAction}/> : service ? <FeedActionRow layout="split"
      left={<>
        <Action label="Details" icon="arrow-forward" showLabel onPress={onServiceDetails || onOpen}/>
      </>}
      right={onContactService && !isServiceOwner
        ? <Action label="Contact" icon="chatbubble-outline" primary showLabel busy={busyAction === `contact:${service.id}`} onPress={onContactService}/>
        : isServiceOwner && onManageService ? <Action label="Manage" icon="ellipsis-horizontal" primary showLabel onPress={onManageService}/> : null}
    /> : entry.kind === 'problem' ? <FeedActionRow layout="split"
      left={<>
        <Action label="Upvote" icon={entry.data.engagement?.hasUpvoted ? 'arrow-up-circle' : 'arrow-up-circle-outline'} value={entry.data.engagement?.voteCount} selected={entry.data.engagement?.hasUpvoted} busy={busyAction === `vote:${entry.id}`} onPress={onVoteProblem}/>
        <Action label="Discuss" icon="chatbubble-outline" value={entry.data.engagement?.suggestionCount} onPress={onDiscussProblem || onOpen}/>
      </>}
      right={onSuggestProblem ? <Action label="Suggest" icon="bulb-outline" primary showLabel onPress={onSuggestProblem}/> : null}
    /> : entry.kind === 'help' ? <FeedActionRow layout="split"
      left={<>
        <Action label="Discuss" icon="chatbubble-outline" onPress={onOpen}/>
      </>}
      right={onOfferHelp ? <Action label="Offer Help" icon="hand-right-outline" primary showLabel busy={busyAction === `offer:${entry.id}`} onPress={onOfferHelp}/> : null}
    /> : null}
    <Modal visible={postMenuMode !== null} transparent animationType="fade" onRequestClose={() => setPostMenuMode(null)}>
      <Pressable style={styles.postMenuBackdrop} onPress={() => setPostMenuMode(null)}>
        <Pressable style={styles.postMenuSheet} onPress={(event) => event.stopPropagation()}>
          {postMenuMode === 'options' ? <>
            <Text style={styles.postMenuTitle}>Post options</Text>
            <TouchableOpacity accessibilityRole="button" onPress={saveFromMenu} style={styles.postMenuOption}>
              <Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={19} color={Colors.textSecondary}/>
              <Text style={styles.postMenuOptionText}>{isSaved ? 'Remove saved post' : 'Save post'}</Text>
            </TouchableOpacity>
            {canDeletePost ? <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode('delete')} style={styles.postMenuOption}>
              <Ionicons name="trash-outline" size={19} color={Colors.error}/>
              <Text style={[styles.postMenuOptionText, styles.postMenuDeleteText]}>Delete post</Text>
            </TouchableOpacity> : null}
            <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode(null)} style={styles.postMenuCancel}><Text style={styles.postMenuCancelText}>Cancel</Text></TouchableOpacity>
          </> : postMenuMode === 'delete' ? <>
            <Text style={styles.postMenuTitle}>Delete post?</Text>
            <Text style={styles.postMenuMessage}>This removes your post and cannot be undone.</Text>
            <View style={styles.postMenuButtons}>
              <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode('options')} style={styles.postMenuSecondaryButton}><Text style={styles.postMenuCancelText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" disabled={busyAction === `delete:${entry.id}`} onPress={() => { setPostMenuMode(null); onDeletePost?.(); }} style={[styles.postMenuDeleteButton, busyAction === `delete:${entry.id}` && styles.postMenuDisabled]}>
                <Text style={styles.postMenuDeleteButtonText}>{busyAction === `delete:${entry.id}` ? 'Deleting…' : 'Delete post'}</Text>
              </TouchableOpacity>
            </View>
          </> : postMenuMode === 'save-unavailable' ? <>
            <Text style={styles.postMenuTitle}>Save unavailable</Text>
            <Text style={styles.postMenuMessage}>Saving is not available for this post right now.</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode('options')} style={styles.postMenuCancel}><Text style={styles.postMenuCancelText}>Back</Text></TouchableOpacity>
          </> : null}
        </Pressable>
      </Pressable>
    </Modal>
    {commentOpen ? <Modal visible transparent animationType="slide" onRequestClose={() => setCommentOpen(false)}>
      <KeyboardAvoidingView style={styles.commentAvoiding} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.commentScrim} onPress={() => setCommentOpen(false)}>
          <ScrollView
            style={styles.commentPostPreviewScroll}
            contentContainerStyle={styles.commentPostPreviewContent}
            showsVerticalScrollIndicator
          >
            <Pressable style={styles.commentPostPreviewCard} onPress={(event) => event.stopPropagation()}>
              <View style={styles.commentPostAuthor}>
                <Avatar uri={author.avatar} name={author.name} size={34}/>
                <View style={styles.commentPostAuthorCopy}>
                  <Text numberOfLines={1} style={styles.commentPostAuthorName}>{author.name}</Text>
                  <Text style={styles.commentPostAuthorLabel}>Post you’re commenting on</Text>
                </View>
              </View>
              {title ? <Text style={styles.commentPostTitle}>{title}</Text> : null}
              {description ? <Text style={styles.commentPostDescription} numberOfLines={5}>{description}</Text> : null}
              {post?.images?.[0] ? <Image source={{ uri: post.images[0] }} accessibilityLabel="Image from the post" style={styles.commentPostImage} resizeMode="cover"/> : null}
            </Pressable>
          </ScrollView>
          <Pressable
            style={[styles.commentComposer, { maxHeight: Math.min(height * 0.48, 400) }]}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.commentHeading} numberOfLines={1}>Comment on {title || 'this post'}</Text>
            <TextInput
              accessibilityLabel="Write a comment"
              autoFocus
              value={commentText}
              onChangeText={setCommentText}
              placeholder="Write a comment…"
              placeholderTextColor={Colors.textMuted}
              maxLength={2000}
              multiline
              scrollEnabled
              style={[styles.commentInput, { maxHeight: Math.min(height * 0.24, 180) }]}
            />
            {commentError ? <Text accessibilityRole="alert" style={styles.commentError}>{commentError}</Text> : null}
            <View style={styles.commentActions}>
              <TouchableOpacity accessibilityRole="button" onPress={(event) => { stop(event); setCommentOpen(false); setCommentText(''); setCommentError(''); }} style={styles.commentCancel}><Text style={styles.commentCancelText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: commentBusy || !commentText.trim() }} disabled={commentBusy || !commentText.trim()} onPress={(event) => { stop(event); void submitComment(); }} style={[styles.commentSend, (!commentText.trim() || commentBusy) && styles.commentSendDisabled]}><Ionicons name="send" size={14} color={Colors.textOnPrimary}/><Text style={styles.commentSendText}>{commentBusy ? 'Sending' : 'Comment'}</Text></TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal> : null}
  </>;
  const cardModals = <>
    <Modal visible={postMenuMode !== null} transparent animationType="fade" onRequestClose={() => setPostMenuMode(null)}>
      <View style={styles.postMenuBackdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss post options" style={StyleSheet.absoluteFill} onPress={() => setPostMenuMode(null)} />
        <View style={styles.postMenuSheet}>
          {postMenuMode === 'options' ? <>
            <Text style={styles.postMenuTitle}>Post options</Text>
            <TouchableOpacity accessibilityRole="button" onPress={saveFromMenu} style={styles.postMenuOption}>
              <Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={19} color={Colors.textSecondary}/>
              <Text style={styles.postMenuOptionText}>{isSaved ? 'Remove saved post' : 'Save post'}</Text>
            </TouchableOpacity>
            {canDeletePost ? <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode('delete')} style={styles.postMenuOption}>
              <Ionicons name="trash-outline" size={19} color={Colors.error}/>
              <Text style={[styles.postMenuOptionText, styles.postMenuDeleteText]}>Delete post</Text>
            </TouchableOpacity> : null}
            <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode(null)} style={styles.postMenuCancel}><Text style={styles.postMenuCancelText}>Cancel</Text></TouchableOpacity>
          </> : postMenuMode === 'delete' ? <>
            <Text style={styles.postMenuTitle}>Delete post?</Text>
            <Text style={styles.postMenuMessage}>This removes your post and cannot be undone.</Text>
            <View style={styles.postMenuButtons}>
              <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode('options')} style={styles.postMenuSecondaryButton}><Text style={styles.postMenuCancelText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" disabled={busyAction === `delete:${entry.id}`} onPress={() => { setPostMenuMode(null); onDeletePost?.(); }} style={[styles.postMenuDeleteButton, busyAction === `delete:${entry.id}` && styles.postMenuDisabled]}>
                <Text style={styles.postMenuDeleteButtonText}>{busyAction === `delete:${entry.id}` ? 'Deleting…' : 'Delete post'}</Text>
              </TouchableOpacity>
            </View>
          </> : postMenuMode === 'save-unavailable' ? <>
            <Text style={styles.postMenuTitle}>Save unavailable</Text>
            <Text style={styles.postMenuMessage}>Saving is not available for this post right now.</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => setPostMenuMode('options')} style={styles.postMenuCancel}><Text style={styles.postMenuCancelText}>Back</Text></TouchableOpacity>
          </> : null}
        </View>
      </View>
    </Modal>
    {commentOpen ? <Modal visible transparent animationType="slide" onRequestClose={() => setCommentOpen(false)}>
      <KeyboardAvoidingView style={styles.commentAvoiding} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.commentScrim}>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss comments" style={StyleSheet.absoluteFill} onPress={() => setCommentOpen(false)} />
          <ScrollView
            style={styles.commentPostPreviewScroll}
            contentContainerStyle={styles.commentPostPreviewContent}
            showsVerticalScrollIndicator
          >
            <View style={styles.commentPostPreviewCard}>
              <View style={styles.commentPostAuthor}>
                <Avatar uri={author.avatar} name={author.name} size={34}/>
                <View style={styles.commentPostAuthorCopy}>
                  <Text numberOfLines={1} style={styles.commentPostAuthorName}>{author.name}</Text>
                  <Text style={styles.commentPostAuthorLabel}>Post you’re commenting on</Text>
                </View>
              </View>
              {title ? <Text style={styles.commentPostTitle}>{title}</Text> : null}
              {description ? <Text style={styles.commentPostDescription} numberOfLines={5}>{description}</Text> : null}
              {post?.images?.[0] ? <Image source={{ uri: post.images[0] }} accessibilityLabel="Image from the post" style={styles.commentPostImage} resizeMode="cover"/> : null}
            </View>
          </ScrollView>
          <View style={[styles.commentComposer, { maxHeight: Math.min(height * 0.48, 400) }]}>
            <Text style={styles.commentHeading} numberOfLines={1}>Comment on {title || 'this post'}</Text>
            <TextInput
              accessibilityLabel="Write a comment"
              autoFocus
              value={commentText}
              onChangeText={setCommentText}
              placeholder="Write a comment…"
              placeholderTextColor={Colors.textMuted}
              maxLength={2000}
              multiline
              scrollEnabled
              style={[styles.commentInput, { maxHeight: Math.min(height * 0.24, 180) }]}
            />
            {commentError ? <Text accessibilityRole="alert" style={styles.commentError}>{commentError}</Text> : null}
            <View style={styles.commentActions}>
              <TouchableOpacity accessibilityRole="button" onPress={(event) => { stop(event); setCommentOpen(false); setCommentText(''); setCommentError(''); }} style={styles.commentCancel}><Text style={styles.commentCancelText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: commentBusy || !commentText.trim() }} disabled={commentBusy || !commentText.trim()} onPress={(event) => { stop(event); void submitComment(); }} style={[styles.commentSend, (!commentText.trim() || commentBusy) && styles.commentSendDisabled]}><Ionicons name="send" size={14} color={Colors.textOnPrimary}/><Text style={styles.commentSendText}>{commentBusy ? 'Sending' : 'Comment'}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal> : null}
  </>;
  if (onCardPress) return <><Pressable accessible={false} tabIndex={-1} onPress={handleCardTap} onLongPress={handleCardLongPress} delayLongPress={450} style={styles.row}>{cardContent}</Pressable>{cardModals}</>;
  return <><View style={styles.row}>{cardContent}</View>{cardModals}</>;
});

function FeedActionRow({ children, layout = 'distributed', left, right }: { children?: React.ReactNode; layout?: 'distributed' | 'split'; left?: React.ReactNode; right?: React.ReactNode }) {
  if (layout === 'split') return <View style={[styles.actions, styles.splitActions]}><View style={styles.compactActions}>{left}</View>{right}</View>;
  return <View style={[styles.actions, styles.distributedActions]}>{children}</View>;
}

function Action({ label, icon, value, busy, selected, primary, showLabel = false, onPress }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; value?: number | null; busy?: boolean; selected?: boolean; primary?: boolean; showLabel?: boolean; onPress?: () => void }) {
  if (!onPress) return null;
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${label}${typeof value === 'number' && value > 0 ? `, ${value}` : ''}`} accessibilityState={{ selected, disabled: busy }} disabled={busy} onPress={(event) => { event.stopPropagation(); onPress(); }} style={[styles.action, !showLabel && styles.iconOnlyAction, !showLabel && typeof value === 'number' && value > 0 && styles.iconOnlyActionWithCount, primary && styles.primaryAction]}>
    <View style={styles.actionIconSlot}><Ionicons name={icon} size={19} color={selected || primary ? Colors.primary : Colors.textMuted}/></View>
    {showLabel ? <Text style={[styles.actionLabel, (selected || primary) && styles.actionSelected]}>{label}</Text> : null}
    {typeof value === 'number' && value > 0 ? <Text numberOfLines={1} style={[styles.actionCount, (selected || primary) && styles.actionSelected]}>{value}</Text> : null}
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  row: { width: '100%', maxWidth: 840, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.divider, backgroundColor: Colors.background },
  rowPressed: { backgroundColor: Colors.surfaceHighlight },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  authorButton: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 40 },
  authorCopy: { flex: 1, minWidth: 0 },
  authorName: { color: Colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold },
  authorMeta: { color: Colors.textMuted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  timestamp: { color: Colors.textSubtle, fontSize: 11, lineHeight: 15, marginTop: 1 },
  labels: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerActions: { alignItems: 'center', gap: 3 },
  headerActionButton: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  privateBadge: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, borderRadius: 8, backgroundColor: Colors.surfaceElevated },
  privateText: { color: Colors.textMuted, fontSize: 9, fontWeight: Typography.semiBold },
  content: { width: '100%', minWidth: 0, marginTop: 3 },
  titlePressable: { width: '100%', minWidth: 0, flexShrink: 1 },
  title: { minWidth: 0, flexShrink: 1, color: Colors.textPrimary, fontSize: 16, lineHeight: 23, fontWeight: Typography.semiBold },
  description: { width: '100%', minWidth: 0, flexShrink: 1, color: Colors.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 6 },
  descriptionMeasure: { position: 'absolute', top: 0, left: 16, right: 16, opacity: 0 },
  seeMoreButton: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingRight: 12 },
  seeMore: { color: Colors.primary, fontSize: 13, lineHeight: 18, fontWeight: Typography.medium },
  attachment: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, marginTop: 12, paddingHorizontal: 12, borderRadius: 8, backgroundColor: Colors.surfaceElevated },
  attachmentCopy: { flex: 1, minWidth: 0 }, attachmentTitle: { color: Colors.textPrimary, fontSize: 13, lineHeight: 18, fontWeight: Typography.medium }, attachmentMeta: { color: Colors.textMuted, fontSize: 12, lineHeight: 16 },
  resourceLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 2 }, resourceLinkText: { flex: 1, color: Colors.primary, fontSize: 12, lineHeight: 17 },
  media: { marginTop: 12, marginHorizontal: -16 }, mediaContent: { gap: 8, paddingHorizontal: 16 }, image: { aspectRatio: 1.45, maxHeight: 440, borderRadius: 8, backgroundColor: Colors.surfaceElevated },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  tag: { maxWidth: '48%', backgroundColor: Colors.surfaceHighlight, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  tagText: { color: Colors.textMuted, fontSize: 10, lineHeight: 14 },
  actions: { width: '100%', flexDirection: 'row', alignItems: 'center', marginTop: 0 },
  distributedActions: { justifyContent: 'space-between' },
  splitActions: { justifyContent: 'space-between' },
  compactActions: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  actionRightGroup: { flexDirection: 'row', alignItems: 'center' },
  action: { minWidth: 44, minHeight: 44, paddingHorizontal: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: 'transparent', borderWidth: 0 },
  iconOnlyAction: { width: 30, minWidth: 30, maxWidth: 30, minHeight: 44, flexShrink: 0, justifyContent: 'flex-start' },
  iconOnlyActionWithCount: { width: 44, minWidth: 44, maxWidth: 44 },
  actionIconSlot: { width: 22, height: 24, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  primaryAction: {},
  actionLabel: { color: Colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: Typography.medium },
  actionCount: { minWidth: 18, maxWidth: 22, flexShrink: 1, color: Colors.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'left' }, actionSelected: { color: Colors.primary },
  postMenuBackdrop: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12, paddingBottom: 16, backgroundColor: 'rgba(0,0,0,0.55)' },
  postMenuSheet: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, backgroundColor: Colors.surface },
  postMenuTitle: { color: Colors.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: Typography.semiBold, marginBottom: 8 },
  postMenuOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  postMenuOptionText: { color: Colors.textPrimary, fontSize: 14, lineHeight: 20, fontWeight: Typography.medium },
  postMenuDeleteText: { color: Colors.error },
  postMenuCancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  postMenuCancelText: { color: Colors.textSecondary, fontSize: 14, fontWeight: Typography.medium },
  postMenuMessage: { color: Colors.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  postMenuButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  postMenuSecondaryButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14 },
  postMenuDeleteButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 10, backgroundColor: Colors.error },
  postMenuDeleteButtonText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  postMenuDisabled: { opacity: 0.55 },
  commentAvoiding: { flex: 1 },
  commentScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  commentPostPreviewScroll: { flex: 1 },
  commentPostPreviewContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'flex-start', paddingHorizontal: 16, paddingTop: 24, paddingBottom: 12 },
  commentPostPreviewCard: { width: '100%', maxWidth: 640, padding: 14, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, borderRadius: 16, backgroundColor: Colors.surface },
  commentPostAuthor: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  commentPostAuthorCopy: { flex: 1, minWidth: 0 },
  commentPostAuthorName: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  commentPostAuthorLabel: { color: Colors.textMuted, fontSize: 11, marginTop: 2 },
  commentPostTitle: { color: Colors.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: Typography.semiBold },
  commentPostDescription: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  commentPostImage: { width: '100%', height: 140, borderRadius: 10, backgroundColor: Colors.surfaceElevated },
  commentComposer: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: Colors.surface },
  commentHeading: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold, marginBottom: 10 },
  commentInput: { minHeight: 52, padding: 10, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated, color: Colors.textPrimary, fontSize: 14, lineHeight: 20, textAlignVertical: 'top' },
  commentError: { color: Colors.error, fontSize: 12, marginTop: 4 },
  commentActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 6 },
  commentCancel: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 8 },
  commentCancelText: { color: Colors.textMuted, fontSize: 13, fontWeight: Typography.medium },
  commentSend: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.primary },
  commentSendDisabled: { opacity: 0.55 },
  commentSendText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.semiBold },
});
