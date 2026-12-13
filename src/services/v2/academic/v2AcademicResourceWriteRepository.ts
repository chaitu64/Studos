import type { Database } from '../../../../report/database.generated';
import { v2ContentWriteRepository, V2ContentDraft } from '../content/v2ContentWriteRepository';
import { requireV2WriteAuthority } from '../core/v2WriteAuthority';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2AcademicResourceRepository } from './v2AcademicResourceRepository';
import { normalizeDriveUrl } from '../../shared/storage/driveUrl';
import { requireSupabase } from '../../shared/supabase';
import { buildV2AcademicResourcePayload } from './v2AcademicResourcePayload.mjs';

type Visibility = Database['studos_v2']['Enums']['visibility_kind'];
type ResourceDetails = Database['studos_v2']['Functions']['create_content']['Args']['p_details'];
export type V2ResourceInput = {
  title: string;
  description?: string;
  subject: string;
  resourceType: string;
  semester?: string;
  studyYear?: number;
  degree?: string;
  institutionId?: string;
  driveUrl: string;
  youtubeLink?: string;
  chatgptLink?: string;
  visibility?: Visibility;
};

const drafts = new Map<string, { draft: V2ContentDraft; publishedId?: string; snapshot: string }>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const v2AcademicResourceWriteRepository = {
  async createResource(input: V2ResourceInput): Promise<string> {
    requireV2WriteAuthority('resource');
    const payload = buildV2AcademicResourcePayload(input);
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to submit a study resource.');
    const details: ResourceDetails = payload.details;
    const key = user.id;
    const snapshot = JSON.stringify({ ...input, ...payload, url: details.external_url });
    let state = drafts.get(key);
    if (state && state.snapshot !== snapshot) throw new Error('A resource submission is already pending for this account. Retry the same details or verify its status before starting another.');
    if (!state) { state = { draft: new V2ContentDraft(), snapshot }; drafts.set(key, state); }
    if (state.publishedId) {
      const existing = await v2AcademicResourceRepository.get(state.publishedId);
      if (existing) { drafts.delete(key); return state.publishedId; }
      throw new Error('The resource was published, but the server could not return its detail. Retry to verify this same resource; do not create another submission.');
    }
    const id = await state.draft.submit({
      kind: 'resource', title: payload.title, description: payload.description,
      visibility: payload.visibility, institutionId: input.institutionId || null,
      details,
    }, 'resource');
    state.publishedId = id;
    const confirmed = await v2AcademicResourceRepository.get(id);
    if (!confirmed) throw new Error('Publication was confirmed, but the V2 resource could not be reloaded. Retry to verify the existing resource.');
    drafts.delete(key);
    return id;
  },
  async publishResource(id: string) {
    return v2ContentWriteRepository.publishContent(id, 'resource');
  },
  async updateResource(id: string, input: V2ResourceInput) {
    requireV2WriteAuthority('resource');
    if (!UUID.test(id)) throw new Error('Invalid V2 academic resource ID.');
    const payload = buildV2AcademicResourcePayload(input);
    const current = await v2AcademicResourceRepository.get(id);
    if (!current) throw new Error('This V2 resource is unavailable or you do not have access.');
    const expectedDrive = normalizeDriveUrl(input.driveUrl);
    if (current.detail.subject !== input.subject.trim() || current.detail.resource_type !== input.resourceType.trim() || current.detail.external_url !== expectedDrive.url || current.detail.semester !== (input.semester?.trim() || null) || current.detail.study_year !== (input.studyYear ?? null) || current.detail.degree !== (input.degree?.trim() || null) || current.detail.institution_id !== (input.institutionId || null) || current.detail.youtube_link !== (input.youtubeLink?.trim() || null) || current.detail.chatgpt_link !== (input.chatgptLink?.trim() || null) || current.content.visibility !== (input.visibility || 'public')) {
      throw new Error('The deployed V2 contract has no approved resource-details update operation. Academic metadata, links, and visibility were not changed.');
    }
    const result = await v2ContentWriteRepository.editContent(id, payload.title, payload.description || current.content.description || '', undefined, 'resource');
    if (result !== id) throw new Error('The database did not confirm this V2 resource update.');
    return id;
  },
  async removeResource(id: string) {
    const removedId = await v2ContentWriteRepository.removeContent(id, 'resource');
    if (removedId !== id) throw new Error('The database did not confirm removing this V2 resource.');
    if (await v2AcademicResourceRepository.get(id)) throw new Error('The V2 resource still appears after the removal request. Refresh before retrying.');
    return removedId;
  },
  async attachResourceFile(_id: string, _file: unknown): Promise<never> {
    throw new Error('Direct student PDF uploads are unavailable: no authorized V2 student-upload bucket workflow is configured. Submit an approved HTTPS resource link instead.');
  },
  async attachResourceLink(id: string, url: string, name?: string) {
    requireV2WriteAuthority('resource');
    if (!UUID.test(id)) throw new Error('Invalid V2 academic resource ID.');
    const safeUrl = normalizeDriveUrl(url).url;
    return v2ContentWriteRepository.addExternalAttachment(id, safeUrl, name, 'resource');
  },
  async setBookmark(id: string, enabled: boolean) {
    requireV2WriteAuthority('interaction');
    if (!UUID.test(id)) throw new Error('Invalid V2 academic resource ID.');
    const { data, error } = await v2ReadRepository.schema().rpc('set_bookmark', { p_content_id: id, p_enabled: enabled });
    if (error) throw error;
    if (data !== enabled) throw new Error('The database did not confirm the resource bookmark change.');
  },
};
