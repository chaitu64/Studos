import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';
import { v2ToolkitRepository, type ToolkitBookmarkCursor, type ToolkitCategory, type ToolkitCursor, type ToolkitReviewSummary, type ToolkitSearch, type ToolkitTool } from '../../services/v2/toolkit/v2ToolkitRepository';

type ToolkitFilters = Pick<ToolkitSearch, 'search' | 'categoryId' | 'pricingModel' | 'freeOnly' | 'activeOfferOnly'>;

export function useV2Toolkit(filters: ToolkitFilters = {}) {
  const { session } = useAuth();
  const accountId = session?.user.id || null;
  const [tools, setTools] = useState<ToolkitTool[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [bookmarkError, setBookmarkError] = useState('');
  const [categories, setCategories] = useState<ToolkitCategory[]>([]);
  const [cursor, setCursor] = useState<ToolkitCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const requestId = useRef(0);
  const pageInFlight = useRef(false);
  const filterKey = JSON.stringify(filters);
  const stateKey = `${accountId || 'anonymous'}:${filterKey}`;
  const [loadedKey, setLoadedKey] = useState('');

  const load = useCallback(async (refresh = false) => {
    const id = ++requestId.current;
    setLoadedKey(stateKey);
    setTools([]); setBookmarkedIds(new Set()); setCategories([]); setCursor(null); setHasMore(false);
    pageInFlight.current = false;
    if (refresh) setRefreshing(true); else setLoading(true);
    setError(''); setCategoryError(''); setBookmarkError('');
    try {
      if (!accountId) throw new Error('Sign in to use the Student Toolkit.');
      if (!isV2Enabled('V2_TOOLKIT')) throw new Error('The V2 Student Toolkit preview is disabled.');
      const [page, categoryRows] = await Promise.allSettled([
        v2ToolkitRepository.tools(JSON.parse(filterKey) as ToolkitFilters),
        v2ToolkitRepository.categories(),
      ]);
      if (id !== requestId.current) return;
      if (page.status === 'fulfilled') {
        setTools(page.value.items); setCursor(page.value.nextCursor); setHasMore(page.value.hasMore);
        try {
          const bookmarked = await v2ToolkitRepository.bookmarkedToolIds(page.value.items.map((item) => item.id));
          if (id === requestId.current) setBookmarkedIds(new Set(bookmarked));
        } catch (cause) {
          if (id === requestId.current) { setBookmarkedIds(new Set()); setBookmarkError(cause instanceof Error ? cause.message : 'Saved-tool status could not be loaded.'); }
        }
      } else { setTools([]); setBookmarkedIds(new Set()); setCursor(null); setHasMore(false); setError(page.reason instanceof Error ? page.reason.message : 'Toolkit tools could not be loaded.'); }
      if (categoryRows.status === 'fulfilled') setCategories(categoryRows.value);
      else { setCategories([]); setCategoryError(categoryRows.reason instanceof Error ? categoryRows.reason.message : 'Toolkit categories could not be loaded.'); }
    } catch (cause) {
      if (id === requestId.current) { setTools([]); setCategories([]); setCursor(null); setHasMore(false); setError(cause instanceof Error ? cause.message : 'Toolkit could not be loaded.'); }
    } finally { if (id === requestId.current) { setLoading(false); setLoadingMore(false); setRefreshing(false); } }
  }, [accountId, filterKey, stateKey]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return load(); });
    return () => { active = false; requestId.current += 1; pageInFlight.current = false; };
  }, [accountId, load]);

  const loadMore = useCallback(async () => {
    if (!accountId || loadedKey !== stateKey || !hasMore || !cursor || pageInFlight.current || !isV2Enabled('V2_TOOLKIT')) return;
    pageInFlight.current = true; setLoadingMore(true); setError('');
    const id = requestId.current;
    try {
      const page = await v2ToolkitRepository.tools({ ...(JSON.parse(filterKey) as ToolkitFilters), cursor });
      if (id !== requestId.current) return;
      setTools((current) => [...new Map([...current, ...page.items].map((tool) => [tool.id, tool])).values()]);
      try {
        const bookmarked = await v2ToolkitRepository.bookmarkedToolIds(page.items.map((item) => item.id));
        if (id === requestId.current) setBookmarkedIds((current) => new Set([...current, ...bookmarked]));
      } catch (cause) { if (id === requestId.current) setBookmarkError(cause instanceof Error ? cause.message : 'Saved-tool status could not be loaded.'); }
      if (id !== requestId.current) return;
      setCursor(page.nextCursor); setHasMore(page.hasMore);
    } catch (cause) {
      if (id === requestId.current) setError(cause instanceof Error ? cause.message : 'More tools could not be loaded.');
    } finally { if (id === requestId.current) { pageInFlight.current = false; setLoadingMore(false); } }
  }, [accountId, cursor, filterKey, hasMore, loadedKey, stateKey]);

  const refresh = useCallback(() => load(true), [load]);
  const current = loadedKey === stateKey;
  return {
    tools: current ? tools : [], bookmarkedIds: current ? bookmarkedIds : new Set<string>(), categories: current ? categories : [],
    loading: current ? loading : true, loadingMore: current && loadingMore, refreshing: current && refreshing,
    error: current ? error : '', categoryError: current ? categoryError : '', bookmarkError: current ? bookmarkError : '',
    hasMore: current && hasMore, loadMore, refresh,
  };
}

export function useV2ToolDetails(toolId: string | null) {
  const { session } = useAuth();
  const accountId = session?.user.id || null;
  const [tool, setTool] = useState<ToolkitTool | null>(null);
  const [reviews, setReviews] = useState<Awaited<ReturnType<typeof v2ToolkitRepository.reviewPage>>['items']>([]);
  const [reviewCursor, setReviewCursor] = useState<ToolkitCursor | null>(null);
  const [reviewHasMore, setReviewHasMore] = useState(false);
  const [myReview, setMyReview] = useState<Awaited<ReturnType<typeof v2ToolkitRepository.myReview>>>(null);
  const [myOffers, setMyOffers] = useState<Awaited<ReturnType<typeof v2ToolkitRepository.mySubmittedOffers>>>([]);
  const [myOffersError, setMyOffersError] = useState('');
  const [reviewSummary, setReviewSummary] = useState<ToolkitReviewSummary | null>(null);
  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkError, setBookmarkError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMoreReviews, setLoadingMoreReviews] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const reviewInFlight = useRef(false);
  const stateKey = `${accountId || 'anonymous'}:${toolId || 'none'}`;
  const [loadedKey, setLoadedKey] = useState('');

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoadedKey(stateKey);
    setLoading(true); setError(''); setBookmarkError(''); setReviews([]); setMyReview(null); setMyOffers([]); setMyOffersError(''); setReviewSummary(null); setBookmarked(false);
    try {
      if (!accountId) throw new Error('Sign in to view Toolkit details.');
      if (!isV2Enabled('V2_TOOLKIT')) throw new Error('The V2 Student Toolkit preview is disabled.');
      if (!toolId) throw new Error('This Toolkit link is invalid.');
      const [toolResult, reviewResult, ownReview, ownOffers] = await Promise.all([
        v2ToolkitRepository.tool(toolId), v2ToolkitRepository.reviewPage(toolId), v2ToolkitRepository.myReview(toolId),
        v2ToolkitRepository.mySubmittedOffers(toolId).then((offers) => ({ offers, error: '' }), (cause: unknown) => ({ offers: [], error: cause instanceof Error ? cause.message : 'Your offers could not be loaded.' })),
      ]);
      if (id !== requestId.current) return;
      setTool(toolResult); setReviews(reviewResult.items); setReviewCursor(reviewResult.nextCursor); setReviewHasMore(reviewResult.hasMore); setMyReview(ownReview); setMyOffers(ownOffers.offers); setMyOffersError(ownOffers.error);
      const summaries = await v2ToolkitRepository.reviewSummaries([toolId]);
      if (id !== requestId.current) return;
      setReviewSummary(summaries[0] || null);
      try {
        const bookmarkedIds = await v2ToolkitRepository.bookmarkedToolIds([toolId]);
        if (id === requestId.current) setBookmarked(bookmarkedIds.includes(toolId));
      }
      catch (cause) { if (id === requestId.current) setBookmarkError(cause instanceof Error ? cause.message : 'Saved status could not be loaded.'); }
    } catch (cause) {
      if (id === requestId.current) { setTool(null); setError(cause instanceof Error ? cause.message : 'Tool details could not be loaded.'); }
    } finally { if (id === requestId.current) setLoading(false); }
  }, [accountId, stateKey, toolId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return load(); });
    return () => { active = false; requestId.current += 1; reviewInFlight.current = false; };
  }, [load]);

  const loadMoreReviews = useCallback(async () => {
    if (!toolId || loadedKey !== stateKey || !reviewHasMore || !reviewCursor || reviewInFlight.current || !isV2Enabled('V2_TOOLKIT')) return;
    reviewInFlight.current = true; setLoadingMoreReviews(true); setError(''); const id = requestId.current;
    try {
      const page = await v2ToolkitRepository.reviewPage(toolId, reviewCursor);
      if (id !== requestId.current) return;
      setReviews((current) => [...new Map([...current, ...page.items].map((review) => [review.id, review])).values()]);
      setReviewCursor(page.nextCursor); setReviewHasMore(page.hasMore);
    } catch (cause) { if (id === requestId.current) setError(cause instanceof Error ? cause.message : 'More reviews could not be loaded.'); }
    finally { if (id === requestId.current) { reviewInFlight.current = false; setLoadingMoreReviews(false); } }
  }, [loadedKey, reviewCursor, reviewHasMore, stateKey, toolId]);

  const current = loadedKey === stateKey;
  return {
    tool: current ? tool : null, reviews: current ? reviews : [], myReview: current ? myReview : null, myOffers: current ? myOffers : [], myOffersError: current ? myOffersError : '',
    reviewSummary: current ? reviewSummary : null,
    bookmarked: current && bookmarked, bookmarkError: current ? bookmarkError : '',
    loading: current ? loading : true, loadingMoreReviews: current && loadingMoreReviews,
    reviewHasMore: current && reviewHasMore, error: current ? error : '', refresh: load, loadMoreReviews,
  };
}

export function useV2SavedTools() {
  const { session } = useAuth();
  const accountId = session?.user.id || null;
  const [tools, setTools] = useState<ToolkitTool[]>([]);
  const [cursor, setCursor] = useState<ToolkitBookmarkCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const inFlight = useRef(false);
  const stateKey = `${accountId || 'anonymous'}:saved-tools`;
  const [loadedKey, setLoadedKey] = useState('');

  const load = useCallback(async () => {
    const id = ++requestId.current; setLoadedKey(stateKey); setTools([]); setCursor(null); setHasMore(false); setLoading(true); setError('');
    try {
      if (!accountId) throw new Error('Sign in to view saved tools.');
      if (!isV2Enabled('V2_TOOLKIT')) throw new Error('The V2 Student Toolkit preview is disabled.');
      const page = await v2ToolkitRepository.savedTools();
      if (id !== requestId.current) return;
      setTools(page.items); setCursor(page.nextCursor); setHasMore(page.hasMore);
    } catch (cause) { if (id === requestId.current) { setTools([]); setError(cause instanceof Error ? cause.message : 'Saved tools could not be loaded.'); } }
    finally { if (id === requestId.current) setLoading(false); }
  }, [accountId, stateKey]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return load(); });
    return () => { active = false; requestId.current += 1; inFlight.current = false; };
  }, [load]);
  const loadMore = useCallback(async () => {
    if (loadedKey !== stateKey || !cursor || !hasMore || inFlight.current || !isV2Enabled('V2_TOOLKIT')) return;
    inFlight.current = true; setLoadingMore(true); setError(''); const id = requestId.current;
    try {
      const page = await v2ToolkitRepository.savedTools(cursor);
      if (id !== requestId.current) return;
      setTools((current) => [...new Map([...current, ...page.items].map((tool) => [tool.id, tool])).values()]);
      setCursor(page.nextCursor); setHasMore(page.hasMore);
    } catch (cause) { if (id === requestId.current) setError(cause instanceof Error ? cause.message : 'More saved tools could not be loaded.'); }
    finally { if (id === requestId.current) { inFlight.current = false; setLoadingMore(false); } }
  }, [cursor, hasMore, loadedKey, stateKey]);
  const current = loadedKey === stateKey;
  return { tools: current ? tools : [], loading: current ? loading : true, loadingMore: current && loadingMore, error: current ? error : '', hasMore: current && hasMore, load, loadMore };
}
