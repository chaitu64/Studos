import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

export type TrustScoreComponents = {
  project_evidence_score: number | null;
  peer_review_score: number | null;
  reliability_score: number | null;
};
export type TrustScoreData = {
  user_id: string;
  score: number | null;
  status: string;
  simulated: boolean;
  completed_works: number;
  average_peer_rating: number | null;
  review_count: number;
  components: TrustScoreComponents | null;
  confidence: string | null;
};
const cache = new Map<string, { data: TrustScoreData; expiresAt: number }>();
const pending = new Map<string, Promise<TrustScoreData>>();
const CACHE_MS = 90_000;

async function request(profileUserId: string): Promise<TrustScoreData> {
  const { data, error } = await v2ReadRepository.schema().rpc('get_profile_trust_summaries', {
    p_user_ids: [profileUserId],
  });
  if (error) {
    console.error('[TrustScore] get_profile_trust_summaries failed', error);
    throw new Error(`Trust Score RPC failed (${error.code}): ${error.message}`);
  }
  const row = data?.[0];
  if (!row) {
    const failure = new Error(`Trust Score RPC returned no visible summary for auth user ${profileUserId}.`);
    console.error('[TrustScore] get_profile_trust_summaries returned no visible row', { profileUserId });
    throw failure;
  }
  return {
    user_id: row.user_id,
    score: row.score_status === 'insufficient_evidence' ? null : row.trust_score,
    status: row.score_status,
    simulated: row.simulated || row.score_status === 'simulated_preview',
    completed_works: Number(row.completed_works ?? 0),
    average_peer_rating: row.average_peer_rating == null ? null : Number(row.average_peer_rating),
    review_count: Number(row.review_count ?? 0),
    components: {
      project_evidence_score: row.project_evidence_score,
      peer_review_score: row.peer_review_score,
      reliability_score: row.reliability_score,
    },
    confidence: row.confidence,
  };
}

export const trustScoreApi = {
  get(profileUserId: string, forceRefresh = false): Promise<TrustScoreData> {
    if (!profileUserId) return Promise.reject(new Error('Student profile is unavailable.'));
    const cached = cache.get(profileUserId);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.data);
    if (!forceRefresh) {
      const existing = pending.get(profileUserId);
      if (existing) return existing;
    }
    const task = request(profileUserId).then((result) => {
      cache.set(profileUserId, { data: result, expiresAt: Date.now() + CACHE_MS });
      return result;
    }).finally(() => pending.delete(profileUserId));
    pending.set(profileUserId, task);
    return task;
  },
  clear() { cache.clear(); pending.clear(); },
};
