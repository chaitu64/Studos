import { normalizeDriveUrl } from '../../shared/storage/driveUrl.mjs';

/** Build only fields accepted by studos_v2.create_content(resource). */
export function buildV2AcademicResourcePayload(input) {
  const title = String(input.title || '').trim();
  const subject = String(input.subject || '').trim();
  const resourceType = String(input.resourceType || '').trim();
  if (!title || title.length > 200) throw new Error('Enter a resource title (up to 200 characters).');
  if (!subject) throw new Error('Enter a subject.');
  if (!resourceType) throw new Error('Choose a resource category.');
  const drive = normalizeDriveUrl(String(input.driveUrl || ''));
  if (drive.kind !== 'file') throw new Error('Choose a Google Drive PDF file link, not a folder link.');
  if (input.studyYear != null && (!Number.isInteger(input.studyYear) || input.studyYear < 1 || input.studyYear > 20)) throw new Error('Study year must be a whole number between 1 and 20.');
  if (input.visibility === 'institution' && !input.institutionId) throw new Error('Institution-only resources require a verified institution selection.');
  return {
    title,
    description: String(input.description || '').trim(),
    visibility: input.visibility || 'public',
    details: {
      subject,
      resource_type: resourceType,
      external_url: drive.url,
      external_file_id: drive.id,
      semester: String(input.semester || '').trim() || null,
      study_year: input.studyYear ?? null,
      degree: String(input.degree || '').trim() || null,
      institution_id: input.institutionId || null,
      youtube_link: String(input.youtubeLink || '').trim() || null,
      chatgpt_link: String(input.chatgptLink || '').trim() || null,
    },
  };
}
