import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';
import type { Database } from '../../../types/v2Database.generated';
import { requireV2WriteAuthority, type V2WriteDomain } from '../core/v2WriteAuthority';
import type { ImagePickerAsset } from 'expo-image-picker';
import { uploadContentPhotos, validateContentPhotos } from './contentMediaService';

type Kind = Database['studos_v2']['Enums']['content_kind'];
type Visibility = Database['studos_v2']['Enums']['visibility_kind'];
type Details = Database['studos_v2']['Functions']['create_content']['Args']['p_details'];

export type V2CreateInput = {
  kind: Kind;
  title: string;
  description: string;
  visibility: Visibility;
  institutionId?: string | null;
  details?: Details;
  options?: string[];
  tags?: string[];
  skills?: string[];
  skillRelationship?: 'required' | 'used' | 'offered' | 'learning';
  links?: string[];
  /** Existing V2 category UUID applied to the draft through edit_content. */
  categoryId?: string;
  /** Local photos selected in the composer; uploaded after the draft exists. */
  mediaAssets?: ImagePickerAsset[];
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAccount(domain: V2WriteDomain = 'content') {
  requireV2WriteAuthority(domain);
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Sign in to publish content.');
  return user.id;
}

async function requireScopedContent(id: string, domain: V2WriteDomain) {
  if (domain !== 'team_opening') return;
  const { data, error } = await v2ReadRepository.schema().from('contents').select('id')
    .eq('id', id).eq('content_type', 'team_opening').is('deleted_at', null).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This approval only permits V2 teammate roles.');
}

function safeDiagnosticMessage(message: string) {
  return message
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .slice(0, 180);
}

function logContentRemovalFailure(operation: string, cause: unknown, status?: number) {
  if (!__DEV__) return;
  const error = cause && typeof cause === 'object'
    ? cause as { code?: string; message?: string; status?: number }
    : {};
  console.warn('[V2 content removal] Request failed.', {
    operation,
    code: error.code || 'unknown',
    status: status ?? error.status ?? null,
    message: safeDiagnosticMessage(error.message || (cause instanceof Error ? cause.message : 'Unknown error')),
  });
}

export const v2ContentWriteRepository = {
  async createContent(input: V2CreateInput, domain: V2WriteDomain = 'content'): Promise<string> {
    await requireAccount(domain);
    if (domain === 'team_opening' && input.kind !== 'team_opening') throw new Error('The teammate role approval cannot publish other content types.');
    if (!input.title.trim() || (input.kind !== 'resource' && !input.description.trim())) throw new Error('Add a title and description.');
    if (input.visibility === 'institution' && !input.institutionId) throw new Error('Choose a verified institution.');
    const { data, error } = await v2ReadRepository.schema().rpc('create_content', {
      p_kind: input.kind,
      p_title: input.title.trim(),
      p_description: input.description.trim(),
      p_visibility: input.visibility,
      p_institution_id: input.institutionId || undefined,
      p_details: input.details || {},
      p_options: input.options,
    });
    if (error) throw error;
    if (!data || !uuid.test(data)) throw new Error('The database did not return a valid draft ID.');
    if (__DEV__) console.info('[V2 create]', { readSource: 'v2', writeSource: 'v2', schema: 'studos_v2', rpc: 'create_content', contentId: data, legacyWriteAttempts: 0 });
    return data;
  },
  async setContentMetadata(id: string, tags: string[], skills: string[], relationship: V2CreateInput['skillRelationship'] = 'used', domain: V2WriteDomain = 'content') {
    await requireAccount(domain);
    if (!uuid.test(id)) throw new Error('Invalid V2 content ID.');
    await requireScopedContent(id, domain);
    const { error } = await v2ReadRepository.schema().rpc('set_content_metadata', {
      p_id: id, p_tags: tags, p_skills: skills, p_relationship: relationship,
    });
    if (error) throw error;
  },
  async addExternalAttachment(id: string, url: string, name?: string, domain: V2WriteDomain = 'content') {
    await requireAccount(domain);
    if (!uuid.test(id) || !/^https:\/\/[^\s]+$/i.test(url)) throw new Error('Use a valid HTTPS attachment URL.');
    await requireScopedContent(id, domain);
    const { data, error } = await v2ReadRepository.schema().rpc('add_external_attachment', { p_id: id, p_url: url, p_name: name });
    if (error) throw error;
    return data;
  },
  async externalAttachmentUrls(id: string, domain: V2WriteDomain = 'content'): Promise<Set<string>> {
    await requireAccount(domain);
    if (!uuid.test(id)) throw new Error('Invalid V2 content ID.');
    await requireScopedContent(id, domain);
    const { data, error } = await v2ReadRepository.schema().from('attachments')
      .select('external_url').eq('content_id', id).not('external_url', 'is', null);
    if (error) throw error;
    return new Set((data || []).map((row) => row.external_url).filter((url): url is string => Boolean(url)));
  },
  async publishContent(id: string, domain: V2WriteDomain = 'content') {
    await requireAccount(domain);
    if (!uuid.test(id)) throw new Error('Invalid V2 content ID.');
    await requireScopedContent(id, domain);
    const { data, error } = await v2ReadRepository.schema().rpc('publish_content', { p_id: id });
    if (error) throw error;
    if (data !== id) throw new Error('Publication was not confirmed by the database.');
    if (__DEV__) console.info('[V2 publish]', { schema: 'studos_v2', contentId: id, result: 'published' });
    return data;
  },
  async editContent(id: string, title: string, description: string, categoryId?: string, domain: V2WriteDomain = 'content') {
    await requireAccount(domain);
    if (!uuid.test(id)) throw new Error('Invalid V2 content ID.');
    await requireScopedContent(id, domain);
    const { data, error } = await v2ReadRepository.schema().rpc('edit_content', {
      p_id: id, p_title: title.trim(), p_description: description.trim(), p_category_id: categoryId,
    });
    if (error) throw error;
    return data;
  },
  async removeContent(id: string, domain: V2WriteDomain = 'content') {
    await requireAccount(domain);
    if (!uuid.test(id)) throw new Error('Invalid V2 content ID.');
    await requireScopedContent(id, domain);
    const { data, error, status } = await v2ReadRepository.schema().rpc('remove_content', { p_id: id });
    if (error) { logContentRemovalFailure('remove_content', error, status); throw error; }
    if (data !== id) throw new Error('The database did not confirm content removal.');
    return data;
  },
  /** Move supported owner content into the existing recoverable lifecycle. */
  async trashContent(id: string, domain: V2WriteDomain = 'content') {
    await requireAccount(domain);
    if (!uuid.test(id)) throw new Error('Invalid V2 content ID.');
    await requireScopedContent(id, domain);
    const { data: ownedContent, error: lookupError, status: lookupStatus } = await v2ReadRepository.schema()
      .from('my_content').select('content_type').eq('id', id).maybeSingle();
    if (lookupError) { logContentRemovalFailure('owner_content_lookup', lookupError, lookupStatus); throw lookupError; }
    if (!ownedContent) throw new Error('Content unavailable or not owned by this account.');

    if (['story', 'achievement', 'project', 'idea', 'resource'].includes(ownedContent.content_type || '')) {
      const { data, error, status } = await v2ReadRepository.schema().rpc('change_own_content_state', {
        p_content_id: id,
        p_action: 'trash',
      });
      if (error) { logContentRemovalFailure('change_own_content_state', error, status); throw error; }
      if (data !== id) throw new Error('The database did not confirm the post was moved to Recently Deleted.');
      return { id, recoverable: true };
    }

    await this.removeContent(id, domain);
    return { id, recoverable: false };
  },
};

export class V2ContentDraft {
  private id: string | null = null;
  private accountId: string | null = null;
  private pending: Promise<string> | null = null;
  private snapshot: string | null = null;
  private attachmentIndex = 0;
  private uploadedPhotoKeys = new Set<string>();

  /** True once create_content has returned a draft ID for safe retry. */
  get hasDraft() { return this.id !== null; }

  async submit(input: V2CreateInput, domain: V2WriteDomain = 'content', verifyPublished?: (id: string) => Promise<void>, beforePublish?: (id: string) => Promise<void>): Promise<string> {
    if (this.pending) return this.pending;
    const work = (async () => {
      const account = await requireAccount(domain);
      if (this.accountId && this.accountId !== account) this.reset();
      this.accountId = account;
      const { mediaAssets, ...persistedInput } = input;
      const snapshot = JSON.stringify(persistedInput);
      if (this.id && this.snapshot !== snapshot) throw new Error('A draft was already saved. Retry with the same details to publish it.');
      if (!this.id) {
        if (mediaAssets?.length) await validateContentPhotos(mediaAssets);
        this.id = await v2ContentWriteRepository.createContent(input, domain);
        this.snapshot = snapshot;
      }
      const id = this.id;
      if (input.categoryId) {
        await v2ContentWriteRepository.editContent(id, input.title, input.description, input.categoryId, domain);
      }
      if (input.tags?.length || input.skills?.length) {
        await v2ContentWriteRepository.setContentMetadata(id, input.tags || [], input.skills || [], input.skillRelationship, domain);
      }
      // The existing RPC registers external attachments. Other link types require
      // an explicit write contract and remain in the draft form for now.
      const links = input.links || [];
      const savedUrls = links.length ? await v2ContentWriteRepository.externalAttachmentUrls(id, domain) : new Set<string>();
      while (this.attachmentIndex < links.length) {
        const link = links[this.attachmentIndex];
        if (!savedUrls.has(link)) {
          await v2ContentWriteRepository.addExternalAttachment(id, link, undefined, domain);
          savedUrls.add(link);
        }
        this.attachmentIndex += 1;
      }
      if (mediaAssets?.length) await uploadContentPhotos(id, mediaAssets, this.uploadedPhotoKeys);
      if (beforePublish) await beforePublish(id);
      await v2ContentWriteRepository.publishContent(id, domain);
      if (verifyPublished) await verifyPublished(id);
      this.reset();
      return id;
    })();
    this.pending = work;
    try { return await work; }
    finally { this.pending = null; }
  }

  reset() { this.id = null; this.accountId = null; this.snapshot = null; this.attachmentIndex = 0; this.uploadedPhotoKeys.clear(); }
}
