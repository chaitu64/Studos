import type { CommunityPost, CommunityPostComment, CommunityPostType } from '../../../types/index';
import { requireSupabase } from '../../shared/supabase';
import { v2FeedRepository, type V2FeedItem, type V2FeedCursor } from './v2FeedRepository';
import { toV2HomeEntry } from './v2FeedAdapter';
import { V2ContentDraft, v2ContentWriteRepository, type V2CreateInput } from './v2ContentWriteRepository';
import { v2InteractionRepository } from '../interactions/v2InteractionRepository';
import { notifySavedContentChanged } from '../../shared/events/savedContentEvents';
import { v2ProfileDirectoryRepository } from '../profile/v2ProfileDirectoryRepository';

const draft = new V2ContentDraft();
const kindFor = (type?: CommunityPostType) => type === 'question' ? 'problem' : type === 'event_collab' ? 'help_request' : type === 'study_material' ? 'resource' : type;
const post = (item: V2FeedItem): CommunityPost => toV2HomeEntry(item).data as CommunityPost;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireId(id: string) { if (!uuid.test(id)) throw new Error('Expected a canonical V2 content ID.'); }
function deletionMessage(cause: unknown) {
  const error = cause && typeof cause === 'object' ? cause as { code?: string; message?: string } : {};
  const message = error.message || (cause instanceof Error ? cause.message : '');
  if (/resolve active collaborations first/i.test(message)) return 'This idea or build has active collaborators. Resolve those collaborations before deleting it.';
  if (/authentication required|sign in/i.test(message)) return 'Sign in again to delete your post.';
  if (/content unavailable|not owned|permission denied|row-level security/i.test(message) || error.code === '42501') return 'This post is unavailable or you do not have permission to delete it.';
  if (/dedicated content workflow/i.test(message)) return 'Manage this content from its dedicated page.';
  return 'Could not delete post. Please try again.';
}
async function commentModel(row: { id: string; author_id: string; body: string; created_at: string; updated_at: string }): Promise<CommunityPostComment> {
  const [{ user }, profiles] = await Promise.all([
    requireSupabase().auth.getUser().then(({ data, error }) => { if (error) throw error; return data; }),
    v2ProfileDirectoryRepository.byAuthIds([row.author_id]),
  ]);
  const profile = profiles.get(row.author_id);
  return { id: row.id, userId: row.author_id, userName: [profile?.first_name, profile?.middle_name, profile?.last_name].filter(Boolean).join(' ') || 'Student', userUsername: profile?.username || null, userAvatar: profile?.avatar_url || '', userRole: profile?.branch || '', content: row.body, createdAt: row.created_at, updatedAt: row.updated_at, isOwn: row.author_id === user?.id };
}

/** Compatibility surface for existing UI models. All active operations use V2. */
export const postService = {
  async feed(page = 1, perPage = 20, type?: CommunityPostType, authorId?: string) {
    const limit = Math.min(20, Math.max(1, perPage));
    let cursor: V2FeedCursor | null = null;
    let result = await v2FeedRepository.page({ cursor, limit, kind: kindFor(type) as V2CreateInput['kind'], authorId });
    for (let i = 1; i < Math.max(1, page); i++) {
      if (!result.hasMore) return { posts: [] as CommunityPost[], total: null as number | null, hasMore: false, nextCursor: null };
      cursor = result.nextCursor;
      result = await v2FeedRepository.page({ cursor, limit, kind: kindFor(type) as V2CreateInput['kind'], authorId });
    }
    return { posts: result.items.map(post), total: null as number | null, hasMore: result.hasMore, nextCursor: result.nextCursor };
  },
  async getById(id: string) { requireId(id); const item = await v2FeedRepository.detail(id); if (!item) throw new Error('Content unavailable.'); return post(item); },
  async byIds(ids: string[]) { ids.forEach(requireId); return (await v2FeedRepository.byIds(ids)).map(post); },
  async create(input: { title: string; content: string; type: CommunityPostType; category?: string; tags?: string[]; visibility?: 'public' | 'private'; links?: string[]; attachments?: string[]; mediaAssets?: import('expo-image-picker').ImagePickerAsset[]; metadata?: Record<string, unknown> }) {
    if (!['story', 'achievement', 'project'].includes(input.type)) throw new Error('Use the dedicated V2 composer for this content type.');
    if (input.attachments?.length) throw new Error('Use links for document attachments; photos are uploaded from the photo picker.');
    const metadata = input.metadata || {};
    const details = input.type === 'project' ? { github_url: typeof metadata.githubUrl === 'string' ? metadata.githubUrl : null, demo_url: typeof metadata.demoUrl === 'string' ? metadata.demoUrl : null } : {};
    const id = await draft.submit({ kind: input.type as V2CreateInput['kind'], title: input.title, description: input.content, visibility: input.visibility || 'public', details, tags: input.tags, links: input.links, mediaAssets: input.mediaAssets });
    return this.getById(id);
  },
  async update(id: string, patch: { title?: string; content?: string; type?: CommunityPostType; category?: string | null; tags?: string[]; visibility?: 'public' | 'private'; links?: string[]; attachments?: string[]; metadata?: Record<string, unknown> }) {
    requireId(id);
    if (patch.type || patch.visibility || patch.tags || patch.links || patch.attachments || patch.metadata) throw new Error('This edit needs an approved V2 metadata/visibility workflow.');
    const current = await this.getById(id);
    await v2ContentWriteRepository.editContent(id, patch.title || current.title, patch.content ?? current.content);
    return this.getById(id);
  },
  async remove(id: string) {
    if (!uuid.test(id)) throw new Error('This post could not be identified. Refresh the feed and try again.');
    try { return await v2ContentWriteRepository.trashContent(id); }
    catch (cause) { throw new Error(deletionMessage(cause)); }
  },
  async toggleLike(id: string) { requireId(id); const current = await v2InteractionRepository.reactionState([id]); return v2InteractionRepository.setReaction(id, !current.get(id)); },
  async toggleSave(id: string) { requireId(id); const current = await v2InteractionRepository.bookmarkState([id]); const saved = await v2InteractionRepository.setBookmark(id, !current.has(id)); notifySavedContentChanged({ kind: 'post', id, saved }); return saved; },
  async comments(id: string, limit = 100) {
    requireId(id);
    const rows = await v2InteractionRepository.comments(id, { limit });
    if (!rows.length) return [] as CommunityPostComment[];
    const [{ data: { user }, error: authError }, byId] = await Promise.all([
      requireSupabase().auth.getUser(),
      v2ProfileDirectoryRepository.byAuthIds([...new Set(rows.map((row) => row.author_id))]),
    ]);
    if (authError) throw authError;
    return rows.map((row): CommunityPostComment => {
      const profile = byId.get(row.author_id);
      return { id: row.id, userId: row.author_id, userName: [profile?.first_name, profile?.middle_name, profile?.last_name].filter(Boolean).join(' ') || 'Student', userUsername: profile?.username || null, userAvatar: profile?.avatar_url || '', userRole: profile?.branch || '', content: row.body, createdAt: row.created_at, updatedAt: row.updated_at, isOwn: row.author_id === user?.id };
    });
  },
  async saved() {
    const saved = (await v2InteractionRepository.savedContent()).filter((row) => row.kind !== 'resource');
    const items = await v2FeedRepository.byIds(saved.map((row) => row.id));
    const byId = new Map(items.map((item) => [item.content.id, item]));
    return saved.flatMap((row) => { const item = byId.get(row.id); return item ? [{ ...post(item), savedAt: row.createdAt }] : []; });
  },
  async addComment(id: string, body: string) { requireId(id); const commentId = await v2InteractionRepository.createComment(id, body); const row = await v2InteractionRepository.comment(commentId); if (!row) throw new Error('Comment was saved but cannot be read.'); return commentModel(row); },
  async updateComment(id: string, body: string) { await v2InteractionRepository.editComment(id, body); const row = await v2InteractionRepository.comment(id); if (!row) throw new Error('Edited comment is unavailable.'); return commentModel(row); },
  async deleteComment(id: string) { await v2InteractionRepository.removeComment(id); },
  async getEngagementCounts(ids: string[]) { return v2InteractionRepository.engagement(ids); },
  async getCurrentUserReaction(ids: string[]) { return v2InteractionRepository.reactionState(ids); },
};
