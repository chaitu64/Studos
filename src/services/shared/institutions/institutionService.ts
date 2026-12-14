import { requireSupabase } from '../supabase';
import { v2ReadRepository } from '../../v2/core/v2ReadRepository';
import type { AcademicOption } from '../../../data/academicCatalog';

/** Search the AISHE institution directory in bounded, ordered pages. */
export async function searchInstitutions(query: string, offset = 0, limit = 30): Promise<AcademicOption[]> {
  const term = query.trim().replace(/[,%()]/g, ' ');
  if (term.length < 2) return [];
  requireSupabase();
  const db = v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>;
  const pattern = `%${term}%`;
  const pageSize = Math.max(20, Math.min(Math.floor(limit), 50));
  const { data, error } = await db.from('institutions').select('id,name,district,state,aishe_code')
    .ilike('name', pattern)
    .order('name').range(Math.max(0, offset), Math.max(0, offset) + pageSize - 1);
  if (error) {
    console.error('[STUDOS Academic] institution search failed', { operation: 'search', table: 'institutions', code: error.code || 'unknown', message: error.message || 'Unknown error' });
    throw error;
  }
  return (data || []).map((row: { id: string | number; name: string; state: string | null; district: string | null; aishe_code: string | null }) => ({ id: String(row.id), value: row.name, label: row.name, detail: [row.district, row.state].filter(Boolean).join(', '), keywords: [row.aishe_code].filter((code): code is string => Boolean(code)) }));
}
