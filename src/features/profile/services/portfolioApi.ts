import { requireSupabase } from '@/services/shared/supabase';
import { backendApiUrl } from '@/services/shared/backendApi';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

export type PortfolioDetails = { background: string | null; strengths: string[]; career_goals: string | null; career_interests: string[]; preferred_roles: string[]; cgpa: number | null; cgpa_scale: number; cgpa_public: boolean; education_notes: string | null };
export type FeaturedPortfolioProject = { id: string; source_type: string; github_repository_id?: number | null; github_repository_full_name?: string | null; title: string; summary: string | null; role_title: string | null; technologies: string[]; project_url: string | null; demo_url: string | null; visibility: string; position: number };
export type FeaturedProjectInput = { title: string; summary?: string; role_title?: string; technologies?: string[]; project_url?: string; demo_url?: string; visibility?: 'private' | 'public'; source_type?: 'manual' | 'github'; github_repository_id?: number; github_repository_full_name?: string };
type PortfolioResponse = { details: PortfolioDetails | null; projects: FeaturedPortfolioProject[] };

async function backendWrite<T>(path: string, method: 'PATCH' | 'POST', body: unknown): Promise<T> {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to save portfolio details.');
  const response = await fetch(backendApiUrl(`/api/v1${path}`), {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null) as { data?: T; error?: { message?: string } } | null;
  if (!response.ok || !result?.data) throw new Error(result?.error?.message || 'Portfolio details could not be saved.');
  return result.data;
}

function isTransientReadFailure(cause: unknown) {
  const error = cause as { code?: string; status?: number; message?: string } | null;
  return ['PGRST001', 'PGRST002', 'PGRST003', '08000', '08003', '08006', '57P01'].includes(error?.code || '')
    || [502, 503, 504].includes(error?.status || 0)
    || (cause instanceof TypeError && /fetch|network/i.test(cause.message));
}

export async function retryPortfolioRead<T>(operation: string, request: () => Promise<T>): Promise<T> {
  const delays = [200, 500];
  for (let attempt = 0; ; attempt += 1) {
    try { return await request(); }
    catch (cause) {
      if (attempt >= delays.length || !isTransientReadFailure(cause)) throw cause;
      if (__DEV__) console.warn('[Profile portfolio] retrying transient read', { operation, attempt: attempt + 1, code: (cause as { code?: string } | null)?.code });
      await new Promise(resolve => setTimeout(resolve, delays[attempt]));
    }
  }
}

async function assertOwner(ownerId: string) {
  const user = await retryPortfolioRead('session verification', async () => {
    const { data, error } = await requireSupabase().auth.getUser();
    if (error) throw error;
    return data.user;
  });
  if (!user || user.id !== ownerId) throw new Error('Your profile could not be verified.');
}

export async function readOwnerPortfolio(ownerId: string): Promise<PortfolioResponse> {
  await assertOwner(ownerId);
  const v2 = v2ReadRepository.schema();
  const [details, projects] = await Promise.all([
    retryPortfolioRead('portfolio details', async () => {
      const result = await v2.from('profile_portfolio_details').select('*').eq('user_id', ownerId).maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    }),
    retryPortfolioRead('featured projects', async () => {
      const result = await v2.from('profile_portfolio_projects').select('*').eq('user_id', ownerId).order('position', { ascending: true });
      if (result.error) throw result.error;
      return result.data || [];
    }),
  ]);
  return { details, projects };
}

export async function updateOwnerPortfolioDetails(ownerId: string, values: Partial<PortfolioDetails>): Promise<void> {
  await assertOwner(ownerId);
  await backendWrite<{ saved: boolean }>('/portfolio/details', 'PATCH', values);
}

export async function saveOwnerPortfolioBackgroundGoals(input: { background: string; strengths: string[]; careerGoals: string }): Promise<void> {
  const { error } = await v2ReadRepository.schema().rpc('save_portfolio_background_goals', {
    p_background: input.background,
    p_strengths: input.strengths,
    p_career_goals: input.careerGoals,
  });
  if (error) throw error;
}

export async function createOwnerPortfolioProject(ownerId: string, project: FeaturedProjectInput): Promise<void> {
  await assertOwner(ownerId);
  await backendWrite<{ saved: boolean }>('/portfolio/projects', 'POST', {
    ...project,
    source_type: project.source_type || 'manual',
    technologies: project.technologies || [],
  });
}

export async function updateOwnerPortfolioProject(ownerId: string, projectId: string, values: FeaturedProjectInput): Promise<void> {
  await assertOwner(ownerId);
  const { error } = await v2ReadRepository.schema().from('profile_portfolio_projects').update(values).eq('id', projectId).eq('user_id', ownerId).eq('source_type', 'manual');
  if (error) throw error;
}

export async function deleteOwnerPortfolioProject(ownerId: string, projectId: string): Promise<void> {
  await assertOwner(ownerId);
  const { error } = await v2ReadRepository.schema().from('profile_portfolio_projects').delete().eq('id', projectId).eq('user_id', ownerId).eq('source_type', 'manual');
  if (error) throw error;
}
