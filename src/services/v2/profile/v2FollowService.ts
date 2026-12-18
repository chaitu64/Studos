import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';

export type FollowState = { followerCount: number; followingCount: number; isFollowing: boolean };

async function requireUser() {
  const { data, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in to follow students.');
  return data.user;
}

export const v2FollowService = {
  async state(targetUserId: string): Promise<FollowState> {
    await requireUser();
    if (!targetUserId) return { followerCount: 0, followingCount: 0, isFollowing: false };
    const { data, error } = await v2ReadRepository.schema().rpc('get_follow_counts', { p_user_id: targetUserId });
    if (error) throw error;
    const row = data?.[0];
    return { followerCount: Number(row?.follower_count || 0), followingCount: Number(row?.following_count || 0), isFollowing: row?.is_following === true };
  },

  async setFollowing(targetUserId: string, enabled: boolean): Promise<FollowState> {
    const user = await requireUser();
    if (!targetUserId || targetUserId === user.id) throw new Error('You cannot follow your own profile.');
    const { data, error } = await v2ReadRepository.schema().rpc('set_follow', { p_user_id: targetUserId, p_enabled: enabled });
    if (error) throw error;
    if (data !== true) throw new Error('The follow action was not confirmed by the database.');
    return this.state(targetUserId);
  },
};
