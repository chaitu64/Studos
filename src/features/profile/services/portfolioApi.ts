import { requireSupabase } from '@/services/shared/supabase';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

export type PortfolioDetails = { background: string | null; strengths: string[]; career_goals: string | null; career_interests: string[]; preferred_roles: string[]; cgpa: number | null; cgpa_scale: number; cgpa_public: boolean; education_notes: string | null };
export type FeaturedPortfolioProject = { id: string; source_type: string; title: string; summary: string | null; role_title: string | null; technologies: string[]; project_url: string | null; demo_url: string | null; visibility: string; position: number };
export type FeaturedProjectInput = { title: string; summary?: string; role_title?: string; technologies?: string[]; project_url?: string; demo_url?: string; visibility?: 'private' | 'public' };
type PortfolioResponse = { details: PortfolioDetails | null; projects: FeaturedPortfolioProject[] };

async function assertOwner(ownerId: string) {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user || user.id !== ownerId) throw new Error('Your profile could not be verified.');
}

export async function readOwnerPortfolio(ownerId: string): Promise<PortfolioResponse> {
  await assertOwner(ownerId);
  const v2 = v2ReadRepository.schema();
  const [details, projects] = await Promise.all([
    v2.from('profile_portfolio_details').select('*').eq('user_id', ownerId).maybeSingle(),
    v2.from('profile_portfolio_projects').select('*').eq('user_id', ownerId).order('position', { ascending: true }),
  ]);
  if (details.error) throw details.error;
  if (projects.error) throw projects.error;
  return { details: details.data, projects: projects.data || [] };
}

export async function updateOwnerPortfolioDetails(ownerId: string, values: Partial<PortfolioDetails>): Promise<void> {
  await assertOwner(ownerId);
  const db = v2ReadRepository.schema();
  const current = await db.from('profile_portfolio_details').select('*').eq('user_id', ownerId).maybeSingle();
  if (current.error) throw current.error;
  const row = {
    user_id: ownerId,
    background: null,
    strengths: [],
    career_goals: null,
    career_interests: [],
    preferred_roles: [],
    cgpa: null,
    cgpa_scale: 10,
    cgpa_public: false,
    education_notes: null,
    ...current.data,
    ...values,
    updated_at: new Date().toISOString(),
  };
  row.strengths = values.strengths ?? current.data?.strengths ?? [];
  row.career_interests = values.career_interests ?? current.data?.career_interests ?? [];
  row.preferred_roles = values.preferred_roles ?? current.data?.preferred_roles ?? [];
  row.cgpa_scale = values.cgpa_scale ?? current.data?.cgpa_scale ?? 10;
  const result = await db.from('profile_portfolio_details').upsert(row, { onConflict: 'user_id' });
  if (result.error) throw result.error;
}

export async function createOwnerPortfolioProject(ownerId: string, project: FeaturedProjectInput): Promise<void> {
  await assertOwner(ownerId);
  const db = v2ReadRepository.schema();
  const { data: current, error } = await db.from('profile_portfolio_projects').select('position').eq('user_id', ownerId).order('position', { ascending: true });
  if (error) throw error;
  const occupied = new Set((current || []).map(row => row.position));
  const position = [1, 2, 3].find(value => !occupied.has(value));
  if (!position) throw new Error('Your portfolio already has three featured projects.');
  const result = await db.from('profile_portfolio_projects').insert({ ...project, user_id: ownerId, source_type: 'manual', technologies: project.technologies || [], position });
  if (result.error) throw result.error;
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
