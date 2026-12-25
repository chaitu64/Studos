import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import type { V2DirectoryProfile } from './v2ProfileDirectoryRepository';
import { v2ProfileDirectoryRepository } from './v2ProfileDirectoryRepository';

export type ConnectionTab = 'followers' | 'following';
export type ConnectionRow = V2DirectoryProfile & { isFollowing: boolean; followsViewer: boolean; mutualNames: string[]; mutualCount: number };
export type ConnectionPage = { rows: ConnectionRow[]; count: number; hasMore: boolean; nextOffset: number };
const PAGE_SIZE = 25;

async function viewerId() {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to view student connections.');
  return user.id;
}

export const v2ConnectionsService = {
  async list(targetUserId: string, tab: ConnectionTab, offset = 0, search = ''): Promise<ConnectionPage> {
    await viewerId();
    const { data, error } = await v2ReadRepository.schema().rpc('list_profile_connections', {
      p_profile_user_id: targetUserId,
      p_direction: tab,
      p_limit: PAGE_SIZE,
      p_offset: Math.max(0, offset),
      p_search: search.trim() || undefined,
    });
    if (error) throw error;
    const usernames = await v2ProfileDirectoryRepository.byAuthIds((data || []).map(row => row.auth_user_id));
    const rows: ConnectionRow[] = (data || []).map(row => ({
      id: row.id,
      auth_user_id: row.auth_user_id,
      first_name: row.first_name,
      middle_name: row.middle_name,
      last_name: row.last_name,
      username: usernames.get(row.auth_user_id)?.username || null,
      college: row.college,
      branch: row.branch,
      degree: row.degree,
      study_year: null,
      avatar_url: row.avatar_url,
      onboarding_completed: true,
      isFollowing: row.is_following,
      followsViewer: row.follows_viewer,
      mutualNames: row.mutual_names || [],
      mutualCount: Number(row.mutual_count || 0),
    }));
    const count = Number(data?.[0]?.total_count || 0);
    return { rows, count, hasMore: offset + rows.length < count, nextOffset: offset + rows.length };
  },

  async setFollowing(targetUserId: string, enabled: boolean) {
    const { data, error } = await v2ReadRepository.schema().rpc('set_follow', { p_user_id: targetUserId, p_enabled: enabled });
    if (error) throw error;
    if (data !== true) throw new Error('The follow change was not confirmed.');
  },
};
