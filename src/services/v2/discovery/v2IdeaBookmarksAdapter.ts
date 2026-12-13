import { v2InteractionRepository } from '../interactions/v2InteractionRepository';
import { v2ReadRepository } from '../core/v2ReadRepository';

async function requireIdea(id: string) {
  const { data, error } = await v2ReadRepository.schema().from('contents').select('id').eq('id', id).eq('content_type', 'idea').eq('status', 'published').is('deleted_at', null).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Canonical V2 idea unavailable.');
}

/** Legacy shape for callers; IDs are canonical studos_v2.contents IDs. */
export const studentIdeaBookmarksService = {
  async isSaved(ideaId: string): Promise<boolean> {
    return (await v2InteractionRepository.bookmarkState([ideaId])).has(ideaId);
  },
  async savedIds(ideaIds: string[]): Promise<{ ids: Set<string>; available: boolean }> {
    return { ids: await v2InteractionRepository.bookmarkState(ideaIds), available: true };
  },
  async allSavedIds(): Promise<string[]> {
    return (await v2InteractionRepository.savedContent(200)).filter((row) => row.kind === 'idea').map((row) => row.id);
  },
  async savedRows(): Promise<{ idea_id: string; created_at: string }[]> {
    return (await v2InteractionRepository.savedContent(200)).filter((row) => row.kind === 'idea').map((row) => ({ idea_id: row.id, created_at: row.createdAt }));
  },
  async toggle(ideaId: string): Promise<boolean> {
    await requireIdea(ideaId);
    const enabled = !(await this.isSaved(ideaId));
    return v2InteractionRepository.setBookmark(ideaId, enabled);
  },
};
