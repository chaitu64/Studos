import { v2InteractionRepository } from './v2InteractionRepository';

export type ContentSource = 'legacy' | 'v2';
export type RoutedContent = { source: ContentSource; id: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** V2 IDs only enter V2 RPCs; legacy routing is intentionally delegated to callers. */
export function interactionKey(content: RoutedContent, action: 'reaction' | 'bookmark') {
  if (!content.id || (content.source === 'v2' && !uuid.test(content.id))) throw new Error('Invalid content identity for interaction.');
  return `${content.source}:${content.id}:${action}`;
}

export const v2InteractionAdapter = {
  setReaction(content: RoutedContent, enabled: boolean) {
    if (content.source !== 'v2') throw new Error('Legacy records must use their existing legacy interaction service.');
    return v2InteractionRepository.setReaction(content.id, enabled);
  },
  setBookmark(content: RoutedContent, enabled: boolean) {
    if (content.source !== 'v2') throw new Error('Legacy records must use their existing legacy bookmark service.');
    return v2InteractionRepository.setBookmark(content.id, enabled);
  },
};
