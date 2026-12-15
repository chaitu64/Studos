from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone
import re
from typing import Any
from urllib.parse import quote

import httpx

from backend.app.core.config import Settings
from backend.app.core.exceptions import BackendError
from backend.app.modules.github.exceptions import GitHubError, GitHubRateLimited

GITHUB_API = "https://api.github.com"
GITHUB_API_VERSION = "2022-11-28"


class GitHubClient:
    """Public GitHub REST client with a hard per-sync budget and fixed API origin."""

    def __init__(self, settings: Settings, client: httpx.AsyncClient):
        self.settings = settings
        self.client = client
        self.request_budget = settings.github_request_budget_authenticated if settings.github_api_token else settings.github_request_budget
        self.requests_used = 0
        self.semaphore = asyncio.Semaphore(settings.github_max_request_concurrency)
        self._rate_limited = False
        self._retry_at: str | None = None
        self._reserved_requests = 0

    def reserve_requests(self, count: int) -> None:
        self._reserved_requests = max(0, min(count, self.request_budget))

    async def get_user(self, username: str) -> dict[str, Any]:
        result = await self._get(f"/users/{quote(username, safe='')}")
        if not isinstance(result, dict) or not isinstance(result.get("id"), int) or not isinstance(result.get("login"), str):
            raise GitHubError("GitHub returned an invalid account response.")
        return result

    async def rate_limit(self) -> dict[str, Any] | None:
        result = await self._get("/rate_limit", optional=True)
        if not isinstance(result, dict):
            return None
        resources = result.get("resources") if isinstance(result.get("resources"), dict) else {}
        core = resources.get("core") if isinstance(resources.get("core"), dict) else {}
        remaining = core.get("remaining")
        reset = core.get("reset")
        if isinstance(remaining, int) and not isinstance(remaining, bool):
            self.request_budget = min(self.request_budget, self.requests_used + max(remaining, 0))
            if remaining == 0:
                self._rate_limited = True
                self._retry_at = _retry_time(None, str(reset) if reset is not None else None)
        return result

    async def list_repositories(self, username: str) -> tuple[list[dict[str, Any]], int | None, bool, list[str]]:
        repositories: list[dict[str, Any]] = []
        seen: set[int] = set()
        warnings: list[str] = []
        listing_complete = False
        for page in range(1, self.settings.github_max_repository_pages + 1):
            try:
                result = await self._get(f"/users/{quote(username, safe='')}/repos", {
                    "type": "owner", "sort": "updated", "direction": "desc", "per_page": "100", "page": str(page),
                })
            except (GitHubRateLimited, BackendError) as exc:
                warnings.append("Repository listing stopped early because GitHub API access was limited or unavailable.")
                break
            if not isinstance(result, list):
                warnings.append("GitHub returned an invalid repository page.")
                break
            for row in result:
                if not isinstance(row, dict) or row.get("private") is not False or not isinstance(row.get("id"), int):
                    continue
                owner = row.get("owner") if isinstance(row.get("owner"), dict) else {}
                if str(owner.get("login", "")).casefold() != username.casefold() or row["id"] in seen:
                    continue
                seen.add(row["id"])
                repositories.append(row)
            if len(repositories) >= self.settings.github_max_repositories:
                listing_complete = len(result) < 100 and len(repositories) <= self.settings.github_max_repositories
                repositories = repositories[:self.settings.github_max_repositories]
                break
            if len(result) < 100:
                listing_complete = True
                break
        reported_total = None
        # `public_repos` is fetched separately from the user object by the caller.
        if not listing_complete:
            warnings.append("Repository listing is partial; the collected pages are not the complete account portfolio.")
        return repositories, reported_total, listing_complete, warnings

    async def repository_languages(self, owner: str, repository: str) -> dict[str, int]:
        result = await self._get(f"/repos/{quote(owner, safe='')}/{quote(repository, safe='')}/languages")
        if not isinstance(result, dict):
            raise GitHubError("GitHub returned invalid repository language data.")
        return {str(language): value for language, value in result.items() if isinstance(language, str) and isinstance(value, int) and value >= 0}

    async def repository_commit_count(self, owner: str, repository: str, username: str, branch: str | None) -> int | None:
        if not branch:
            return None
        result = await self._get(
            f"/repos/{quote(owner, safe='')}/{quote(repository, safe='')}/commits",
            {"author": username, "sha": branch, "per_page": "1"}, optional=True, with_headers=True,
        )
        if not isinstance(result, tuple):
            return None
        rows, headers = result
        if not isinstance(rows, list):
            return None
        if not rows:
            return 0
        link = headers.get("link", "")
        last = re.search(r'<[^>]+[?&]page=(\d+)[^>]*>;\s*rel="last"', link)
        if last:
            return int(last.group(1))
        if not re.search(r'<[^>]+>;\s*rel="next"', link):
            return len(rows)
        return None

    async def public_events(self, username: str, max_pages: int = 3) -> tuple[list[dict[str, Any]] | None, str | None]:
        events: list[dict[str, Any]] = []
        for page in range(1, max_pages + 1):
            result = await self._get(f"/users/{quote(username, safe='')}/events/public", {"per_page": "100", "page": str(page)}, optional=True)
            if result is None:
                return None, None
            if not isinstance(result, list):
                return None, None
            events.extend(row for row in result if isinstance(row, dict))
            if len(result) < 100:
                break
        dates = [event.get("created_at", "") for event in events if isinstance(event.get("created_at"), str)]
        return events, min(dates) if dates else None

    async def search_public_commits(self, username: str) -> dict[str, Any] | None:
        result = await self._get("/search/commits", {"q": f"author:{username}", "per_page": "100", "page": "1", "sort": "author-date", "order": "desc"}, optional=True)
        return result if isinstance(result, dict) else None

    async def _get(self, path: str, params: dict[str, str] | None = None, *, optional: bool = False, with_headers: bool = False) -> Any:
        if not path.startswith("/") or path.startswith("//"):
            raise ValueError("GitHub request path must be relative to the configured API host.")
        headers = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": GITHUB_API_VERSION}
        if self.settings.github_api_token:
            headers["Authorization"] = f"Bearer {self.settings.github_api_token}"
        async with self.semaphore:
            for attempt, delay in enumerate((0.0, 0.25, 0.75)):
                if delay:
                    await asyncio.sleep(delay)
                if self._rate_limited:
                    if optional: return None
                    raise GitHubRateLimited(self._retry_at)
                if self.requests_used >= self.request_budget - self._reserved_requests:
                    if optional: return None
                    raise GitHubError("GitHub analytics reached the configured request budget.", 429, "GITHUB_REQUEST_BUDGET_EXHAUSTED")
                self.requests_used += 1
                try:
                    response = await self.client.get(f"{GITHUB_API}{path}", params=params, headers=headers, follow_redirects=False)
                except httpx.TimeoutException as exc:
                    if attempt < 2:
                        continue
                    if optional:
                        return None
                    raise GitHubError("GitHub did not respond before the request timeout.") from exc
                except httpx.RequestError as exc:
                    if attempt < 2:
                        continue
                    if optional:
                        return None
                    raise GitHubError("GitHub could not be reached. Try again later.") from exc

                remaining = response.headers.get("x-ratelimit-remaining")
                if remaining == "0":
                    self._rate_limited = True
                    self._retry_at = _retry_time(response.headers.get("retry-after"), response.headers.get("x-ratelimit-reset"))

                if response.status_code in {403, 429}:
                    retry_after = response.headers.get("retry-after")
                    remaining = response.headers.get("x-ratelimit-remaining")
                    reset = response.headers.get("x-ratelimit-reset")
                    if response.status_code == 429 or remaining == "0" or retry_after:
                        self._rate_limited = True
                        retry_at = _retry_time(retry_after, reset)
                        self._retry_at = retry_at
                        if optional:
                            return None
                        raise GitHubRateLimited(retry_at)
                    if optional:
                        return None
                    raise GitHubError("GitHub denied access to public account data.")
                if response.status_code == 404:
                    if optional:
                        return None
                    raise GitHubError("This GitHub account or public repository is unavailable.", 404, "GITHUB_ACCOUNT_NOT_FOUND")
                if response.status_code >= 500 and attempt < 2:
                    continue
                if response.status_code >= 500:
                    if optional:
                        return None
                    raise GitHubError("GitHub is temporarily unavailable.")
                if response.status_code >= 400:
                    if optional:
                        return None
                    raise GitHubError("GitHub rejected the public data request.")
                try:
                    payload = response.json()
                    return (payload, response.headers) if with_headers else payload
                except ValueError as exc:
                    if optional:
                        return None
                    raise GitHubError("GitHub returned an invalid response.") from exc
        return None


def _retry_time(retry_after: str | None, reset: str | None) -> str | None:
    try:
        timestamp = float(retry_after) + time.time() if retry_after else float(reset) if reset else time.time() + 60
    except (ValueError, TypeError):
        timestamp = time.time() + 60
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat()
