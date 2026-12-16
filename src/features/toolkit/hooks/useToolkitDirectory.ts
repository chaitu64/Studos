import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { aiToolRepository } from '../../../services/v2/toolkit/aiToolRepository';
import type { AiTool, ToolkitSort } from '../models';

export function useToolkitDirectory(search: string, sort: ToolkitSort) {
  const [tools, setTools] = useState<AiTool[]>([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false); const [loadingMore, setLoadingMore] = useState(false); const [hasMore, setHasMore] = useState(false); const [error, setError] = useState('');
  const [bookmarkPendingIds,setBookmarkPendingIds]=useState<Set<string>>(new Set());
  const requestId = useRef(0); const inFlight = useRef(false); const params = useRef({ search, sort }); const loaded = useRef(false); const toolsRef = useRef<AiTool[]>([]);
  const bookmarkInFlight=useRef(new Set<string>());
  const load = useCallback(async (reset: boolean, pullRefresh = false) => {
    if (inFlight.current && !reset) return;
    const id = reset ? ++requestId.current : requestId.current;
    inFlight.current = true; setError(''); setLoading(reset && !pullRefresh); setRefreshing(pullRefresh); setLoadingMore(!reset);
    try {
      const offset = reset ? 0 : toolsRef.current.length;
      const page = await aiToolRepository.list(params.current.search, offset, params.current.sort);
      if (id !== requestId.current) return;
      const next = reset ? page.items : [...toolsRef.current, ...page.items]; toolsRef.current = next; setTools(next); setTotal(page.total); setHasMore(page.hasMore); loaded.current = true;
    } catch (cause) { if (id === requestId.current) setError(cause instanceof Error ? cause.message : 'AI tools could not be loaded.'); }
    finally { if (id === requestId.current) { inFlight.current = false; setLoading(false); setRefreshing(false); setLoadingMore(false); } }
  }, []);
  useEffect(() => { params.current = { search, sort }; void Promise.resolve().then(() => load(true)); }, [search, sort, load]);
  const refresh = useCallback(() => { void load(true, true); }, [load]);
  const loadMore = useCallback(() => { if (hasMore && !inFlight.current) void load(false); }, [hasMore, load]);
  const toggleBookmark = useCallback(async (toolId: string) => {
    if(bookmarkInFlight.current.has(toolId))return;
    const current = toolsRef.current.find((tool) => tool.id === toolId); if (!current) return;
    const enabled = !current.bookmarked;
    bookmarkInFlight.current.add(toolId);setBookmarkPendingIds((ids)=>new Set(ids).add(toolId));
    const update = (rows: AiTool[]) => rows.map((row) => row.id === toolId ? { ...row, bookmarked: enabled } : row);
    toolsRef.current=update(toolsRef.current);setTools(toolsRef.current);
    try { await aiToolRepository.bookmark(toolId, enabled); }
    catch (cause) { const rollback=toolsRef.current.map((row)=>row.id===toolId?{...row,bookmarked:!enabled}:row);toolsRef.current=rollback;setTools(rollback);setError(cause instanceof Error?cause.message:'Bookmark could not be updated.'); }
    finally{bookmarkInFlight.current.delete(toolId);setBookmarkPendingIds((ids)=>{const next=new Set(ids);next.delete(toolId);return next;});}
  }, []);
  useFocusEffect(useCallback(() => { if (loaded.current) void load(true); }, [load]));
  return { tools, total, loading, refreshing, loadingMore, hasMore, error, refresh, loadMore, toggleBookmark, bookmarkPendingIds, retry: () => void load(true) };
}
