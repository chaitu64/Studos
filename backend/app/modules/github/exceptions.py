from __future__ import annotations

from backend.app.core.exceptions import BackendError


class GitHubError(BackendError):
    def __init__(self, message: str, status_code: int = 502, code: str = "GITHUB_UNAVAILABLE"):
        super().__init__(code, message, status_code)


class GitHubRateLimited(GitHubError):
    def __init__(self, retry_at: str | None):
        super().__init__("GitHub is rate limiting analytics refresh. Try again after the indicated time.", 429, "GITHUB_RATE_LIMITED")
        self.retry_at = retry_at
