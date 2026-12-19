import type { CommunityPost } from '../../../types/index';
import type { HomeFeedEntry } from '../../../features/home/components/HomeFeedItem';
import type { V2FeedItem } from './v2FeedRepository';

const postType = {
  story: 'story', achievement: 'achievement', project: 'project', poll: 'poll',
  idea: 'idea', help_request: 'event_collab', problem: 'question',
  service: 'service', team_opening: 'event_collab',
} as const;

/** Read-only preview adapter. Source IDs stay V2 content IDs. */
export function toV2HomeEntry(item: V2FeedItem): HomeFeedEntry {
  const { content, author } = item;
  if (content.content_type === 'resource') throw new Error('Academic resources are shown in Study Hub, not Home.');
  const externalAttachments = item.attachments.filter((row) => !row.mime_type?.startsWith('image/')).map((row) => row.external_url).filter((url): url is string => Boolean(url));
  const images = item.attachments.filter((row) => row.mime_type?.startsWith('image/')).map((row) => row.external_url).filter((url): url is string => Boolean(url));
  const links = [...item.links];
  const post: CommunityPost = {
    id: content.id,
    type: postType[content.content_type],
    title: content.title,
    content: content.description,
    visibility: content.visibility === 'private' ? 'private' : 'public',
    author: { id: author.id, identity: { type: 'real', id: author.id }, name: author.name, avatar: author.avatar, college: author.college, role: author.branch },
    createdAt: content.published_at || content.created_at,
    createdAtTimestamp: Date.parse(content.published_at || content.created_at),
    tags: item.tags, skills: item.skills, links, attachments: externalAttachments, images,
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
  return { kind: 'post', id: content.id, createdAt: post.createdAt, data: post };
}
