import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from './v2ReadRepository';
import { v2FeedRepository } from '../content/v2FeedRepository';
import { isV2Enabled } from './v2FeatureFlags';

type DiagnosticResult = { data?: unknown[] | null; count?: number | null; error?: { code?: string; message?: string } | null };
type Check = { operation: string; relation: string; run: () => Promise<DiagnosticResult> };

function safeErrorCode(error: DiagnosticResult['error']) {
  // Never print server messages: they can contain SQL fragments or record values.
  return error?.code || 'UNKNOWN';
}

/** Development-only probes. They use the application's existing auth session and never return records. */
export async function runV2Diagnostics(): Promise<void> {
  if (!isV2Enabled('V2_DIAGNOSTICS')) throw new Error('V2 diagnostics are available only in an opted-in development build.');
  const client = requireSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) throw new Error('V2 diagnostics require an authenticated session.');
  const v2 = v2ReadRepository.schema();
  const checks: Check[] = [
    { operation: 'visible-content-count', relation: 'studos_v2.contents', run: async () => await v2.from('contents').select('id', { count: 'exact', head: true }) },
    { operation: 'project-detail-count', relation: 'studos_v2.project_details', run: async () => await v2.from('project_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'idea-detail-count', relation: 'studos_v2.idea_details', run: async () => await v2.from('idea_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'poll-detail-count', relation: 'studos_v2.poll_details', run: async () => await v2.from('poll_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'help-detail-count', relation: 'studos_v2.help_request_details', run: async () => await v2.from('help_request_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'problem-detail-count', relation: 'studos_v2.problem_details', run: async () => await v2.from('problem_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'service-detail-count', relation: 'studos_v2.service_details', run: async () => await v2.from('service_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'achievement-detail-count', relation: 'studos_v2.achievement_details', run: async () => await v2.from('achievement_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'attachment-metadata-count', relation: 'studos_v2.attachments', run: async () => await v2.from('attachments').select('id', { count: 'exact', head: true }) },
    { operation: 'author-profile-count', relation: 'studos_v2.profiles', run: async () => await v2.from('profiles').select('auth_user_id', { count: 'exact', head: true }).eq('auth_user_id', user.id) },
    { operation: 'reaction-visible-count', relation: 'studos_v2.reactions', run: async () => await v2.from('reactions').select('content_id', { count: 'exact', head: true }) },
    { operation: 'own-reaction-count', relation: 'studos_v2.reactions', run: async () => await v2.from('reactions').select('content_id', { count: 'exact', head: true }).eq('user_id', user.id) },
    { operation: 'active-comment-visible-count', relation: 'studos_v2.comments', run: async () => await v2.from('comments').select('id', { count: 'exact', head: true }).eq('status', 'active') },
    { operation: 'own-bookmark-count', relation: 'studos_v2.bookmarks', run: async () => await v2.from('bookmarks').select('content_id', { count: 'exact', head: true }).eq('user_id', user.id) },
    { operation: 'academic-resource-visible-count', relation: 'studos_v2.resource_details', run: async () => await v2.from('resource_details').select('content_id', { count: 'exact', head: true }) },
    { operation: 'toolkit-visible-count', relation: 'studos_v2.tools', run: async () => await v2.from('tools').select('id', { count: 'exact', head: true }) },
    { operation: 'toolkit-category-count', relation: 'studos_v2.tool_categories', run: async () => await v2.from('tool_categories').select('id', { count: 'exact', head: true }) },
    { operation: 'own-institution-membership-count', relation: 'studos_v2.institution_memberships', run: async () => await v2.from('institution_memberships').select('institution_id', { count: 'exact', head: true }).eq('user_id', user.id) },
    { operation: 'institution-content-visible-count', relation: 'studos_v2.contents', run: async () => await v2.from('contents').select('id', { count: 'exact', head: true }).eq('visibility', 'institution') },
  ];

  for (const check of checks) {
    const started = Date.now();
    try {
      const result = await check.run();
      const payload = { operation: check.operation, relation: check.relation, status: result.error ? 'error' : 'ok', errorCode: safeErrorCode(result.error), durationMs: Date.now() - started, visibleRowCount: result.error ? null : result.count ?? result.data?.length ?? 0 };
      console.info('[StudOS V2 diagnostic]', payload);
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code || 'UNKNOWN') : 'UNKNOWN';
      console.info('[StudOS V2 diagnostic]', { operation: check.operation, relation: check.relation, status: 'error', errorCode: code, durationMs: Date.now() - started, visibleRowCount: null });
    }
  }

  const pageStarted = Date.now();
  try {
    const first = await v2FeedRepository.page({ limit: 20 });
    const second = first.nextCursor ? await v2FeedRepository.page({ cursor: first.nextCursor, limit: 20 }) : null;
    const firstIds = new Set(first.items.map((item) => item.content.id));
    const duplicateCount = second?.items.filter((item) => firstIds.has(item.content.id)).length || 0;
    console.info('[StudOS V2 diagnostic]', { operation: 'feed-cursor-pagination', relation: 'studos_v2.contents', status: duplicateCount ? 'duplicate-detected' : 'ok', errorCode: duplicateCount ? 'DUPLICATE_PAGE_ID' : 'NONE', durationMs: Date.now() - pageStarted, visibleRowCount: first.items.length + (second?.items.length || 0) });
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code || 'UNKNOWN') : 'UNKNOWN';
    console.info('[StudOS V2 diagnostic]', { operation: 'feed-cursor-pagination', relation: 'studos_v2.contents', status: 'error', errorCode: code, durationMs: Date.now() - pageStarted, visibleRowCount: null });
  }

  // The exported poll RPC returns aggregates only and enforces can_read_content
  // plus results_visibility. Obtain an ID internally; never log it or a result row.
  const pollStarted = Date.now();
  const pollProbe = await v2.from('contents').select('id').eq('content_type', 'poll').eq('status', 'published').is('deleted_at', null).limit(1).maybeSingle();
  if (pollProbe.error || !pollProbe.data) {
    console.info('[StudOS V2 diagnostic]', { operation: 'poll-results', relation: 'studos_v2.get_poll_results', status: pollProbe.error ? 'error' : 'skipped-no-visible-poll', errorCode: safeErrorCode(pollProbe.error), durationMs: Date.now() - pollStarted, visibleRowCount: pollProbe.error ? null : 0 });
  } else {
    const result = await v2.rpc('get_poll_results', { p_poll_id: pollProbe.data.id });
    console.info('[StudOS V2 diagnostic]', { operation: 'poll-results', relation: 'studos_v2.get_poll_results', status: result.error ? 'error' : 'ok', errorCode: result.error?.code || 'NONE', durationMs: Date.now() - pollStarted, visibleRowCount: result.error ? null : result.data?.length ?? 0 });
  }

  // An unknown UUID can confirm ordinary RLS/no-row behavior but cannot prove
  // cross-user private isolation. That requires two authenticated test users
  // and a known private fixture, so no private content identifiers are queried here.
  console.info('[StudOS V2 diagnostic]', { operation: 'private-content-isolation', relation: 'studos_v2.contents', status: 'requires-two-user-fixture', errorCode: 'NOT_RUN', durationMs: 0, visibleRowCount: null });
}
