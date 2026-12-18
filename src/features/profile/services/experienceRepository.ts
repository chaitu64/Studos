import { requireSupabase } from '@/services/shared/supabase';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';
import type { ExperienceItem } from '@/features/profile/services/experienceApi';

function normalizeWorkCategory(value: string | null) {
  const category = (value || '').trim().toLowerCase();
  return ['internship', 'employment', 'leadership', 'volunteering'].includes(category) ? category : 'employment';
}

/** Owner reads use the authenticated V2 RLS policy directly. FastAPI remains
 * responsible for guarded writes, verification, and private attachment flows. */
export async function readOwnerExperiences(ownerId: string): Promise<ExperienceItem[]> {
  const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
  if (authError || !user || user.id !== ownerId) throw new Error('Sign in again to view your experience.');

  const db = v2ReadRepository.schema();
  const [currentResult, legacyResult] = await Promise.all([
    db.from('profile_experiences').select('*').eq('user_id', ownerId).is('removed_at', null).order('created_at', { ascending: false }),
    db.from('work_experience').select('*').eq('user_id', ownerId).is('removed_at', null).order('start_date', { ascending: false }),
  ]);
  if (currentResult.error) throw currentResult.error;

  const currentRows = currentResult.data || [];
  const linkedWorkIds = new Set(currentRows.map(row => row.source_work_experience_id).filter((id): id is string => Boolean(id)));
  const items: ExperienceItem[] = currentRows.map(row => ({
    id: row.id,
    category: row.category,
    title: row.title,
    organization: row.organization,
    role_title: row.role_title,
    description: row.description,
    start_date: row.start_date,
    end_date: row.end_date,
    credential_id: row.credential_id,
    credential_url: row.credential_url,
    visibility: row.visibility === 'private' ? 'private' : 'public',
    verification_status: row.verification_status === 'verified' ? 'verified' : 'self_reported',
    created_at: row.created_at,
    updated_at: row.updated_at,
    source_work_experience_id: row.source_work_experience_id,
    source_content_id: row.source_content_id,
    attachments: [],
  }));

  if (legacyResult.error) {
    if (__DEV__) console.warn('[Profile experience] legacy work records unavailable', { code: legacyResult.error.code });
  } else {
    for (const row of legacyResult.data || []) {
      if (linkedWorkIds.has(row.id)) continue;
      items.push({
        id: `legacy-work:${row.id}`,
        category: normalizeWorkCategory(row.experience_kind),
        title: row.role_title || row.organization || 'Experience',
        organization: row.organization,
        role_title: row.role_title,
        description: row.description,
        start_date: row.start_date,
        end_date: row.end_date,
        credential_id: null,
        credential_url: null,
        visibility: 'private',
        verification_status: 'self_reported',
        created_at: row.created_at,
        updated_at: row.updated_at,
        source_work_experience_id: row.id,
        source_content_id: null,
        attachments: [],
      });
    }
  }
  return items.sort((a, b) => Date.parse(b.start_date || b.created_at || '') - Date.parse(a.start_date || a.created_at || ''));
}
