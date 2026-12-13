import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { v2TeamRepository, type V2OwnedTeam, type V2TeamMembership } from '../../services/v2/teams/v2TeamRepository';

type State = { owned: V2OwnedTeam[]; memberships: V2TeamMembership[]; loading: boolean; error: string | null };
const empty: State = { owned: [], memberships: [], loading: false, error: null };

/** Read-only, account-scoped team summary; roster visibility remains governed by database RLS. */
export function useV2Team(enabled: boolean) {
  const { session } = useAuth();
  const accountId = session?.user.id ?? null;
  const stateKey = `${accountId || 'anonymous'}:${enabled ? 'enabled' : 'disabled'}`;
  const [snapshot, setSnapshot] = useState<{ key: string; value: State }>({ key: '', value: empty });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      if (!enabled || !accountId) { setSnapshot({ key: stateKey, value: empty }); return; }
      setSnapshot({ key: stateKey, value: { ...empty, loading: true } });
      try {
        const [owned, memberships] = await Promise.all([v2TeamRepository.ownedTeams(), v2TeamRepository.myMemberships()]);
        if (active) setSnapshot({ key: stateKey, value: { owned, memberships, loading: false, error: null } });
      } catch (cause: unknown) {
        if (active) setSnapshot({ key: stateKey, value: { ...empty, loading: false, error: cause instanceof Error ? cause.message : 'Team information could not be loaded.' } });
      }
    });
    return () => { active = false; };
  }, [enabled, accountId, revision, stateKey]);
  const state = snapshot.key === stateKey ? snapshot.value : { ...empty, loading: Boolean(enabled && accountId) };
  return { ...state, refresh };
}
