import { requireSupabase } from '../supabase';

export type GitHubRepository = {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  stargazers_count: number | null;
  forks_count: number | null;
  updated_at: string;
  homepage: string | null;
  additional_languages?: string[];
  personal_commits?: number | null;
  archived?: boolean;
  pushed_at?: string | null;
};

export function githubUsernameFromUrl(value?: string | null): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['github.com', 'www.github.com'].includes(url.hostname.toLowerCase()) || url.protocol !== 'https:') return null;
    const username = url.pathname.split('/').filter(Boolean)[0] || '';
    return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(username) ? username : null;
  } catch { return null; }
}

export async function fetchPublicRepositories(username: string, page = 1, signal?: AbortSignal) {
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(username)) throw new Error('This GitHub profile URL is not valid.');
  const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&direction=desc&per_page=20&page=${Math.max(1, page)}`, {
    headers: { Accept: 'application/vnd.github+json' }, signal,
  });
  if (response.status === 404) throw new Error('This GitHub profile could not be found.');
  if (response.status === 403 || response.status === 429) throw new Error('GitHub is temporarily limiting repository requests. Try again later.');
  if (!response.ok) throw new Error('GitHub repositories could not be loaded. Try again.');
  const rows = await response.json() as GitHubRepository[];
  const hasMore = /rel="next"/.test(response.headers.get('Link') || '') || rows.length === 20;
  return { repositories: rows, hasMore };
}
export async function listFeaturedRepositories() {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) return [] as number[];
  const { data, error } = await db.from('profile_featured_repositories').select('repository_id').eq('user_id', user.id).order('position', { ascending: true });
  if (error) throw error;
  return (data || []).map((row: { repository_id: number }) => Number(row.repository_id));
}

export async function setRepositoryFeatured(repository: GitHubRepository, featured: boolean, position = 0) {
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to feature repositories.');
  if (featured) {
    const { error } = await db.from('profile_featured_repositories').upsert({ user_id: user.id, repository_id: repository.id, repository_full_name: repository.full_name, position }, { onConflict: 'user_id,repository_id' });
    if (error) throw error;
  } else {
    const { error } = await db.from('profile_featured_repositories').delete().eq('user_id', user.id).eq('repository_id', repository.id);
    if (error) throw error;
  }
}
