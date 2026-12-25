import { requireSupabase } from '@/services/shared/supabase';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

export type GitHubRepository = {
  id: number | null;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  stars: number;
  forks: number;
  updated_at: string | null;
  fork: boolean;
};

export type GitHubSnapshot = {
  username: string | null;
  analytics: { public_repos: number; followers: number; stars: number; forks: number; languages: Record<string, number> } | null;
  repositories: GitHubRepository[];
  fetched_at: string | null;
  published: boolean;
};

const pendingReads = new Map<string, Promise<GitHubSnapshot | null>>();

export const githubPortfolioRepository = {
  async snapshot(userId: string, refresh = false): Promise<GitHubSnapshot | null> {
    if (!refresh) {
      const current = pendingReads.get(userId);
      if (current) return current;
    }
    const request = (async () => {
      const db = v2ReadRepository.schema() as any;
      const { data, error } = await db.rpc('github_snapshot', { p_user_id: userId });
      if (error) throw error;
      const value = Array.isArray(data) ? data[0] : data;
      if (!value || typeof value !== 'object') return null;
      const raw = value as Partial<GitHubSnapshot>;
      const repositories = Array.isArray(raw.repositories) ? raw.repositories.map((repo) => {
        const row = repo as GitHubRepository & { primary_language?: string | null };
        return { ...row, language: row.language ?? row.primary_language ?? null, updated_at: row.updated_at ?? null, fork: row.fork === true };
      }) : [];
      return { ...raw, repositories } as GitHubSnapshot;
    })();
    pendingReads.set(userId, request);
    try { return await request; }
    finally { if (pendingReads.get(userId) === request) pendingReads.delete(userId); }
  },

  async sync(): Promise<{ status: string; retry_at?: string | null }> {
    const { data, error } = await requireSupabase().functions.invoke('github-sync', { body: {} });
    if (error) throw error;
    const payload = data && typeof data === 'object' ? data as { status?: unknown; retry_at?: unknown; data?: { status?: unknown; retry_at?: unknown } } : {};
    const result = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    return { status: typeof result.status === 'string' ? result.status : 'unavailable', retry_at: typeof result.retry_at === 'string' ? result.retry_at : null };
  },

  async publish(published: boolean): Promise<void> {
    const db = v2ReadRepository.schema() as any;
    const { error } = await db.rpc('github_publish', { p_published: published });
    if (error) throw error;
  },
};
