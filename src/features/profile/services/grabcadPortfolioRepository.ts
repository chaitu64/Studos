import type { Json } from '@/types/v2Database.generated';
import { requireSupabase } from '@/services/shared/supabase';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

export type GrabCadProject = {
  id: string;
  title: string;
  description: string;
  cad_software: string;
  category: string;
  preview_image_url: string | null;
  project_url: string;
  likes: number | null;
  downloads: number | null;
  position: number;
};

export type GrabCadSnapshot = {
  username: string;
  profile_url: string;
  analytics: Record<string, unknown>;
  projects: GrabCadProject[];
  fetched_at: string | null;
  published: boolean;
  source: 'student_submitted' | string;
};

export type GrabCadPortfolioDraft = Pick<GrabCadSnapshot, 'username' | 'profile_url' | 'projects'>;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

function normalizeProject(value: unknown, index: number): GrabCadProject | null {
  const row = asRecord(value);
  if (!row) return null;
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  const projectUrl = typeof row.project_url === 'string' ? row.project_url.trim() : '';
  if (!title || !projectUrl) return null;
  const numeric = (input: unknown) => typeof input === 'number' && Number.isFinite(input) && input >= 0 ? Math.floor(input) : null;
  return {
    id: typeof row.id === 'string' && row.id ? row.id : `project-${index + 1}`,
    title,
    description: typeof row.description === 'string' ? row.description : '',
    cad_software: typeof row.cad_software === 'string' ? row.cad_software : '',
    category: typeof row.category === 'string' ? row.category : '',
    preview_image_url: typeof row.preview_image_url === 'string' && row.preview_image_url ? row.preview_image_url : null,
    project_url: projectUrl,
    likes: numeric(row.likes),
    downloads: numeric(row.downloads),
    position: typeof row.position === 'number' ? row.position : index,
  };
}

function normalizeSnapshot(value: Json): GrabCadSnapshot | null {
  const row = asRecord(value);
  if (!row || typeof row.username !== 'string' || typeof row.profile_url !== 'string') return null;
  return {
    username: row.username,
    profile_url: row.profile_url,
    analytics: asRecord(row.analytics) || {},
    projects: Array.isArray(row.projects) ? row.projects.map(normalizeProject).filter((project): project is GrabCadProject => Boolean(project)) : [],
    fetched_at: typeof row.fetched_at === 'string' ? row.fetched_at : null,
    published: row.published === true,
    source: typeof row.source === 'string' ? row.source : 'student_submitted',
  };
}

function safeError(error: { code?: string; message?: string } | null) {
  if (error?.code === '42501' || error?.code === 'PGRST301') return new Error('Only the profile owner can update this GrabCAD portfolio.');
  return new Error('GrabCAD portfolio data could not be saved. Please try again.');
}

export const grabcadPortfolioRepository = {
  async snapshot(profileUserId: string): Promise<GrabCadSnapshot | null> {
    const { data, error } = await v2ReadRepository.schema().rpc('grabcad_snapshot', { p_user_id: profileUserId });
    if (error) throw error;
    return normalizeSnapshot(data);
  },

  async save(ownerId: string, draft: GrabCadPortfolioDraft, published: boolean): Promise<void> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw new Error('Your session could not be verified. Please sign in again.');
    if (!user || user.id !== ownerId) throw new Error('Only the profile owner can update this GrabCAD portfolio.');
    const projects = draft.projects.map((project, index) => ({ ...project, position: index }));
    const likes = projects.reduce((total, project) => total + (project.likes || 0), 0);
    const downloads = projects.reduce((total, project) => total + (project.downloads || 0), 0);
    const analytics = { project_count: projects.length, student_provided: true, total_likes: likes, total_downloads: downloads };
    const { error } = await v2ReadRepository.schema().from('grabcad_portfolio_cache').upsert({
      user_id: ownerId,
      grabcad_username: draft.username.trim(),
      profile_url: draft.profile_url.trim(),
      analytics: analytics as Json,
      projects: projects as unknown as Json,
      published,
      fetched_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) throw safeError(error);
  },

  async publish(published: boolean): Promise<void> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError || !user) throw new Error('Sign in to change GrabCAD visibility.');
    const { error } = await v2ReadRepository.schema().rpc('grabcad_publish', { p_published: published });
    if (error) throw safeError(error);
  },
};
