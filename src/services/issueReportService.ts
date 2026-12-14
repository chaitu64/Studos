import { requireSupabase } from './shared/supabase';
import { v2ReadRepository } from './v2/core/v2ReadRepository';
import type { IssueReportRow, IssueReportSubmission } from '../types/issueReport';
import { buildIssueReportInsertPayload, validateIssueReportDraft } from '../utils/issueReportUtils';

const pendingUsers = new Set<string>();

function toSubmissionError(cause: unknown) {
  const error = cause && typeof cause === 'object'
    ? cause as { code?: string; message?: string; name?: string }
    : {};
  const message = error.message || (cause instanceof Error ? cause.message : '');

  if (error.code === '42P01' || error.code === 'PGRST205') {
    return new Error('The report service is not available yet. Please try again later.');
  }
  if (error.code === '42501' || /row-level security|permission denied/i.test(message)) {
    return new Error('The database denied this report. Please sign in again or contact STUDOS support.');
  }
  if (error.name === 'TypeError' || /network|fetch failed|failed to fetch/i.test(message)) {
    return new Error('STUDOS could not be reached. Check your connection and try again.');
  }
  return new Error('We could not submit your report. Please try again.');
}

export async function submitIssueReport(submission: IssueReportSubmission): Promise<IssueReportRow> {
  const validationErrors = validateIssueReportDraft({ ...submission, category: submission.category });
  const validationMessage = Object.values(validationErrors).find(Boolean);
  if (validationMessage) throw new Error(validationMessage);

  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw toSubmissionError(authError);
  if (!user) throw new Error('Sign in to submit an issue report.');
  if (pendingUsers.has(user.id)) throw new Error('A report is already being submitted. Please wait.');

  pendingUsers.add(user.id);
  try {
    const { data, error } = await (v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>)
      .from('app_issue_reports')
      .insert(buildIssueReportInsertPayload(user.id, submission))
      .select('*')
      .single();

    if (error) throw error;
    if (!data) throw new Error('The report could not be confirmed.');
    return data;
  } catch (cause) {
    if (__DEV__) {
      const error = cause && typeof cause === 'object'
        ? cause as { code?: string; message?: string }
        : {};
      console.warn('[STUDOS issue report]', {
        operation: 'insert',
        code: error.code || 'unknown',
        message: error.message || 'unknown',
      });
    }
    throw toSubmissionError(cause);
  } finally {
    pendingUsers.delete(user.id);
  }
}
