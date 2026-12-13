import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database as GeneratedDatabase } from '../../../../report/database.generated';
import { requireSupabase } from '../../shared/supabase';

/**
 * Phase 5A boundary. The same authenticated client/session is used for public
 * and studos_v2; schema selection is confined here. Types come from the
 * live exported database catalog, not from guessed local interfaces.
 * V2 feed callers use the typed schema accessor; database grants still enforce
 * authorization for authenticated clients. Write RPCs use this same accessor.
 */
const V2_SCHEMA = 'studos_v2';

function v2Schema() {
  // The existing client keeps its broad public type for legacy compatibility.
  // This cast changes TypeScript's view only; it creates no second client.
  return (requireSupabase() as unknown as SupabaseClient<GeneratedDatabase>).schema(V2_SCHEMA);
}

export type V2ReadProbe = {
  reachable: boolean;
  visibleContents: number | null;
};

export const v2ReadRepository = {
  /** Typed schema selection shared by V2 repositories. */
  schema: v2Schema,
  /** Read-only connection/RLS probe; returns no row data. Never falls back. */
  async probeContents(): Promise<V2ReadProbe> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading StudOS V2 content.');
    const { count, error } = await v2Schema().from('contents').select('*', { count: 'exact', head: true });
    if (error) throw error;
    return { reachable: true, visibleContents: count };
  },
};
