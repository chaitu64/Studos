type CreatedContentEvent = { id: string; kind: string };
const listeners = new Set<(event: CreatedContentEvent) => void>();

export function subscribeCreatedContent(listener: (event: CreatedContentEvent) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notifyCreatedContent(event: CreatedContentEvent) {
  for (const listener of [...listeners]) listener(event);
}
