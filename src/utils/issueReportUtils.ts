import type {
  IssueReportDraft,
  IssueReportCategory,
  IssueReportFieldErrors,
  IssueReportInsert,
  IssueReportScreen,
  IssueReportSubmission,
} from '../types/issueReport';

export const ISSUE_REPORT_CATEGORIES: readonly IssueReportCategory[] = [
  'Design Issue',
  'Bug / Working Issue',
  'Suggestion',
  'Other',
];

export const ISSUE_REPORT_SCREENS: readonly IssueReportScreen[] = [
  'Home',
  'Study Resources',
  'Explore',
  'Connect',
  'Profile',
  'Messaging',
  'Authentication',
  'Other',
];

export function inferIssueReportScreen(pathname: string): IssueReportScreen {
  const segments = pathname.toLowerCase().split(/[/?#]+/).filter(Boolean);

  if (segments.some((segment) => ['login', 'signup', 'verify-email', 'auth-callback', 'forgot-password', 'reset-password'].includes(segment))) {
    return 'Authentication';
  }
  if (segments.some((segment) => ['messages', 'chat', 'chat-rooms'].includes(segment))) return 'Messaging';
  if (segments.some((segment) => ['study', 'academic-library'].includes(segment))) return 'Study Resources';
  if (segments.includes('explore')) return 'Explore';
  if (segments.some((segment) => ['connect', 'swipe', 'teams'].includes(segment))) return 'Connect';
  if (segments.includes('profile')) return 'Profile';
  if (pathname === '/' || segments.length === 0 || (segments.includes('(tabs)') && segments.includes('index'))) {
    return 'Home';
  }
  return 'Other';
}

export function validateIssueReportDraft(draft: IssueReportDraft): IssueReportFieldErrors {
  const errors: IssueReportFieldErrors = {};
  const title = draft.title.trim();
  const description = draft.description.trim();

  if (!draft.category || !ISSUE_REPORT_CATEGORIES.includes(draft.category)) {
    errors.category = 'Choose an issue category.';
  }
  if (!title) errors.title = 'Enter a short title for the issue.';
  else if (title.length > 120) errors.title = 'The title must be 120 characters or fewer.';
  if (!description) errors.description = 'Describe what happened.';
  else if (description.length > 3000) errors.description = 'The description must be 3,000 characters or fewer.';
  if (!ISSUE_REPORT_SCREENS.includes(draft.screen)) errors.screen = 'Choose the screen where this happened.';

  return errors;
}

export function buildIssueReportInsertPayload(
  userId: string,
  submission: IssueReportSubmission,
): IssueReportInsert {
  return {
    user_id: userId,
    category: submission.category,
    title: submission.title.trim(),
    description: submission.description.trim(),
    screen: submission.screen,
  };
}
