import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../../context/AuthContext';
import { interactionKey, type RoutedContent, v2InteractionAdapter } from '../../services/v2/interactions/v2InteractionAdapter';
import { v2InteractionRepository } from '../../services/v2/interactions/v2InteractionRepository';

type State = { reaction: boolean; reactionCount: number | null; commentCount: number | null; bookmarked: boolean; pending: boolean; error: string | null; revision: number };
const states = new Map<string, State>();
const listeners = new Map<string, Set<() => void>>();
const versions = new Map<string, number>();
type Invalidation = { source: 'v2'; id: string; action: 'reaction' | 'bookmark' | 'comment' };
const invalidationListeners = new Set<(event: Invalidation) => void>();
export function subscribeV2InteractionInvalidations(listener: (event: Invalidation) => void) {
  invalidationListeners.add(listener);
  return () => { invalidationListeners.delete(listener); };
}
function invalidate(event: Invalidation) { for (const listener of [...invalidationListeners]) listener(event); }
export function notifyV2CommentChanged(contentId: string) { invalidate({ source: 'v2', id: contentId, action: 'comment' }); }
export function clearV2InteractionState(accountId?: string) {
  const prefix = accountId ? `user:${accountId}:` : 'user:';
  for (const key of [...states.keys()]) if (key.startsWith(prefix)) { states.delete(key); versions.delete(key); emit(key); }
}
function initial(): State { return { reaction: false, reactionCount: null, commentCount: null, bookmarked: false, pending: false, error: null, revision: 0 }; }
function emit(key: string) { versions.set(key, (versions.get(key) || 0) + 1); for (const listener of listeners.get(key) || []) listener(); }
function update(key: string, fn: (value: State) => State) { const next = fn(states.get(key) || initial()); states.set(key, next); emit(key); }
function subscribe(key: string, listener: () => void) {
  const set = listeners.get(key) || new Set<() => void>(); set.add(listener); listeners.set(key, set);
  return () => { set.delete(listener); if (!set.size) listeners.delete(key); };
}

/** Module-level state keeps visible copies synchronized across screens/navigation. */
export function useV2Interactions(content: RoutedContent) {
  const { session } = useAuth();
  const accountId = session?.user.id ?? null;
  const baseReactionKey = interactionKey(content, 'reaction');
  const baseBookmarkKey = interactionKey(content, 'bookmark');
  const reactionKey = accountId ? `user:${accountId}:${baseReactionKey}` : `signed-out:${baseReactionKey}`;
  const bookmarkKey = accountId ? `user:${accountId}:${baseBookmarkKey}` : `signed-out:${baseBookmarkKey}`;
  useEffect(() => { if (!accountId) clearV2InteractionState(); }, [accountId]);
  const snapshot = useCallback(() => (versions.get(reactionKey) || 0) + (versions.get(bookmarkKey) || 0), [reactionKey, bookmarkKey]);
  const subscribeBoth = useCallback((listener: () => void) => {
    const a = subscribe(reactionKey, listener); const b = subscribe(bookmarkKey, listener);
    return () => { a(); b(); };
  }, [reactionKey, bookmarkKey]);
  useSyncExternalStore(subscribeBoth, snapshot, snapshot);
  const reactionState = states.get(reactionKey) || initial();
  const bookmarkState = states.get(bookmarkKey) || initial();
  const state: State = {
    ...initial(), reaction: reactionState.reaction, reactionCount: reactionState.reactionCount, commentCount: reactionState.commentCount,
    bookmarked: bookmarkState.bookmarked,
    pending: Boolean(reactionState.pending || bookmarkState.pending),
    error: reactionState.error || bookmarkState.error || null,
    revision: Math.max(reactionState.revision, bookmarkState.revision),
  };

  const setReaction = useCallback(async (enabled: boolean) => {
    const before = states.get(reactionKey) || initial();
    if (before.pending || before.reaction === enabled) return;
    const revision = before.revision + 1;
    update(reactionKey, (old) => ({ ...old, reaction: enabled,
      reactionCount: old.reactionCount === null ? null : Math.max(0, old.reactionCount + (enabled ? 1 : -1)),
      pending: true, error: null, revision }));
    try {
      const confirmedState = await v2InteractionAdapter.setReaction(content, enabled);
      update(reactionKey, (old) => old.revision === revision ? { ...old, reaction: confirmedState, pending: false, error: null } : old);
      invalidate({ source: 'v2', id: content.id, action: 'reaction' });
      try {
        const confirmed = (await v2InteractionRepository.engagement([content.id]))[0];
        if (confirmed) update(reactionKey, (old) => old.revision === revision ? { ...old, reactionCount: confirmed.reaction_count } : old);
      } catch (cause) {
        update(reactionKey, (old) => old.revision === revision ? { ...old, error: cause instanceof Error ? cause.message : 'Count could not be refreshed.' } : old);
      }
    } catch (error) {
      update(reactionKey, (old) => old.revision === revision ? { ...old, reaction: before.reaction, reactionCount: before.reactionCount, pending: false, error: error instanceof Error ? error.message : 'Reaction update failed.' } : old);
      throw error;
    }
  }, [content, reactionKey]);

  const setBookmarked = useCallback(async (enabled: boolean) => {
    const before = states.get(bookmarkKey) || initial();
    if (before.pending || before.bookmarked === enabled) return;
    const revision = before.revision + 1;
    update(bookmarkKey, (old) => ({ ...old, bookmarked: enabled, pending: true, error: null, revision }));
    try {
      const confirmedState = await v2InteractionAdapter.setBookmark(content, enabled);
      update(bookmarkKey, (old) => old.revision === revision ? { ...old, bookmarked: confirmedState, pending: false, error: null } : old);
      invalidate({ source: 'v2', id: content.id, action: 'bookmark' });
    } catch (error) {
      update(bookmarkKey, (old) => old.revision === revision ? { ...old, bookmarked: before.bookmarked, pending: false, error: error instanceof Error ? error.message : 'Bookmark update failed.' } : old);
      throw error;
    }
  }, [content, bookmarkKey]);
  useEffect(() => subscribeV2InteractionInvalidations((event) => {
    if (!accountId || content.source !== 'v2' || event.id !== content.id || event.action !== 'comment') return;
    void v2InteractionRepository.engagement([content.id]).then(([row]) => {
      if (row) update(reactionKey, (old) => ({ ...old, reactionCount: row.reaction_count, commentCount: row.comment_count }));
    }).catch((cause) => update(reactionKey, (old) => ({ ...old, error: cause instanceof Error ? cause.message : 'Engagement could not be refreshed.' })));
  }), [accountId, content.id, content.source, reactionKey]);
  const seed = useCallback((value: { reaction?: boolean; reactionCount?: number | null; commentCount?: number | null; bookmarked?: boolean }) => {
    if (value.reaction != null) update(reactionKey, (old) => old.pending || old.revision > 0 ? old : ({ ...old, reaction: value.reaction!, reactionCount: value.reactionCount === undefined ? old.reactionCount : value.reactionCount, commentCount: value.commentCount === undefined ? old.commentCount : value.commentCount }));
    if (value.bookmarked != null) update(bookmarkKey, (old) => old.pending || old.revision > 0 ? old : ({ ...old, bookmarked: value.bookmarked! }));
  }, [reactionKey, bookmarkKey]);
  return { ...state, setReaction, setBookmarked, seed };
}
