import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2FeedRepository, type V2FeedItem } from './v2FeedRepository';
import { v2AcademicResourceRepository } from '../academic/v2AcademicResourceRepository';
import { toV2AcademicResource } from '../academic/v2AcademicResourceAdapter';
import type { StudyResource } from '@/types/index';
import { normalizeHashtag } from '@/utils/hashtag';

export const HASHTAG_PAGE_SIZE = 20;

export type V2HashtagItem =
  | { kind: 'content'; item: V2FeedItem }
  | { kind: 'resource'; item: StudyResource };

function rpcHashtag(value: string) {
  const tag = normalizeHashtag(value);
  if (!/^[a-z0-9_]+$/i.test(tag)) throw new Error('This hashtag is not valid.');
  return tag;
}

function responseRows(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap((row) => {
    if (typeof row === 'string') return [{ id: row }];
    return Boolean(row) && typeof row === 'object' ? [row as Record<string, unknown>] : [];
  });
  if (!value || typeof value !== 'object') return [];
  const response = value as Record<string, unknown>;
  for (const key of ['posts', 'items', 'rows', 'data']) {
    if (Array.isArray(response[key])) return responseRows(response[key]);
  }
  return [];
}

function rowId(row: Record<string, unknown>) {
  const nestedContent = row.content && typeof row.content === 'object' ? row.content as Record<string, unknown> : null;
  const candidate = row.content_id || row.contentId || row.post_id || row.postId || nestedContent?.id || row.id;
  return typeof candidate === 'string' ? candidate : null;
}

export const v2HashtagRepository = {
  async page(hashtag: string, limit = HASHTAG_PAGE_SIZE, offset = 0): Promise<{ items: V2HashtagItem[]; hasMore: boolean; nextOffset: number }> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading hashtag posts.');
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
    const safeOffset = Math.max(0, Math.floor(offset));
    const result = await (v2ReadRepository.schema() as any).rpc('find_posts_by_hashtag', {
        p_hashtag: rpcHashtag(hashtag),
      p_limit: safeLimit,
      p_offset: safeOffset,
    });
    if (result.error) throw result.error;
    const rows = responseRows(result.data);
    const ids = [...new Set(rows.map(rowId).filter((id): id is string => Boolean(id)))];
    const items = ids.length ? await v2FeedRepository.byIds([...new Set(ids)]) : [];
    const feedItems = items.filter((item) => item.content.content_type !== 'resource');
    const resourceIds = items.filter((item) => item.content.content_type === 'resource').map((item) => item.content.id);
    const resourceRows = resourceIds.length
      ? (await v2AcademicResourceRepository.page({ ids: resourceIds, limit: resourceIds.length })).rows
      : [];
    const feedById = new Map(feedItems.map((item) => [item.content.id, item]));
    const resourceById = new Map(resourceRows.map((row) => [row.content.id, toV2AcademicResource(row)]));
    const orderedItems = ids.flatMap<V2HashtagItem>((id) => {
      const resource = resourceById.get(id);
      if (resource) return [{ kind: 'resource', item: resource }];
      const item = feedById.get(id);
      return item ? [{ kind: 'content', item }] : [];
    });
    return {
      // Keep the API response usable even when PostgREST normalizes an ID
      // alias differently between the RPC and the follow-up content request.
      items: orderedItems,
      hasMore: rows.length >= safeLimit,
      nextOffset: safeOffset + rows.length,
    };
  },
};
