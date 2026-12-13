import type { StudyResource } from '../../../types/index';
import type { V2AcademicResourceRow } from './v2AcademicResourceRepository';

/** Read-only adapter. The V2 content UUID remains the Study Hub resource ID. */
export function toV2AcademicResource(row: V2AcademicResourceRow): StudyResource {
  const attachment = row.attachments.find((item) => item.external_url) || row.attachments[0];
  const url = row.detail.external_url || attachment?.external_url || undefined;
  const institution = row.institution?.name || row.detail.legacy_college || undefined;
  return {
    id: row.content.id,
    source: 'v2',
    visibility: row.content.visibility === 'private' ? 'private' : 'public',
    type: row.detail.resource_type,
    title: row.content.title,
    subject: row.detail.subject || '',
    college: institution,
    degree: row.detail.degree || undefined,
    studyYear: row.detail.study_year == null ? undefined : String(row.detail.study_year),
    semester: row.detail.semester || undefined,
    fileName: attachment?.file_name || row.content.title,
    pdfUrl: url,
    youtubeLink: row.detail.youtube_link || undefined,
    chatgptLink: row.detail.chatgpt_link || undefined,
    driveFileId: row.detail.external_file_id || undefined,
    createdAt: row.content.created_at,
    uploadedAt: row.content.published_at || row.content.created_at,
    isBookmarked: row.bookmarked,
    resourceKind: 'pdf',
    fileType: 'application/pdf',
    thumbnailStatus: 'failed',
    pageCount: 0,
    description: row.content.description,
    topics: [],
    uploader: { id: row.content.author_id, name: 'STUDOS member', avatar: '', college: institution },
  };
}
