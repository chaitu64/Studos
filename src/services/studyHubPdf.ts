import type { StudyResource, StudyResourceType } from '../types/index';
import { normalizeDriveUrl } from './shared/storage/driveUrl';

type StudyHubPdfFilters = {
  search?: string;
  studyYear?: number;
  semester?: string;
  subject?: string;
  category?: string;
  college?: string;
  degree?: string;
  /** Auth UUID owner filter; study_resources.user_id is Auth-owned after migration 013. */
  ownerId?: string;
  offset?: number;
  limit?: number;
};

export type StudyHubPdfRow = {
  id: string;
  visibility?: 'public' | 'private';
  user_id: string;
  title: string;
  category: string;
  subject: string;
  college: string | null;
  degree: string | null;
  study_year: number | null;
  semester: string | null;
  drive_url: string;
  drive_file_id: string;
  youtube_link: string | null;
  chatgpt_link: string | null;
  created_at: string;
};

function isIndividualStudyPdf(row: StudyHubPdfRow): boolean {
  if (!row.id || !row.title?.trim() || !row.subject?.trim() || !row.drive_file_id?.trim() || !row.drive_url?.trim()) return false;
  try { const drive = normalizeDriveUrl(row.drive_url); return drive.kind === 'file' && drive.id === row.drive_file_id; }
  catch { return false; }
}

export function dedupeStudyPdfs(rows: StudyHubPdfRow[]): StudyHubPdfRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (!isIndividualStudyPdf(row) || seen.has(row.drive_file_id)) return false;
    seen.add(row.drive_file_id);
    return true;
  });
}

export function toStudyHubPdfResource(row: StudyHubPdfRow): StudyResource {
  return {
    id: row.id,
    visibility: row.visibility === 'private' ? 'private' : 'public',
    type: row.category as StudyResourceType,
    title: row.title,
    subject: row.subject,
    college: row.college || undefined,
    degree: row.degree || undefined,
    studyYear: row.study_year == null ? undefined : String(row.study_year),
    semester: row.semester || undefined,
    pdfUrl: row.drive_url,
    fileName: row.title,
    youtubeLink: row.youtube_link || undefined,
    chatgptLink: row.chatgpt_link || undefined,
    driveFileId: row.drive_file_id,
    createdAt: row.created_at,
    uploadedAt: row.created_at,
    isBookmarked: false,
    resourceKind: 'pdf',
    fileType: 'application/pdf',
    thumbnailStatus: 'failed',
    pageCount: 0,
    description: '',
    topics: [],
    uploader: { id: row.user_id, name: 'STUDOS member', avatar: '', college: row.college || undefined },
  };
}

export function buildStudyHubPdfQuery(db: any, filters: StudyHubPdfFilters = {}) {
  const offset = Math.max(0, filters.offset || 0);
  const limit = Math.min(Math.max(filters.limit || 24, 1), 50);
  const columns = 'id,user_id,title,category,subject,college,degree,study_year,semester,drive_url,drive_file_id,youtube_link,chatgpt_link,visibility,created_at';
  let query = db.from('study_resources').select(columns, { count: 'exact' })
    .order('created_at', { ascending: false }).range(offset, offset + limit - 1);
  if (!filters.ownerId) query = query.eq('visibility', 'public');
  if (filters.studyYear) query = query.eq('study_year', filters.studyYear);
  if (filters.semester?.trim()) query = query.ilike('semester', `%${filters.semester.trim()}%`);
  if (filters.subject?.trim()) query = query.ilike('subject', `%${filters.subject.trim()}%`);
  if (filters.college?.trim()) query = query.ilike('college', `%${filters.college.trim()}%`);
  if (filters.degree?.trim()) query = query.ilike('degree', `%${filters.degree.trim()}%`);
  if (filters.category && filters.category !== 'all') query = query.eq('category', filters.category);
  if (filters.ownerId) query = query.eq('user_id', filters.ownerId);
  // PostgREST .or() accepts filter grammar. Keep user input to Unicode words
  // and hyphens, then add server-generated wildcards between words so labels
  // such as "Important Questions" also match the stored important_questions.
  const tokens = filters.search?.normalize('NFKC').trim().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean) || [];
  if (tokens.length) {
    const pattern = `%${tokens.join('%')}%`;
    query = query.or(`title.ilike.${pattern},subject.ilike.${pattern},category.ilike.${pattern},college.ilike.${pattern},degree.ilike.${pattern}`);
  }
  return query;
}
