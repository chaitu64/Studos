import React, { useEffect, useState } from 'react';
import { Alert, GestureResponderEvent, Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { Colors, Typography } from '@/constants/theme';
import type { StudentIdea } from '@/services/ideasService';
import type { StudentService } from '@/services/homeDiscoveryData';
import type { StudentHelpRequest, StudentProblem } from '@/services/studentCommunityService';
import type { CommunityPost } from '@/types/index';
import { CommunityPollCard } from '@/features/home/components/CommunityPollCard';
import { formatInstitutionName } from '@/utils/institutionDisplay';
import { subscribeSavedContentChanges } from '@/services/shared/events/savedContentEvents';
import { useV2Interactions } from '@/hooks/v2/useV2Interactions';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';

export type HomeFeedEntry =
  | { kind: 'idea'; id: string; createdAt: string; data: StudentIdea }
  | { kind: 'problem'; id: string; createdAt: string; data: StudentProblem }
  | { kind: 'help'; id: string; createdAt: string; data: StudentHelpRequest }
  | { kind: 'post'; id: string; createdAt: string; data: CommunityPost }
  | { kind: 'service'; id: string; createdAt: string; data: StudentService };

type Props = {
  entry: HomeFeedEntry;
  busyAction?: string | null;
  onOpen: () => void;
  onCardPress?: () => void;
  onAuthor: () => void;
  onSpark?: () => void;
  onSaveIdea?: () => void;
  onLike?: () => void;
  onSavePost?: () => void;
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

function readableType(entry: HomeFeedEntry) {
  if (entry.kind === 'idea') return 'Idea';
  if (entry.kind === 'problem') return 'Problem';
  if (entry.kind === 'help') return 'Help Needed';
  if (entry.kind === 'service') return 'Service';
  const labels: Record<CommunityPost['type'], string> = { idea: 'Idea', service: 'Service', story: 'Post', event_collab: 'Help Needed', project: 'Build', question: 'Problem', study_material: 'Resource', poll: 'Poll', achievement: 'Post' };
  return labels[entry.data.type] || 'Post';
}

function categoryTone() {
  return { color: Colors.primary };
}

function categoryIcon(entry: HomeFeedEntry): React.ComponentProps<typeof Ionicons>['name'] {
  if (entry.kind === 'idea' || (entry.kind === 'post' && entry.data.type === 'idea')) return 'bulb-outline';
  if (entry.kind === 'problem' || (entry.kind === 'post' && entry.data.type === 'question')) return 'help-circle-outline';
  if (entry.kind === 'help' || (entry.kind === 'post' && entry.data.type === 'event_collab')) return 'hand-right-outline';
  if (entry.kind === 'service' || (entry.kind === 'post' && entry.data.type === 'service')) return 'briefcase-outline';
  if (entry.kind === 'post' && entry.data.type === 'project') return 'construct-outline';
  if (entry.kind === 'post' && entry.data.type === 'poll') return 'stats-chart-outline';
  return 'document-text-outline';
}

export const HomeFeedItem = React.memo(function HomeFeedItem({ entry, busyAction, onOpen, onCardPress, onAuthor, onSpark, onSaveIdea, onLike, onSavePost, onCollaborate, onVoteProblem, onDiscussProblem, onSaveProblem, onSuggestProblem, onSaveHelp, onOfferHelp, onSaveService, onContactService, onServiceDetails, onManageService, isServiceOwner }: Props) {
  const { width } = useWindowDimensions();
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);
  const [measuredDescription, setMeasuredDescription] = useState<{ text: string; lineCount: number } | null>(null);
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
    catch (cause) { Alert.alert('Interaction unavailable', cause instanceof Error ? cause.message : 'Please try again later.'); }
  };
  const toggleV2Bookmark = async () => {
    try { await interactions.setBookmarked(!interactions.bookmarked); }
    catch (cause) { Alert.alert('Bookmark unavailable', cause instanceof Error ? cause.message : 'Please try again later.'); }
  };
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

  const title = idea?.title || post?.title || communityRecord?.title || service?.title || '';
  const description = idea?.description || (post?.type === 'poll' && post.content.trim() === post.title.trim() ? '' : post?.content) || communityRecord?.description || service?.description || '';
  const longText = measuredDescription?.text === description && measuredDescription.lineCount > 4;
  const mediaWidth = Math.max(1, Math.min(width - 40, 788));
  const rawTags = idea?.tags || post?.tags || service?.skills || (entry.kind === 'problem' ? entry.data.tags : entry.kind === 'help' ? entry.data.skillsNeeded : []) || [];
  const tagKeys = new Set<string>();
  const tags = rawTags.filter((tag) => { const key = tag.trim().replace(/^#/, '').toLocaleLowerCase(); if (!key || tagKeys.has(key)) return false; tagKeys.add(key); return true; });
  const tone = categoryTone();
  const isPrivate = idea?.visibility === 'private' || post?.visibility === 'private' || service?.visibility === 'private' || communityRecord?.visibility === 'private';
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
      <View style={styles.labels}>{isPrivate ? <View accessibilityLabel="Private content" style={styles.privateBadge}><Ionicons name="lock-closed" size={10} color={Colors.textMuted}/><Text style={styles.privateText}>Private</Text></View> : null}<View accessible accessibilityRole="image" accessibilityLabel={readableType(entry)} style={styles.categoryBadge}><Ionicons name={categoryIcon(entry)} size={17} color={tone.color}/></View></View>
    </View>

    <View style={styles.content}>
      {title ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={(event) => { stop(event); onOpen(); }}>
          <Text style={styles.title}>{title}</Text>
        </Pressable>
      ) : null}
    </View>
    {description ? <>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.descriptionMeasure}
      >
        <Text
          style={styles.description}
          numberOfLines={5}
          onTextLayout={(event) => {
            const lineCount = event.nativeEvent.lines.length;
            setMeasuredDescription((current) => current?.text === description && current.lineCount === lineCount
              ? current
              : { text: description, lineCount });
          }}
        >
          {description}
        </Text>
      </View>
      <Text style={styles.description} numberOfLines={4}>{description}</Text>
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
    {post?.images?.length ? <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.media} contentContainerStyle={styles.mediaContent}>
      {post.images.map((uri, index) => <Image key={`${entry.id}:image:${index}`} source={{ uri }} accessibilityLabel={`Post image ${index + 1}`} style={[styles.image, { width: mediaWidth }]} />)}
    </ScrollView> : null}
    {post?.type === 'poll' && (typeof post.metadata?.pollId === 'string' || post.metadata?.v2Preview === true) ? <CommunityPollCard pollId={typeof post.metadata?.pollId === 'string' ? post.metadata.pollId : post.id} duplicateDescription={post.content} onInteraction={stop} v2Options={post.metadata?.v2Preview === true && Array.isArray(post.metadata.v2PollOptions) ? post.metadata.v2PollOptions as { id: string; text: string; votes?: number }[] : undefined} v2ResultError={typeof post.metadata?.v2PollResultError === 'string' ? post.metadata.v2PollResultError : undefined} v2PollId={typeof post.metadata?.v2PollId === 'string' ? post.metadata.v2PollId : undefined} v2PollMode={typeof post.metadata?.v2PollMode === 'string' ? post.metadata.v2PollMode : undefined} v2PollClosesAt={typeof post.metadata?.v2PollClosesAt === 'string' ? post.metadata.v2PollClosesAt : null} v2PollExternalUrl={typeof post.metadata?.v2PollExternalUrl === 'string' ? post.metadata.v2PollExternalUrl : null}/> : null}
    {post ? [...new Set([...(post.links || []), post.githubUrl, post.demoUrl].filter((value): value is string => typeof value === 'string'))].slice(0, 4).map((url) => <Pressable key={url} accessibilityRole="link" accessibilityLabel={`Open link ${url}`} onPress={(event) => { stop(event); try { const parsed = new URL(url); if (['https:', 'http:'].includes(parsed.protocol)) void Linking.openURL(parsed.toString()); } catch { /* Ignore invalid stored URLs. */ } }} style={styles.resourceLink}><Ionicons name="link-outline" size={15} color={Colors.primary}/><Text numberOfLines={1} style={styles.resourceLinkText}>{url}</Text></Pressable>) : null}
    {tags?.length ? <View style={styles.tags}>{tags.slice(0, 3).map((tag, index) => <View key={`${entry.id}:tag:${index}`} style={styles.tag}><Text numberOfLines={1} style={styles.tagText}>#{tag.replace(/^#/, '')}</Text></View>)}</View> : null}

    {idea ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onSpark && idea.sparkCount != null) ? <Action label="Spark" icon={v2Record ? (reactionSelected ? 'flash' : 'flash-outline') : idea.isSparkedByViewer ? 'flash' : 'flash-outline'} value={v2Record ? interactions.reactionCount : idea.sparkCount} busy={interactions.pending || busyAction === 'spark'} selected={v2Record ? reactionSelected : idea.isSparkedByViewer} onPress={v2Record ? () => { void toggleV2Reaction(); } : onSpark}/> : null}
        <Action label="Discuss" icon="chatbubble-outline" onPress={onOpen}/>
        {idea.bookmarkAvailable && (v2ControlsEnabled || onSaveIdea) ? <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} busy={interactions.pending || busyAction === 'save'} selected={isSaved} onPress={v2Record ? () => { void toggleV2Bookmark(); } : onSaveIdea}/> : null}
      </>}
      right={idea.collaborationOpen ? <Action label="Collaborate" icon="people-outline" primary showLabel onPress={onOpen}/> : null}
    /> : post?.type === 'poll' ? <FeedActionRow layout="split" left={<>
      {onLike && post.likesAvailable !== false ? <Action label="Like" icon={likeIcon} value={likeValue} busy={busyAction === 'like'} selected={post.isLiked} onPress={onLike}/> : null}
      {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
      {v2ControlsEnabled || (onSavePost && post.savesAvailable !== false) ? <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} busy={interactions.pending || busyAction === 'save'} selected={isSaved} onPress={v2Record ? () => { void toggleV2Bookmark(); } : onSavePost}/> : null}
    </>}/> : post?.type === 'project' ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
        {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
        {v2ControlsEnabled || (onSavePost && post.savesAvailable !== false) ? <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} busy={interactions.pending || busyAction === 'save'} selected={isSaved} onPress={v2Record ? () => { void toggleV2Bookmark(); } : onSavePost}/> : null}
      </>}
      right={<Action label="View Project" icon="open-outline" primary showLabel onPress={onOpen}/>}
    /> : post?.type === 'idea' ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
        {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
        {v2ControlsEnabled || (onSavePost && post.savesAvailable !== false) ? <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} busy={interactions.pending || busyAction === 'save'} selected={isSaved} onPress={v2Record ? () => { void toggleV2Bookmark(); } : onSavePost}/> : null}
        <Action label="Share" icon="share-social-outline" onPress={() => { void Share.share({ title: post.title, message: `${post.title}\n\n${post.content}\n\nShared via STUDOS` }).catch(() => undefined); }}/>
      </>}
      right={onCollaborate ? <Action label="Collaborate" icon="people-outline" primary showLabel onPress={onCollaborate}/> : null}
    /> : post?.type === 'event_collab' ? <FeedActionRow layout="split"
      left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
        {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
        {v2ControlsEnabled || (onSavePost && post.savesAvailable !== false) ? <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} busy={interactions.pending || busyAction === 'save'} selected={isSaved} onPress={v2Record ? () => { void toggleV2Bookmark(); } : onSavePost}/> : null}
        <Action label="Share" icon="share-social-outline" onPress={() => { void Share.share({ title: post.title, message: `${post.title}\n\n${post.content}\n\nShared via STUDOS` }).catch(() => undefined); }}/>
      </>}
      right={onCollaborate ? <Action label="Offer Help" icon="hand-right-outline" primary showLabel onPress={onCollaborate}/> : null}
    /> : post ? <FeedActionRow layout="split" left={<>
        {v2ControlsEnabled || (onLike && post.likesAvailable !== false) ? <Action label={v2Record ? v2ReactionLabel : 'Like'} icon={v2ReactionIcon} value={reactionValue} busy={interactions.pending || busyAction === 'like'} selected={reactionSelected} onPress={v2Record ? () => { void toggleV2Reaction(); } : onLike}/> : null}
      {v2Record || post.commentsAvailable !== false ? <Action label="Comment" icon="chatbubble-outline" value={v2Record ? interactions.commentCount : post.commentsCount} onPress={onOpen}/> : null}
      {v2ControlsEnabled || (onSavePost && post.savesAvailable !== false) ? <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} busy={interactions.pending || busyAction === 'save'} selected={isSaved} onPress={v2Record ? () => { void toggleV2Bookmark(); } : onSavePost}/> : null}
      <Action label="Share" icon="share-social-outline" onPress={() => { void Share.share({ title: post.title, message: `${post.title}\n\n${post.content}\n\nShared via STUDOS` }).catch(() => undefined); }}/>
    </>}/> : service ? <FeedActionRow layout="split"
      left={<>
        {onSaveService ? <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} busy={busyAction === `save:${service.id}`} selected={isSaved} onPress={onSaveService}/> : null}
        <Action label="Details" icon="arrow-forward" showLabel onPress={onServiceDetails || onOpen}/>
      </>}
      right={onContactService && !isServiceOwner
        ? <Action label="Contact" icon="chatbubble-outline" primary showLabel busy={busyAction === `contact:${service.id}`} onPress={onContactService}/>
        : isServiceOwner && onManageService ? <Action label="Manage" icon="ellipsis-horizontal" primary showLabel onPress={onManageService}/> : null}
    /> : entry.kind === 'problem' ? <FeedActionRow layout="split"
      left={<>
        <Action label="Upvote" icon={entry.data.engagement?.hasUpvoted ? 'arrow-up-circle' : 'arrow-up-circle-outline'} value={entry.data.engagement?.voteCount} selected={entry.data.engagement?.hasUpvoted} busy={busyAction === `vote:${entry.id}`} onPress={onVoteProblem}/>
        <Action label="Discuss" icon="chatbubble-outline" value={entry.data.engagement?.suggestionCount} onPress={onDiscussProblem || onOpen}/>
        <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} selected={isSaved} busy={busyAction === `save:${entry.id}`} onPress={onSaveProblem}/>
      </>}
      right={onSuggestProblem ? <Action label="Suggest" icon="bulb-outline" primary showLabel onPress={onSuggestProblem}/> : null}
    /> : entry.kind === 'help' ? <FeedActionRow layout="split"
      left={<>
        <Action label="Discuss" icon="chatbubble-outline" onPress={onOpen}/>
        <Action label={isSaved ? 'Saved' : 'Save'} icon={isSaved ? 'bookmark' : 'bookmark-outline'} selected={isSaved} busy={busyAction === `save:${entry.id}`} onPress={onSaveHelp}/>
      </>}
      right={onOfferHelp ? <Action label="Offer Help" icon="hand-right-outline" primary showLabel busy={busyAction === `offer:${entry.id}`} onPress={onOfferHelp}/> : null}
    /> : null}
  </>;
  if (onCardPress) return <Pressable accessible={false} tabIndex={-1} onPress={onCardPress} style={styles.row}>{cardContent}</Pressable>;
  return <View style={styles.row}>{cardContent}</View>;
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
  categoryBadge: { width: 28, height: 28, borderRadius: 8, backgroundColor: Colors.surfaceHighlight, alignItems: 'center', justifyContent: 'center' },
  privateBadge: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, borderRadius: 8, backgroundColor: Colors.surfaceElevated },
  privateText: { color: Colors.textMuted, fontSize: 9, fontWeight: Typography.semiBold },
  content: { alignSelf: 'flex-start', maxWidth: '100%', marginTop: 3 },
  title: { color: Colors.textPrimary, fontSize: 16, lineHeight: 23, fontWeight: Typography.semiBold },
  description: { color: Colors.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 6 },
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
  actions: { width: '100%', flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  distributedActions: { justifyContent: 'space-between' },
  splitActions: { justifyContent: 'space-between' },
  compactActions: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  action: { minWidth: 44, minHeight: 44, paddingHorizontal: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: 'transparent', borderWidth: 0 },
  iconOnlyAction: { width: 30, minWidth: 30, maxWidth: 30, minHeight: 44, flexShrink: 0, justifyContent: 'flex-start' },
  iconOnlyActionWithCount: { width: 44, minWidth: 44, maxWidth: 44 },
  actionIconSlot: { width: 22, height: 24, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  primaryAction: {},
  actionLabel: { color: Colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: Typography.medium },
  actionCount: { minWidth: 18, maxWidth: 22, flexShrink: 1, color: Colors.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'left' }, actionSelected: { color: Colors.primary },
});
