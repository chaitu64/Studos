export type SavedContentKind = 'idea' | 'post' | 'service' | 'resource' | 'problem' | 'help';
export type SavedContentChange = { kind: SavedContentKind; id: string; saved: boolean };
type Listener = (change: SavedContentChange) => void;

const listeners = new Set<Listener>();

export function subscribeSavedContentChanges(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notifySavedContentChanged(change: SavedContentChange) {
  for (const listener of [...listeners]) listener(change);
}
