import { v2ReadRepository } from '../core/v2ReadRepository';
import { profileRecommendationScore } from './profileRecommendationScore';

export type V2DirectoryProfile = {
  id: string;
  auth_user_id: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  username?: string | null;
  college: string | null;
  branch: string | null;
  degree: string | null;
  study_year: string | null;
  avatar_url: string | null;
  onboarding_completed: boolean;
};

export type V2RecentDirectoryProfile = V2DirectoryProfile & { created_at: string };
export type V2RecommendedDirectoryProfile = V2RecentDirectoryProfile & {
  skills: string[] | null;
  interests: string[] | null;
};

const safeColumns = 'id,auth_user_id,first_name,middle_name,last_name,username,college,branch,degree,study_year,avatar_url,onboarding_completed' as const;
const recommendationColumns = `${safeColumns},skills,interests,created_at` as const;
const contentStopWords = new Set(['about', 'after', 'also', 'because', 'from', 'have', 'into', 'more', 'over', 'that', 'their', 'this', 'with', 'your']);
const recommendationPageSize = 500;

function contentTopics(contents: { title: string; description: string }[]) {
  const topics = new Set<string>();
  for (const content of contents) {
    const words = `${content.title} ${content.description}`
      .toLocaleLowerCase('en')
      .match(/[a-z0-9+#.]+/g)
      ?.filter((word) => word.length > 2 && !contentStopWords.has(word)) || [];
    for (let size = 1; size <= 3; size += 1) {
      for (let index = 0; index <= words.length - size; index += 1) {
        const phrase = words.slice(index, index + size);
        topics.add(phrase.join(' '));
        topics.add(phrase.map((word) => word[0].toLocaleUpperCase('en') + word.slice(1)).join(' '));
        if (topics.size >= 120) return [...topics];
      }
    }
  }
  return [...topics];
}

function normalizedSet(values: string[] | null | undefined) {
  return new Set((values || []).map((value) => value.trim().toLocaleLowerCase('en')).filter(Boolean));
}

function overlapCount(left: Set<string>, right: Set<string>) {
  let count = 0;
  left.forEach((value) => { if (right.has(value)) count += 1; });
  return count;
}

/** Authenticated V2 profile directory reads. Private profile columns are never selected here. */
export const v2ProfileDirectoryRepository = {
  async recent(limit = 8, excludeAuthId?: string): Promise<V2RecentDirectoryProfile[]> {
    const safeLimit = Math.min(20, Math.max(1, Math.floor(limit)));
    let query = v2ReadRepository.schema().from('profiles')
      .select(`${safeColumns},created_at`)
      .eq('onboarding_completed', true)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(safeLimit);
    if (excludeAuthId) query = query.neq('auth_user_id', excludeAuthId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async recommended(limit = 8, excludeAuthId: string): Promise<V2RecommendedDirectoryProfile[]> {
    const safeLimit = Math.min(20, Math.max(1, Math.floor(limit)));
    const v2 = v2ReadRepository.schema();
    const [viewerResult, viewerPortfolioResult, contentResult] = await Promise.all([
      v2.from('profiles').select('username,branch,skills,interests').eq('auth_user_id', excludeAuthId).maybeSingle(),
      v2.from('profile_portfolio_details').select('career_interests').eq('user_id', excludeAuthId).maybeSingle(),
      v2.from('contents').select('id,title,description')
        .eq('author_id', excludeAuthId).eq('status', 'published').is('deleted_at', null).neq('visibility', 'private')
        .order('published_at', { ascending: false }).limit(30),
    ]);
    if (viewerResult.error) throw viewerResult.error;
    if (viewerPortfolioResult.error) throw viewerPortfolioResult.error;
    if (contentResult.error) throw contentResult.error;

    const ownSkills = viewerResult.data?.skills || [];
    const ownInterests = viewerResult.data?.interests || [];
    const ownCareerInterests = viewerPortfolioResult.data?.career_interests || [];
    const ownBranch = viewerResult.data?.branch || '';
    const ownContents = contentResult.data || [];
    const contentIds = ownContents.map((content) => content.id);
    const [contentSkills, contentTags] = contentIds.length ? await Promise.all([
      v2.from('content_skills').select('skill_id').in('content_id', contentIds),
      v2.from('content_tags').select('tag_id').in('content_id', contentIds),
    ]) : [{ data: [], error: null }, { data: [], error: null }];
    if (contentSkills.error) throw contentSkills.error;
    if (contentTags.error) throw contentTags.error;
    const skillIds = [...new Set((contentSkills.data || []).map((row) => row.skill_id))];
    const tagIds = [...new Set((contentTags.data || []).map((row) => row.tag_id))];
    const [skills, tags] = await Promise.all([
      skillIds.length ? v2.from('skills').select('name').in('id', skillIds) : Promise.resolve({ data: [], error: null }),
      tagIds.length ? v2.from('tags').select('name').in('id', tagIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (skills.error) throw skills.error;
    if (tags.error) throw tags.error;

    const topics = contentTopics(ownContents);
    const topicLabels = [...(skills.data || []).map((row) => row.name), ...(tags.data || []).map((row) => row.name)];
    const candidates: V2RecommendedDirectoryProfile[] = [];
    for (let offset = 0; ; offset += recommendationPageSize) {
      const { data, error } = await v2.from('profiles').select(recommendationColumns)
        .eq('onboarding_completed', true).neq('auth_user_id', excludeAuthId)
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(offset, offset + recommendationPageSize - 1);
      if (error) throw error;
      const page = data || [];
      candidates.push(...page);
      if (page.length < recommendationPageSize) break;
    }

    const careerInterestsByUser = new Map<string, string[]>();
    for (let offset = 0; offset < candidates.length; offset += recommendationPageSize) {
      const userIds = candidates.slice(offset, offset + recommendationPageSize).map((profile) => profile.auth_user_id);
      const { data, error } = await v2.rpc('get_public_profile_career_interests', { p_user_ids: userIds });
      if (error) throw error;
      for (const row of data || []) careerInterestsByUser.set(row.auth_user_id, row.career_interests || []);
    }

    const topicSet = normalizedSet([...topicLabels, ...topics]);
    return candidates.map((profile) => {
      const profileSkills = normalizedSet(profile.skills);
      const profileInterests = normalizedSet(profile.interests);
      const profileCareerInterests = careerInterestsByUser.get(profile.auth_user_id) || [];
      const score = profileRecommendationScore(
        { skills: ownSkills, interests: ownInterests, careerInterests: ownCareerInterests, branch: ownBranch },
        { skills: profile.skills, interests: profile.interests, careerInterests: profileCareerInterests, branch: profile.branch },
      ) + overlapCount(topicSet, profileSkills) * 3 + overlapCount(topicSet, profileInterests) * 2;
      return { profile, score };
    }).sort((left, right) => right.score - left.score ||
      right.profile.created_at.localeCompare(left.profile.created_at) ||
      left.profile.auth_user_id.localeCompare(right.profile.auth_user_id))
      .slice(0, safeLimit).map(({ profile }) => profile);
  },

  async byAuthIds(authIds: string[]): Promise<Map<string, V2DirectoryProfile>> {
    // Content rows normally store auth_user_id, but older V2 records and
    // some relationship tables can carry profiles.id. Resolve both forms so
    // one legacy identity cannot make an otherwise readable feed fail.
    return this.byAuthOrProfileIds(authIds);
  },

  async byAuthOrProfileIds(identities: string[]): Promise<Map<string, V2DirectoryProfile>> {
    const ids = [...new Set(identities.filter(Boolean))];
    if (!ids.length) return new Map();
    const v2 = v2ReadRepository.schema();
    const profiles = new Map<string, V2DirectoryProfile>();

    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { data: authRows, error: authError } = await v2.from('profiles')
        .select(safeColumns).in('auth_user_id', chunk);
      if (authError) throw authError;
      for (const row of authRows || []) {
        profiles.set(row.auth_user_id, row);
        if (!profiles.has(row.id)) profiles.set(row.id, row);
      }
    }

    const unresolvedIds = ids.filter((id) => !profiles.has(id));
    for (let i = 0; i < unresolvedIds.length; i += 100) {
      const chunk = unresolvedIds.slice(i, i + 100);
      const { data: profileRows, error: profileError } = await v2.from('profiles')
        .select(safeColumns).in('id', chunk);
      if (profileError) throw profileError;
      for (const row of profileRows || []) {
        if (!profiles.has(row.id)) profiles.set(row.id, row);
        if (!profiles.has(row.auth_user_id)) profiles.set(row.auth_user_id, row);
      }
    }
    return profiles;
  },

  async ownByAuthId(authId: string): Promise<V2DirectoryProfile | null> {
    const { data, error } = await v2ReadRepository.schema().from('profiles')
      .select(safeColumns).eq('auth_user_id', authId).maybeSingle();
    if (error) throw error;
    return data;
  },
};
