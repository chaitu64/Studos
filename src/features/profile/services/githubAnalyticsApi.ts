import { requireSupabase } from '@/services/shared/supabase';
import { backendBaseUrl } from '@/services/shared/backendConfig';
import type { CachedGitHubAnalytics, PublicGitHubAnalytics } from '../types/githubAnalytics';

type Envelope<T> = { data: T; meta: { request_id: string } };

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to view GitHub analytics.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  const externalSignal = init.signal;
  const abort = () => controller.abort();
  externalSignal?.addEventListener('abort', abort, { once: true });
  if (externalSignal?.aborted) controller.abort();
  try {
    const response = await fetch(`${backendBaseUrl()}/api/v1${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${data.session.access_token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
    const body = await response.json().catch(() => null) as (Envelope<T> | { error?: { message?: string } }) | null;
    if (!response.ok) {
      const message = body && 'error' in body ? body.error?.message : undefined;
      throw new Error(message || 'GitHub analytics are temporarily unavailable.');
    }
    if (!body || !('data' in body)) throw new Error('The analytics service returned an invalid response.');
    return body.data;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abort);
  }
}

export const githubAnalyticsApi = {
  own: () => request<CachedGitHubAnalytics>('/github/analytics'),
  analyze: (signal?: AbortSignal) => request<CachedGitHubAnalytics>('/github/analyze', { method: 'POST', signal }),
  public: (profileUserId: string, signal?: AbortSignal) => request<PublicGitHubAnalytics>(`/profiles/${encodeURIComponent(profileUserId)}/github/analytics`, { signal }),
  refresh: () => request<CachedGitHubAnalytics>('/github/analyze', { method: 'POST' }),
  publish: (published: boolean) => request<CachedGitHubAnalytics>('/github/analytics/publication', { method: 'PUT', body: JSON.stringify({ published }) }),
  disconnect: () => request<{ disconnected: boolean }>('/github/analytics', { method: 'DELETE' }),
};
