import { v2ReadRepository } from '../core/v2ReadRepository';

type HistoryPreferences = { history_enabled?: boolean; search_history_enabled?: boolean };

async function readPreferences(): Promise<HistoryPreferences> {
  const { data, error } = await v2ReadRepository.schema().from('my_profile_preferences').select('preferences').maybeSingle();
  if (error) throw error;
  return (data?.preferences as HistoryPreferences | null) || {};
}

export const v2ProfileHistoryService = {
  async recordSearch(term: string) {
    const query = term.trim();
    if (!query) return;
    if ((await readPreferences()).search_history_enabled !== true) return;
    const { error } = await v2ReadRepository.schema().rpc('record_profile_search', { p_query: query });
    if (error) throw error;
  },
  async recordContentView(contentId: string) {
    if ((await readPreferences()).history_enabled !== true) return;
    const { error } = await v2ReadRepository.schema().rpc('record_content_view', { p_content_id: contentId });
    if (error) throw error;
  },
};
