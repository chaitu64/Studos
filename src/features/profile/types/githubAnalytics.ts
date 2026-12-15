export type GitHubLanguageCount = { language: string; repositories: number };
export type GitHubLanguageShare = { language: string; bytes: number; percentage: number };
export type GitHubProject = {
  id: number; name: string; full_name: string; description: string | null; html_url: string; homepage: string | null;
  primary_language: string | null; stars: number; forks: number; is_fork: boolean; default_branch: string | null;
  created_at: string | null; updated_at: string | null; pushed_at?: string | null; topics?: string[]; archived?: boolean;
};
export type GitHubAnalytics = {
  schema_version: 1 | 2;
  generated_at?: string | null;
  profile?: { account_id: number; username: string; display_name: string | null; avatar_url: string | null; bio: string | null; profile_url: string; public_repositories: number | null; followers: number | null; following: number | null; created_at: string | null } | null;
  overview: {
    github_username: string;
    public_repositories: number | null;
    stars_received: number | null;
    forks_received: number | null;
    languages_used: number | null;
  };
  repository_counts: {
    public_repositories_reported: number | null;
    public_repositories_listed: number;
    owned_non_fork_repositories: number;
    forked_repositories: number;
    archived_repositories?: number;
    repository_listing_complete: boolean;
  };
  primary_languages: GitHubLanguageCount[];
  language_project_counts: GitHubLanguageCount[];
  language_distribution: GitHubLanguageShare[];
  daily_activity: {
    available: boolean;
    source: string;
    range_start: string | null;
    range_end: string | null;
    events_collected: number | null;
    observed_active_days: number | null;
    days: { date: string; events: number }[];
  };
  monthly_activity: {
    available: boolean;
    source: string;
    range_start: string | null;
    range_end: string | null;
    months: { month: string; events: number }[];
  };
  personal_contributions: {
    available: boolean;
    source: string;
    query_match_count: number | null;
    account_attributed_commits_in_sample: number | null;
    sample_size: number | null;
    repositories_in_sample: { repository: string; commits_in_sample: number }[];
    sample_date_start: string | null;
    sample_date_end: string | null;
    default_branch_commit_totals: number | null;
  };
  analysis_coverage: {
    eligible_non_fork_repositories: number;
    language_repositories_analyzed: number;
    repository_listing_complete: boolean;
    language_analysis_complete: boolean;
    request_budget: number;
    requests_used: number;
  };
  source_metadata: {
    provider: string;
    api_version: string;
    fetched_at: string;
    repository_population: string;
    language_population: string;
  };
  warnings: string[];
  repositories: {
    id: number;
    name: string;
    full_name: string;
    description: string | null;
    html_url: string;
    homepage: string | null;
    primary_language: string | null;
    stars: number | null;
    forks: number | null;
    is_fork: boolean;
    default_branch: string | null;
    created_at: string | null;
    updated_at: string | null;
    pushed_at?: string | null;
    topics?: string[];
    archived?: boolean;
  }[];
  projects?: GitHubProject[];
  technology_matrix?: { repository_id: number; repository_name: string; languages: string[]; bytes_by_language: Record<string, number>; primary_language: string | null; analysis_status: 'analyzed' | 'failed' | 'not_analyzed'; personal_default_branch_commits: number | null }[];
  contribution_calendar?: { available: boolean; source: string; collected_at: string | null; coverage_start: string | null; coverage_end: string | null; days: { date: string; activity_level: number | null; contribution_count: number | null }[] };
  recent_event_types?: Record<string, number>;
  recent_repository_events?: Record<string, number>;
  technical_insights?: { kind: string; title: string; detail: string }[];
};

export type CachedGitHubAnalytics = {
  analytics: GitHubAnalytics | null;
  github_username: string | null;
  github_profile_url: string | null;
  github_account_id: number | null;
  fetched_at: string | null;
  published: boolean;
  cache_state: 'not_connected' | 'invalid_url' | 'not_synced' | 'fresh' | 'stale' | 'unavailable';
  temporary: boolean;
  association_verified: false;
  write_actions_enabled: boolean;
  refresh_available: boolean;
  refresh_cooldown_until: string | null;
  notice: string | null;
};

export type PublicGitHubAnalytics = {
  analytics: GitHubAnalytics;
  github_username: string;
  github_profile_url: string;
  fetched_at: string;
  cache_state: 'fresh' | 'stale';
  association_verified: false;
};
