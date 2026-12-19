export type ConnectViewerProfile = {
  skills?: string[];
  interests?: string[];
  shortBio?: string;
  goals?: string;
};

export type ConnectCandidateSignals = {
  skills?: string[];
  interests?: string[];
  tags?: string[];
  roles?: string[];
  text?: (string | null | undefined)[];
};

const stopWords = new Set([
  'about', 'after', 'also', 'because', 'from', 'have', 'into', 'more', 'over',
  'that', 'their', 'this', 'with', 'your',
]);

function normalizedSet(values: (string | null | undefined)[] = []) {
  return new Set(values.map((value) => value?.trim().toLocaleLowerCase('en') || '').filter(Boolean));
}

function wordSet(values: (string | null | undefined)[] = []) {
  return new Set(values.flatMap((value) => value?.toLocaleLowerCase('en').match(/[a-z0-9+#.]+/g) || [])
    .filter((word) => word.length > 3 && !stopWords.has(word)));
}

function overlapCount(left: Set<string>, right: Set<string>) {
  let count = 0;
  left.forEach((value) => { if (right.has(value)) count += 1; });
  return count;
}

function relevanceScore(viewer: ConnectViewerProfile, candidate: ConnectCandidateSignals) {
  const viewerSkills = normalizedSet(viewer.skills);
  const viewerInterests = normalizedSet(viewer.interests);
  const candidateSkills = normalizedSet(candidate.skills);
  const candidateInterests = normalizedSet(candidate.interests);
  const candidateTags = normalizedSet(candidate.tags);
  const candidateRoles = normalizedSet(candidate.roles);
  const viewerWords = wordSet([...(viewer.skills || []), ...(viewer.interests || []), viewer.shortBio, viewer.goals]);
  const candidateWords = wordSet(candidate.text);

  return overlapCount(viewerSkills, candidateSkills) * 6 +
    overlapCount(viewerInterests, candidateInterests) * 5 +
    (overlapCount(viewerSkills, candidateInterests) + overlapCount(viewerInterests, candidateSkills)) * 2 +
    overlapCount(viewerInterests, candidateTags) * 4 +
    overlapCount(viewerSkills, candidateTags) * 2 +
    overlapCount(viewerInterests, candidateRoles) * 3 +
    overlapCount(viewerSkills, candidateRoles) * 2 +
    Math.min(12, overlapCount(viewerWords, candidateWords));
}

export function rankByProfile<T>(
  items: T[],
  viewer: ConnectViewerProfile,
  getSignals: (item: T) => ConnectCandidateSignals,
): T[] {
  return items.map((item, index) => ({ item, index, score: relevanceScore(viewer, getSignals(item)) }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map(({ item }) => item);
}
