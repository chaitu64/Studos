export type IssueReportCategory = 'Design Issue' | 'Bug / Working Issue' | 'Suggestion' | 'Other';
export type IssueReportScreen =
  | 'Home'
  | 'Study Resources'
  | 'Explore'
  | 'Connect'
  | 'Profile'
  | 'Messaging'
  | 'Authentication'
  | 'Other';
export type IssueReportStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type IssueReportPriority = 'low' | 'normal' | 'high' | 'urgent';

export type IssueReportRow = {
  id: string;
  user_id: string;
  category: IssueReportCategory;
  title: string;
  description: string;
  screen: IssueReportScreen;
  status: IssueReportStatus;
  priority: IssueReportPriority;
  created_at: string;
  updated_at: string;
};

export type IssueReportInsert = Pick<
  IssueReportRow,
  'user_id' | 'category' | 'title' | 'description' | 'screen'
>;

export interface IssueReportSubmission {
  category: IssueReportCategory;
  title: string;
  description: string;
  screen: IssueReportScreen;
}

export interface IssueReportDraft {
  category: IssueReportCategory | null;
  title: string;
  description: string;
  screen: IssueReportScreen;
}

export type IssueReportField = 'category' | 'title' | 'description' | 'screen';
export type IssueReportFieldErrors = Partial<Record<IssueReportField, string>>;
