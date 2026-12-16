import { useCallback, useEffect, useState } from 'react';
import { aiToolRepository } from '../../../services/v2/toolkit/aiToolRepository';
import type { AiTool, OwnToolReview, ToolReview, ToolReviewSummary } from '../models';

export function useToolkitDetail(toolId: string | undefined) {
  const [tool, setTool] = useState<AiTool | null>(null); const [summary, setSummary] = useState<ToolReviewSummary | null>(null);
  const [reviews, setReviews] = useState<ToolReview[]>([]); const [reviewHasMore,setReviewHasMore]=useState(false); const [ownReview, setOwnReview] = useState<OwnToolReview | null>(null);
  const [loading, setLoading] = useState(true); const [loadingReviews, setLoadingReviews] = useState(false); const [error, setError] = useState(''); const [reviewError, setReviewError] = useState('');
  const refresh = useCallback(async () => {
    if (!toolId) { setError('This tool link is invalid.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const [detail, reviewPage, mine] = await Promise.all([aiToolRepository.detail(toolId), aiToolRepository.reviews(toolId), aiToolRepository.myReview(toolId)]);
      setTool(detail.tool); setSummary(detail.summary); setReviews(reviewPage.items); setReviewHasMore(reviewPage.hasMore); setOwnReview(mine);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Tool details could not be loaded.'); }
    finally { setLoading(false); }
  }, [toolId]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) return refresh(); }); return () => { active = false; }; }, [refresh]);
  const refreshReviews = useCallback(async () => {
    if (!toolId) return;
    setLoadingReviews(true); setReviewError('');
    try {
      const [reviewPage, mine, detail] = await Promise.all([aiToolRepository.reviews(toolId), aiToolRepository.myReview(toolId), aiToolRepository.detail(toolId)]);
      setReviews(reviewPage.items); setReviewHasMore(reviewPage.hasMore); setOwnReview(mine); setTool(detail.tool); setSummary(detail.summary);
    } catch (cause) { setReviewError(cause instanceof Error ? cause.message : 'Reviews could not be refreshed.'); }
    finally { setLoadingReviews(false); }
  }, [toolId]);
  const loadMoreReviews=useCallback(async()=>{if(!toolId||loadingReviews||!reviewHasMore)return;setLoadingReviews(true);setReviewError('');try{const page=await aiToolRepository.reviews(toolId,reviews.length);setReviews((current)=>[...current,...page.items.filter((item)=>!current.some((existing)=>existing.id===item.id))]);setReviewHasMore(page.hasMore);}catch(cause){setReviewError(cause instanceof Error?cause.message:'More reviews could not be loaded.');}finally{setLoadingReviews(false);}},[toolId,loadingReviews,reviewHasMore,reviews.length]);
  return { tool, summary, reviews, reviewHasMore, ownReview, loading, loadingReviews, error, reviewError, refresh, refreshReviews, loadMoreReviews, setTool, setReviews, setOwnReview, setSummary };
}
