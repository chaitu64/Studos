import type { Json } from '../../../types/v2Database.generated';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2ProfileDirectoryRepository } from './v2ProfileDirectoryRepository';

export type ProfileRecord = { key: string; title: string; subtitle?: string; kind: string; createdAt?: string; route?: string; status?: string; raw: Record<string, unknown> };
export type RecordKind = 'activity' | 'likes' | 'upvotes' | 'comments' | 'poll-votes' | 'solutions' | 'tool-reviews' | 'recent' | 'searches' | 'saved' | 'published' | 'drafts' | 'archived' | 'deleted' | 'reports' | 'issue-reports' | 'collaborations' | 'service-requests' | 'blocked' | 'muted' | 'hidden' | 'collections';
const PAGE_SIZE = 30;

function contentRoute(contentType: string | null, id: string | null) {
  if (!id) return undefined;
  if (contentType === 'resource') return `/resource/${id}?source=v2`;
  return `/v2-content/${id}`;
}

export const v2ProfileManagementRepository = {
  async list(kind: RecordKind, offset = 0, search = '', filter?: string): Promise<{ rows: ProfileRecord[]; count: number; hasMore: boolean }> {
    const v2 = v2ReadRepository.schema();
    let query: any;
    let table: string;
    let ordering: string;
    if (['activity', 'likes', 'upvotes', 'comments', 'poll-votes', 'solutions', 'tool-reviews'].includes(kind)) {
      table = 'my_activity'; ordering = 'occurred_at';
      query = v2.from('my_activity').select('*', { count: 'exact' });
      const activityFilter: Record<string, string> = { likes: 'content_reaction', upvotes: 'content_reaction', comments: 'comment', 'poll-votes': 'poll_vote', solutions: 'problem_solution', 'tool-reviews': 'tool_review' };
      if (activityFilter[kind]) query = query.eq('activity_type', activityFilter[kind]);
      if (kind === 'upvotes') query = query.eq('detail', 'upvote');
      if (kind === 'likes') query = query.eq('detail', 'like');
    } else if (kind === 'saved') {
      table = 'my_saved_items'; ordering = 'saved_at'; query = v2.from('my_saved_items').select('*', { count: 'exact' });
      if (filter === 'tool') query = query.eq('item_kind', 'tool');
      else if (filter === 'resource') query = query.eq('item_kind', 'content').eq('content_type', 'resource');
      else if (filter === 'posts') query = query.eq('item_kind', 'content').neq('content_type', 'resource');
    } else if (['published', 'drafts', 'archived'].includes(kind)) {
      table = 'my_content'; ordering = 'updated_at'; query = v2.from('my_content').select('*', { count: 'exact' }).eq('status', kind === 'published' ? 'published' : kind === 'drafts' ? 'draft' : 'archived');
    } else if (kind === 'recent') {
      table = 'my_recently_viewed'; ordering = 'last_viewed_at'; query = v2.from('my_recently_viewed').select('*', { count: 'exact' });
    } else if (kind === 'searches') {
      table = 'search_history'; ordering = 'last_searched_at'; query = v2.from('search_history').select('query,last_searched_at', { count: 'exact' });
    } else if (kind === 'reports') {
      table = 'my_reports'; ordering = 'created_at'; query = v2.from('my_reports').select('*', { count: 'exact' });
    } else if (kind === 'issue-reports') {
      table = 'app_issue_reports'; ordering = 'created_at'; query = v2.from('app_issue_reports').select('id,category,title,description,screen,status,created_at,updated_at', { count: 'exact' });
    } else if (kind === 'collaborations' || kind === 'service-requests') {
      table = 'my_collaboration_activity'; ordering = 'occurred_at'; query = v2.from('my_collaboration_activity').select('*', { count: 'exact' });
      if (kind === 'service-requests') query = query.ilike('activity_type', '%service%');
    } else if (kind === 'collections') {
      table = 'bookmark_collections'; ordering = 'created_at'; query = v2.from('bookmark_collections').select('*', { count: 'exact' });
    } else if (kind === 'deleted') {
      const { data, error } = await v2.rpc('list_my_recoverable_content');
      if (error) throw error;
      const rows = (data || []).slice(offset, offset + PAGE_SIZE).map((row) => ({ key: row.content_id, title: row.title, subtitle: `${row.content_type} · ${row.action}`, kind: row.content_type, createdAt: row.changed_at, status: row.action, raw: row }));
      return { rows, count: data?.length || 0, hasMore: offset + rows.length < (data?.length || 0) };
    } else if (kind === 'blocked') {
      const { data, error } = await v2.rpc('list_my_blocked_accounts');
      if (error) throw error;
      const rows = (data || []).slice(offset, offset + PAGE_SIZE).map((row) => ({ key: row.blocked_id, title: row.display_name, subtitle: row.blocked_at, kind: 'blocked', createdAt: row.blocked_at, raw: row }));
      return { rows, count: data?.length || 0, hasMore: offset + rows.length < (data?.length || 0) };
    } else if (kind === 'muted') {
      const { data, error } = await v2.from('user_mutes').select('muted_id,created_at', { count: 'exact' }).order('created_at', { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      const profiles = await v2ProfileDirectoryRepository.byAuthIds((data || []).map(row => row.muted_id));
      const rows = (data || []).flatMap(row => { const profile = profiles.get(row.muted_id); return profile ? [{ key: row.muted_id, title: [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ') || 'STUDOS member', subtitle: profile.college || '', kind: 'muted', createdAt: row.created_at, raw: { ...profile } }] : []; });
      const count = (await v2.from('user_mutes').select('muted_id', { count: 'exact', head: true })).count || 0;
      return { rows, count, hasMore: offset + (data?.length || 0) < count };
    } else if (kind === 'hidden') {
      const { data, count, error } = await v2.from('hidden_contents').select('content_id,created_at', { count: 'exact' }).order('created_at', { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      const ids = (data || []).map(row => row.content_id);
      const contents = ids.length ? await v2.from('contents').select('id,content_type,title,description').in('id', ids) : { data: [], error: null };
      if (contents.error) throw contents.error;
      const byId = new Map((contents.data || []).map(row => [row.id, row]));
      const rows = (data || []).flatMap(row => { const content = byId.get(row.content_id); return content ? [{ key: row.content_id, title: content.title, subtitle: content.description, kind: content.content_type, createdAt: row.created_at, route: contentRoute(content.content_type, content.id), raw: content }] : []; });
      return { rows, count: count || 0, hasMore: offset + (data?.length || 0) < (count || 0) };
    } else {
      return { rows: [], count: 0, hasMore: false };
    }
    if (search.trim() && ['my_activity', 'my_saved_items', 'my_content', 'my_recently_viewed', 'my_reports', 'app_issue_reports'].includes(table)) query = query.ilike('title', `%${search.trim().replace(/[%_,]/g, ' ')}%`);
    const { data, count, error } = await query.order(ordering, { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const relatedTargets = new Map<string, { title: string; description?: string; route: string }>();
    if (kind === 'service-requests') {
      const requestIds = (data || []).filter((row: Record<string, any>) => row.activity_type === 'service_request').map((row: Record<string, any>) => row.item_id).filter(Boolean);
      if (requestIds.length) {
        const { data: requests, error: requestError } = await v2.from('service_interest_requests').select('id,service_content_id').in('id', requestIds);
        if (requestError) throw requestError;
        const contentIds = [...new Set((requests || []).map(row => row.service_content_id))];
        const { data: contents, error: contentError } = contentIds.length
          ? await v2.from('contents').select('id,title,description').in('id', contentIds)
          : { data: [], error: null };
        if (contentError) throw contentError;
        const contentById = new Map((contents || []).map(row => [row.id, row]));
        for (const request of requests || []) {
          const content = contentById.get(request.service_content_id);
          if (content) relatedTargets.set(request.id, { title: content.title, description: content.description || undefined, route: `/service/${content.id}` });
        }
      }
    }
    if (kind === 'collaborations') {
      const requestIds = (data || []).filter((row: Record<string, any>) => row.activity_type === 'collaboration_request').map((row: Record<string, any>) => row.item_id).filter(Boolean);
      if (requestIds.length) {
        const { data: requests, error: requestError } = await v2.from('collaboration_requests').select('id,content_id,content_type').in('id', requestIds);
        if (requestError) throw requestError;
        const contentIds = [...new Set((requests || []).map(row => row.content_id))];
        const { data: contents, error: contentError } = contentIds.length
          ? await v2.from('contents').select('id,title,description').in('id', contentIds)
          : { data: [], error: null };
        if (contentError) throw contentError;
        const contentById = new Map((contents || []).map(row => [row.id, row]));
        for (const request of requests || []) {
          const content = contentById.get(request.content_id);
          if (content) relatedTargets.set(request.id, { title: content.title, description: content.description || undefined, route: contentRoute(request.content_type, content.id) || `/v2-content/${content.id}` });
        }
      }
    }
    const rows = (data || []).map((row: Record<string, any>) => {
      const activityType = String(row.activity_type || '');
      const targetContentId = ['comment', 'comment_reaction', 'problem_solution'].includes(activityType) ? row.target_id : row.item_id || row.id || row.target_id;
      const contentId = row.item_id || row.id || row.target_id;
      const contentType = row.content_type || row.kind;
      const related = relatedTargets.get(String(row.item_id || ''));
      const title = row.title || row.query || row.name || related?.title || (kind === 'service-requests' ? 'Service request' : kind === 'collaborations' ? 'Collaboration activity' : 'Saved item');
      const subtitle = kind === 'issue-reports'
        ? [row.category, row.status, row.description].filter(Boolean).join(' · ')
        : row.detail || row.description || row.reason || related?.description || row.status || row.target_type;
      const route = ['collections', 'reports', 'issue-reports', 'blocked', 'muted', 'drafts', 'archived'].includes(kind)
        ? undefined
        : row.item_kind === 'tool' || contentType === 'tool'
        ? `/toolkit/${row.target_id || contentId}`
        : related?.route
          ? related.route
        : kind === 'service-requests'
          ? undefined
        : kind === 'collaborations' && row.activity_type === 'team_invitation'
          ? '/open-to-teams?tab=inbox'
        : kind === 'collaborations' && ['team_membership', 'owned_team'].includes(row.activity_type)
          ? `/teams/${contentId}`
        : kind === 'collaborations' && row.activity_type === 'collaboration_membership'
          ? `/v2-content/${contentId}`
          : kind === 'collaborations'
            ? undefined
            : contentRoute(contentType, targetContentId);
      return { key: `${kind}:${row.activity_type || row.item_kind || ''}:${contentId || row.query || row.id}`, title, subtitle, kind: row.activity_type || row.item_kind || contentType || kind, createdAt: row.occurred_at || row.saved_at || row.last_viewed_at || row.last_searched_at || row.created_at, route, status: row.status, raw: row };
    });
    return { rows, count: count || 0, hasMore: offset + (data?.length || 0) < (count || 0) };
  },

  async setReaction(contentId: string, enabled = false) { const { error } = await v2ReadRepository.schema().rpc('set_reaction', { p_content_id: contentId, p_enabled: enabled }); if (error) throw error; },
  async setCommentReaction(commentId: string, enabled = false) { const { error } = await v2ReadRepository.schema().rpc('set_comment_reaction', { p_id: commentId, p_enabled: enabled }); if (error) throw error; },
  async removeComment(commentId: string) { const { error } = await v2ReadRepository.schema().rpc('remove_comment', { p_id: commentId }); if (error) throw error; },
  async setBookmark(contentId: string, enabled = false) { const { error } = await v2ReadRepository.schema().rpc('set_bookmark', { p_content_id: contentId, p_enabled: enabled }); if (error) throw error; },
  async setToolBookmark(toolId: string, enabled = false) { const { error } = await v2ReadRepository.schema().rpc('set_tool_bookmark', { p_tool_id: toolId, p_enabled: enabled }); if (error) throw error; },
  async setMute(userId: string, enabled: boolean) { const { error } = await v2ReadRepository.schema().rpc('set_user_mute', { p_user_id: userId, p_enabled: enabled }); if (error) throw error; },
  async isBlocked(userId: string) {
    const { data, error } = await v2ReadRepository.schema().rpc('list_my_blocked_accounts');
    if (error) throw error;
    return (data || []).some((row) => row.blocked_id === userId);
  },
  async setHidden(contentId: string, enabled: boolean) { const { error } = await v2ReadRepository.schema().rpc('set_content_hidden', { p_content_id: contentId, p_enabled: enabled }); if (error) throw error; },
  async unblock(userId: string) { const { error } = await v2ReadRepository.schema().rpc('unblock_user', { p_user_id: userId }); if (error) throw error; },
  async changeContentState(contentId: string, action: 'archive' | 'trash' | 'restore') { const { error } = await v2ReadRepository.schema().rpc('change_own_content_state', { p_content_id: contentId, p_action: action }); if (error) throw error; },
  async clearHistory(kind: 'views' | 'searches' | 'all') { const { error } = await v2ReadRepository.schema().rpc('clear_profile_history', { p_kind: kind }); if (error) throw error; },
  async createCollection(name: string) { const { error } = await v2ReadRepository.schema().from('bookmark_collections').insert({ name: name.trim() }); if (error) throw error; },
  async renameCollection(id: string, name: string) { const { error } = await v2ReadRepository.schema().from('bookmark_collections').update({ name: name.trim() }).eq('id', id); if (error) throw error; },
  async deleteCollection(id: string) { const { error } = await v2ReadRepository.schema().from('bookmark_collections').delete().eq('id', id); if (error) throw error; },
  async collectionItems(id: string) { const { data, error } = await v2ReadRepository.schema().from('my_collection_items').select('*').eq('collection_id', id).order('added_at', { ascending: false }); if (error) throw error; return data || []; },
  async addCollectionItem(collectionId: string, itemId: string, itemKind: 'content' | 'tool') {
    const table = itemKind === 'tool' ? 'bookmark_collection_tools' : 'bookmark_collection_contents';
    const values = itemKind === 'tool' ? { collection_id: collectionId, tool_id: itemId } : { collection_id: collectionId, content_id: itemId };
    const { error } = await v2ReadRepository.schema().from(table).insert(values as never); if (error) throw error;
  },
  async removeCollectionItem(collectionId: string, itemId: string, itemKind: 'content' | 'tool') {
    const table = itemKind === 'tool' ? 'bookmark_collection_tools' : 'bookmark_collection_contents';
    const field = itemKind === 'tool' ? 'tool_id' : 'content_id';
    const { error } = await v2ReadRepository.schema().from(table).delete().eq('collection_id', collectionId).eq(field as never, itemId); if (error) throw error;
  },
  async updatePreferences(preferences: Record<string, Json>) { const { error } = await v2ReadRepository.schema().rpc('set_profile_preferences', { p_preferences: preferences }); if (error) throw error; },
  async readPreferences(): Promise<Record<string, Json>> { const { data, error } = await v2ReadRepository.schema().from('my_profile_preferences').select('preferences').maybeSingle(); if (error) throw error; return (data?.preferences as Record<string, Json> | null) || {}; },
  async updatePrivacy(values: { profile_visibility?: 'public' | 'private'; portfolio_public?: boolean; allow_comments?: boolean; allow_team_invitations?: boolean }) {
    const { error } = await v2ReadRepository.schema().rpc('set_profile_privacy', { p_visibility: values.profile_visibility, p_portfolio_public: values.portfolio_public, p_allow_comments: values.allow_comments, p_allow_team_invitations: values.allow_team_invitations });
    if (error) throw error;
  },
  async readPrivacy() {
    const { data, error } = await v2ReadRepository.schema().from('my_profile_privacy').select('*').maybeSingle();
    if (error) throw error;
    return data;
  },
};
