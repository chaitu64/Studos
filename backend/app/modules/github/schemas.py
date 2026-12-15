from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl


class LanguageCount(BaseModel):
    language: str
    repositories: int = Field(ge=0)


class LanguageShare(BaseModel):
    language: str
    bytes: int = Field(ge=0)
    percentage: float = Field(ge=0, le=100)


class ActivityDay(BaseModel):
    date: str
    events: int = Field(ge=0)


class ActivityMonth(BaseModel):
    month: str
    events: int = Field(ge=0)


class PublicRepository(BaseModel):
    id: int
    name: str
    full_name: str
    description: str | None = None
    html_url: HttpUrl
    homepage: HttpUrl | None = None
    primary_language: str | None = None
    stars: int | None = Field(default=None, ge=0)
    forks: int | None = Field(default=None, ge=0)
    is_fork: bool
    default_branch: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    pushed_at: datetime | None = None
    topics: list[str] = Field(default_factory=list)
    archived: bool = False


class GitHubProfile(BaseModel):
    account_id: int
    username: str
    display_name: str | None = None
    avatar_url: HttpUrl | None = None
    bio: str | None = None
    profile_url: HttpUrl
    public_repositories: int | None = None
    followers: int | None = None
    following: int | None = None
    created_at: datetime | None = None


class TechnologyMatrixEntry(BaseModel):
    repository_id: int
    repository_name: str
    languages: list[str] = Field(default_factory=list)
    bytes_by_language: dict[str, int] = Field(default_factory=dict)
    primary_language: str | None = None
    analysis_status: Literal["analyzed", "failed", "not_analyzed"]
    personal_default_branch_commits: int | None = None


class ContributionCalendarDay(BaseModel):
    date: str
    activity_level: int | None = Field(default=None, ge=0, le=4)
    contribution_count: int | None = Field(default=None, ge=0)


class ContributionCalendar(BaseModel):
    available: bool = False
    source: str = "unavailable"
    collected_at: datetime | None = None
    coverage_start: str | None = None
    coverage_end: str | None = None
    days: list[ContributionCalendarDay] = Field(default_factory=list)


class TechnicalInsight(BaseModel):
    kind: str
    title: str
    detail: str


class Overview(BaseModel):
    github_username: str
    public_repositories: int | None
    stars_received: int | None
    forks_received: int | None
    languages_used: int | None


class RepositoryCounts(BaseModel):
    public_repositories_reported: int | None
    public_repositories_listed: int
    owned_non_fork_repositories: int
    forked_repositories: int
    archived_repositories: int = 0
    repository_listing_complete: bool


class DailyActivity(BaseModel):
    available: bool
    source: str
    range_start: str | None
    range_end: str | None
    events_collected: int | None
    observed_active_days: int | None
    days: list[ActivityDay]


class MonthlyActivity(BaseModel):
    available: bool
    source: str
    range_start: str | None
    range_end: str | None
    months: list[ActivityMonth]


class PersonalContributions(BaseModel):
    available: bool
    source: str
    query_match_count: int | None
    account_attributed_commits_in_sample: int | None
    sample_size: int | None
    repositories_in_sample: list[dict[str, int | str]]
    sample_date_start: str | None
    sample_date_end: str | None
    default_branch_commit_totals: int | None


class AnalysisCoverage(BaseModel):
    eligible_non_fork_repositories: int
    language_repositories_analyzed: int
    repository_listing_complete: bool
    language_analysis_complete: bool
    request_budget: int
    requests_used: int


class SourceMetadata(BaseModel):
    provider: str
    api_version: str
    fetched_at: datetime
    repository_population: str
    language_population: str


class GitHubAnalytics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: Literal[1, 2] = 1
    generated_at: datetime | None = None
    profile: GitHubProfile | None = None
    overview: Overview
    repository_counts: RepositoryCounts
    primary_languages: list[LanguageCount]
    language_project_counts: list[LanguageCount]
    language_distribution: list[LanguageShare]
    daily_activity: DailyActivity
    monthly_activity: MonthlyActivity
    personal_contributions: PersonalContributions
    analysis_coverage: AnalysisCoverage
    source_metadata: SourceMetadata
    warnings: list[str]
    repositories: list[PublicRepository] = Field(default_factory=list)
    projects: list[PublicRepository] = Field(default_factory=list)
    technology_matrix: list[TechnologyMatrixEntry] = Field(default_factory=list)
    contribution_calendar: ContributionCalendar = Field(default_factory=ContributionCalendar)
    recent_event_types: dict[str, int] = Field(default_factory=dict)
    recent_repository_events: dict[str, int] = Field(default_factory=dict)
    technical_insights: list[TechnicalInsight] = Field(default_factory=list)


class CachedAnalytics(BaseModel):
    analytics: GitHubAnalytics | None
    github_username: str | None
    github_profile_url: HttpUrl | None
    github_account_id: int | None
    fetched_at: datetime | None
    published: bool
    cache_state: Literal["not_connected", "invalid_url", "not_synced", "fresh", "stale", "unavailable"]
    temporary: bool = False
    association_verified: Literal[False] = False
    write_actions_enabled: bool = False
    refresh_available: bool = False
    refresh_cooldown_until: datetime | None = None
    notice: str | None = None


class PublicAnalytics(BaseModel):
    analytics: GitHubAnalytics
    github_username: str
    github_profile_url: HttpUrl
    fetched_at: datetime
    cache_state: Literal["fresh", "stale"]
    association_verified: Literal[False] = False


class PublishRequest(BaseModel):
    published: bool
