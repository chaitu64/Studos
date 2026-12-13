import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { v2CollaborationAdapter, type CollaborationRoute } from '../../services/v2/collaboration/v2CollaborationAdapter';
import type { CollaborationAvailability, CollaborationRequest } from '../../services/v2/collaboration/v2CollaborationRepository';
import { subscribeV2CollaborationInvalidations } from '../../services/v2/collaboration/v2CollaborationRepository';

type State = { availability: CollaborationAvailability | null; request: CollaborationRequest | null; incoming: CollaborationRequest[]; loading: boolean; error: string | null };
const initial: State = { availability: null, request: null, incoming: [], loading: false, error: null };

/** Account/route-scoped read hook. Responses from an old account or route are discarded. */
export function useV2Collaboration(route: CollaborationRoute | null) {
  const { session } = useAuth();
  const accountId = session?.user.id ?? null;
  const routeSource = route?.source ?? null;
  const routeId = route?.id ?? null;
  const routeContentType = route?.contentType ?? null;
  const routeKey = routeSource && routeId ? `${routeSource}:${routeContentType || ''}:${routeId}` : 'none';
  const stateKey = `${accountId || 'anonymous'}:${routeKey}`;
  const [snapshot, setSnapshot] = useState<{ key: string; value: State }>({ key: '', value: initial });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => subscribeV2CollaborationInvalidations((event) => {
    if (event.accountId === accountId && event.source === 'v2') refresh();
  }), [accountId, routeKey, refresh]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      if (!routeSource || !routeId || !accountId) { setSnapshot({ key: stateKey, value: initial }); return; }
      const target: CollaborationRoute = { source: routeSource, id: routeId, ...(routeContentType ? { contentType: routeContentType } : {}) };
      setSnapshot({ key: stateKey, value: { ...initial, loading: true } });
      try {
        const [availability, request, incoming] = await Promise.all([
          v2CollaborationAdapter.availability(target),
          v2CollaborationAdapter.status(target),
          v2CollaborationAdapter.incoming(target).then((page) => page.rows),
        ]);
        if (active) setSnapshot({ key: stateKey, value: { availability, request, incoming, loading: false, error: null } });
      } catch (cause: unknown) {
        if (active) setSnapshot({ key: stateKey, value: { ...initial, loading: false, error: cause instanceof Error ? cause.message : 'Collaboration information could not be loaded.' } });
      }
    });
    return () => { active = false; };
  }, [accountId, routeContentType, routeId, routeKey, routeSource, revision, stateKey]);

  const runGuarded = useCallback(async (operation: () => Promise<unknown>) => {
    try { await operation(); }
    finally { refresh(); }
  }, [refresh]);

  const state = snapshot.key === stateKey ? snapshot.value : { ...initial, loading: Boolean(routeSource && routeId && accountId) };
  return { ...state, refresh, runGuarded };
}
