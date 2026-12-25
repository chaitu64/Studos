import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

export type SkillAssessmentScore = {
  score: number | null;
  domainName: string | null;
  completedAt: string | null;
};

const cache = new Map<string, { value: SkillAssessmentScore; expiresAt: number }>();
const pending = new Map<string, Promise<SkillAssessmentScore>>();
const CACHE_MS = 90_000;

async function request(profileAuthUserId: string): Promise<SkillAssessmentScore> {
  const { data, error } = await v2ReadRepository.schema().rpc('get_skill_assessment_badges_v1', {
    p_user_ids: [profileAuthUserId],
  });
  if (error) throw new Error(`Skill assessment score could not be loaded (${error.code}): ${error.message}`);

  const latest = (data || [])
    .filter((row) => row.user_id === profileAuthUserId)
    .sort((left, right) => Date.parse(right.completed_at) - Date.parse(left.completed_at))[0];

  return latest
    ? { score: latest.score, domainName: latest.domain_name, completedAt: latest.completed_at }
    : { score: null, domainName: null, completedAt: null };
}

export const skillAssessmentScoreApi = {
  get(profileAuthUserId: string, forceRefresh = false): Promise<SkillAssessmentScore> {
    if (!profileAuthUserId) return Promise.reject(new Error('Student profile is unavailable.'));
    const cached = cache.get(profileAuthUserId);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
    if (!forceRefresh) {
      const existing = pending.get(profileAuthUserId);
      if (existing) return existing;
    }

    const task = request(profileAuthUserId)
      .then((value) => {
        cache.set(profileAuthUserId, { value, expiresAt: Date.now() + CACHE_MS });
        return value;
      })
      .finally(() => pending.delete(profileAuthUserId));
    pending.set(profileAuthUserId, task);
    return task;
  },
  clear() { cache.clear(); pending.clear(); },
};
