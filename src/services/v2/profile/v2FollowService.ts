import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';

export type FollowState = { followerCount: number; followingCount: number; isFollowing: boolean; followStatus: 'not_following' | 'following' | 'requested' };

async function requireUser() {
  const { data, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in to follow students.');
  return data.user;
}

export const v2FollowService = {
  async state(targetUserId: string): Promise<FollowState> {
    await requireUser();
    if (!targetUserId) return { followerCount: 0, followingCount: 0, isFollowing: false, followStatus: 'not_following' };
    const v2 = v2ReadRepository.schema();
    const [counts, status] = await Promise.all([
      v2.rpc('get_follow_counts', { p_user_id: targetUserId }),
      v2.rpc('get_follow_status', { p_user_id: targetUserId }),
    ]);
    if (counts.error) throw counts.error;
    if (status.error) throw status.error;
    const row = counts.data?.[0];
    const followStatus = status.data === 'following' || status.data === 'requested' ? status.data : 'not_following';
    return { followerCount: Number(row?.follower_count || 0), followingCount: Number(row?.following_count || 0), isFollowing: followStatus === 'following' || row?.is_following === true, followStatus };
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
