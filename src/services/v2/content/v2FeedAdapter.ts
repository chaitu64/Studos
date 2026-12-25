import type { CommunityPost } from '../../../types/index';
import type { HomeFeedEntry } from '../../../features/home/components/HomeFeedItem';
import type { V2FeedItem } from './v2FeedRepository';

const postType = {
  story: 'story', achievement: 'achievement', project: 'project', poll: 'poll',
  idea: 'idea', help_request: 'event_collab', problem: 'question',
  service: 'service', team_opening: 'event_collab',
} as const;

const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif|avif)(?:[?#]|$)/i;

function isImageAttachment(row: V2FeedItem['attachments'][number]) {
  if (row.mime_type?.toLowerCase().startsWith('image/')) return true;
  if (row.file_name && IMAGE_EXT_RE.test(row.file_name)) return true;
  if (row.external_url && IMAGE_EXT_RE.test(row.external_url)) return true;
  return false;
}

function formatV2ServicePricing(service?: V2FeedItem['service']) {
  if (!service) return undefined;
  if (service.pricing_type === 'free' || service.price_amount === 0) return 'Free';
  if (service.pricing_type === 'negotiable' || service.price_amount == null) return 'Negotiable';
  const amount = service.currency === 'INR'
    ? `₹${service.price_amount.toLocaleString('en-IN')}`
    : service.currency ? `${service.currency} ${service.price_amount.toLocaleString()}` : service.price_amount.toLocaleString();
  return `${amount}${service.pricing_type === 'hourly' ? ' / hr' : ''}`;
}

function formatV2ServiceAvailability(service?: V2FeedItem['service']) {
  if (!service) return undefined;
  const min = service.delivery_days_min;
  const max = service.delivery_days_max;
  const days = min == null && max == null
    ? null
    : min != null && max != null && min !== max
      ? `${min}–${max} days`
      : `${min ?? max} day${(min ?? max) === 1 ? '' : 's'}`;
  const mode = service.delivery_mode ? service.delivery_mode.replace(/_/g, ' ') : null;
  const availability = service.is_available === false ? 'Currently paused' : null;
  return [mode, days, availability].filter(Boolean).join(' · ') || undefined;
}

/** Read-only preview adapter. Source IDs stay V2 content IDs. */
export function toV2HomeEntry(item: V2FeedItem): HomeFeedEntry {
  const { content, author } = item;
  if (content.content_type === 'resource') throw new Error('Academic resources are shown in Study Hub, not Home.');
  const images: string[] = [];
  const externalAttachments: string[] = [];
  for (const row of item.attachments) {
    const url = row.external_url;
    if (!url) continue;
    if (isImageAttachment(row)) images.push(url);
    else externalAttachments.push(url);
  }
  const links = [...item.links];
  const post: CommunityPost = {
    id: content.id,
    type: postType[content.content_type],
    title: content.title,
    content: content.description,
    visibility: content.visibility === 'private' ? 'private' : 'public',
    author: { id: author.id, identity: { type: 'real', id: author.id }, name: author.name, username: author.username, avatar: author.avatar, college: author.college, role: author.branch },
    createdAt: content.published_at || content.created_at,
    createdAtTimestamp: Date.parse(content.published_at || content.created_at),
    tags: item.tags, skills: item.skills, links,
    images: images.length ? images : undefined,
    attachments: externalAttachments,
    servicePricing: content.content_type === 'service' ? formatV2ServicePricing(item.service) : undefined,
    serviceAvailability: content.content_type === 'service' ? formatV2ServiceAvailability(item.service) : undefined,
    githubUrl: item.project?.github_url || undefined,
    demoUrl: item.project?.demo_url || undefined,
    technologies: content.content_type === 'project' ? item.skills : undefined,
    metadata: {
      v2Preview: true,
      v2ContentType: content.content_type,
      v2PollId: content.content_type === 'poll' ? content.id : undefined,
      v2PollMode: item.poll?.poll_mode,
      v2PollClosesAt: item.poll?.closes_at,
      v2PollResultsVisibility: item.poll?.results_visibility,
      v2PollExternalUrl: item.poll?.external_url,
      v2PollOptions: item.pollOptions.map((option) => ({ id: option.id, text: option.option_text, votes: item.pollResults?.find((row) => row.option_id === option.id)?.vote_count })),
      v2PollResultError: item.pollResultError,
      v2Idea: item.idea,
      v2Help: item.help,
      v2Problem: item.problem,
      v2Service: item.service,
      v2Achievement: item.achievement,
    },
    likesCount: item.reactionCount ?? undefined,
    commentsCount: item.commentCount ?? undefined,
    isLiked: item.reaction,
    isSaved: item.bookmark,
    likesAvailable: false, commentsAvailable: false, savesAvailable: false,
  };
  return { kind: 'post', id: content.id, createdAt: post.createdAt, recommendationReason: item.recommendationReason, data: post };
}
