import { v2ReadRepository } from '../core/v2ReadRepository';

export type V2DirectoryProfile = {
  id: string;
  auth_user_id: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  college: string | null;
  branch: string | null;
  degree: string | null;
  study_year: string | null;
  avatar_url: string | null;
  onboarding_completed: boolean;
};

export type V2RecentDirectoryProfile = V2DirectoryProfile & { created_at: string };

const safeColumns = 'id,auth_user_id,first_name,middle_name,last_name,college,branch,degree,study_year,avatar_url,onboarding_completed' as const;

/** Authenticated V2 profile directory reads. Private profile columns are never selected here. */
export const v2ProfileDirectoryRepository = {
  async recent(limit = 8, excludeAuthId?: string): Promise<V2RecentDirectoryProfile[]> {
    const safeLimit = Math.min(20, Math.max(1, Math.floor(limit)));
    let query = v2ReadRepository.schema().from('profiles')
      .select(`${safeColumns},created_at`)
      .eq('onboarding_completed', true)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(safeLimit);
    if (excludeAuthId) query = query.neq('auth_user_id', excludeAuthId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async byAuthIds(authIds: string[]): Promise<Map<string, V2DirectoryProfile>> {
    // Content rows normally store auth_user_id, but older V2 records and
    // some relationship tables can carry profiles.id. Resolve both forms so
    // one legacy identity cannot make an otherwise readable feed fail.
    return this.byAuthOrProfileIds(authIds);
  },

  async byAuthOrProfileIds(identities: string[]): Promise<Map<string, V2DirectoryProfile>> {
    const ids = [...new Set(identities.filter(Boolean))].slice(0, 100);
    if (!ids.length) return new Map();
    const v2 = v2ReadRepository.schema();
    const { data: authRows, error: authError } = await v2.from('profiles')
      .select(safeColumns).in('auth_user_id', ids);
    if (authError) throw authError;

    const profiles = new Map<string, V2DirectoryProfile>();
    for (const row of authRows || []) {
      profiles.set(row.auth_user_id, row);
      if (!profiles.has(row.id)) profiles.set(row.id, row);
    }

    const unresolvedIds = ids.filter((id) => !profiles.has(id));
    if (unresolvedIds.length) {
      const { data: profileRows, error: profileError } = await v2.from('profiles')
        .select(safeColumns).in('id', unresolvedIds);
      if (profileError) throw profileError;
      for (const row of profileRows || []) {
        if (!profiles.has(row.id)) profiles.set(row.id, row);
        if (!profiles.has(row.auth_user_id)) profiles.set(row.auth_user_id, row);
      }
    }
    return profiles;
  },

  async ownByAuthId(authId: string): Promise<V2DirectoryProfile | null> {
    const { data, error } = await v2ReadRepository.schema().from('profiles')
      .select(safeColumns).eq('auth_user_id', authId).maybeSingle();
    if (error) throw error;
    return data;
  },
};
