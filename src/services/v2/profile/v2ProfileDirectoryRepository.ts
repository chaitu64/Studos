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
  avatar_url: string | null;
  onboarding_completed: boolean;
};

const safeColumns = 'id,auth_user_id,first_name,middle_name,last_name,college,branch,degree,avatar_url,onboarding_completed' as const;

/** Authenticated V2 profile directory reads. Private profile columns are never selected here. */
export const v2ProfileDirectoryRepository = {
  async byAuthIds(authIds: string[]): Promise<Map<string, V2DirectoryProfile>> {
    const ids = [...new Set(authIds.filter(Boolean))].slice(0, 100);
    if (!ids.length) return new Map();
    const { data, error } = await v2ReadRepository.schema().from('profiles')
      .select(safeColumns).in('auth_user_id', ids);
    if (error) throw error;
    return new Map((data || []).map((row) => [row.auth_user_id, row]));
  },

  async ownByAuthId(authId: string): Promise<V2DirectoryProfile | null> {
    const { data, error } = await v2ReadRepository.schema().from('profiles')
      .select(safeColumns).eq('auth_user_id', authId).maybeSingle();
    if (error) throw error;
    return data;
  },
};
