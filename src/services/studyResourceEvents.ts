type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeStudyResourceChanges(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notifyStudyResourceChanged() {
  for (const listener of [...listeners]) listener();
}
