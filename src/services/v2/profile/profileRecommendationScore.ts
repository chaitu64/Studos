export type ProfileRecommendationSignals = {
  branch?: string | null;
  skills?: string[] | null;
  interests?: string[] | null;
  careerInterests?: string[] | null;
};

function normalizedSet(values: (string | null | undefined)[] | null = []) {
  return new Set((values || []).map((value) => value?.trim().toLocaleLowerCase('en') || '').filter(Boolean));
}

function overlapCount(left: Set<string>, right: Set<string>) {
  let count = 0;
  left.forEach((value) => { if (right.has(value)) count += 1; });
  return count;
}

function branchKey(value?: string | null) {
  return (value || '').trim().toLocaleLowerCase('en').replace(/[^a-z0-9]+/g, '');
}

/** Matching signals add rank weight; they never remove cross-discipline profiles. */
export function profileRecommendationScore(viewer: ProfileRecommendationSignals, candidate: ProfileRecommendationSignals) {
  const viewerSkills = normalizedSet(viewer.skills);
  const viewerInterests = normalizedSet(viewer.interests);
  const viewerCareerInterests = normalizedSet(viewer.careerInterests);
  const candidateSkills = normalizedSet(candidate.skills);
  const candidateInterests = normalizedSet(candidate.interests);
  const candidateCareerInterests = normalizedSet(candidate.careerInterests);
  const viewerBranch = branchKey(viewer.branch);
  const candidateBranch = branchKey(candidate.branch);
  const branchMatch = Boolean(viewerBranch && candidateBranch && viewerBranch === candidateBranch);

  return overlapCount(viewerSkills, candidateSkills) * 6 +
    overlapCount(viewerInterests, candidateInterests) * 5 +
    (overlapCount(viewerSkills, candidateInterests) + overlapCount(viewerInterests, candidateSkills)) * 2 +
    overlapCount(viewerCareerInterests, candidateCareerInterests) * 8 +
    overlapCount(viewerCareerInterests, candidateSkills) * 4 +
    overlapCount(viewerCareerInterests, candidateInterests) * 5 +
    (overlapCount(viewerSkills, candidateCareerInterests) + overlapCount(viewerInterests, candidateCareerInterests)) * 3 +
    (branchMatch ? 5 : 0);
}
