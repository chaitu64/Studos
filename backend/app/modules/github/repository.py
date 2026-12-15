from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import httpx

from backend.app.core.exceptions import BackendError
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.profile.service import AuthenticatedUser
from backend.app.modules.profile.authorization import ProfileAuthorizationService
from backend.app.modules.github.schemas import GitHubAnalytics


@dataclass(frozen=True)
class ProfileLink:
    user_id: str
    github_url: str | None
    college: str | None


@dataclass(frozen=True)
class CacheRecord:
    github_username: str
    github_account_id: int
    analytics: GitHubAnalytics
    fetched_at: datetime
    published: bool


class GitHubCacheRepository:
    """Narrow repository for profile-link reads and the existing GitHub cache table."""

    async def profile(self, gateway: SupabaseGateway, *, owner_id: str, token: str) -> ProfileLink | None:
        response = await gateway.user_request(
            access_token=token, method="GET", schema="studos_v2", table="profiles",
            params={"select": "auth_user_id,github_url,college", "auth_user_id": f"eq.{owner_id}", "limit": "1"},
        )
        if response.status_code >= 500:
            raise BackendError("PROFILE_SERVICE_UNAVAILABLE", "Profile data is temporarily unavailable.", 503)
        if response.status_code != 200:
            raise BackendError("PROFILE_NOT_AVAILABLE", "The requested profile is unavailable.", 404)
        row = _first(response)
        if row is None or row.get("auth_user_id") != owner_id:
            return None
        return ProfileLink(owner_id, _optional_text(row.get("github_url")), _optional_text(row.get("college")))

    async def owner_cache(self, gateway: SupabaseGateway, user: AuthenticatedUser) -> CacheRecord | None:
        response = await gateway.user_request(
            access_token=user.access_token, method="GET", schema="studos_v2", table="github_portfolio_cache",
            params={"select": "github_username,github_account_id,analytics,fetched_at,published", "user_id": f"eq.{user.user_id}", "limit": "1"},
        )
        if response.status_code >= 500:
            raise BackendError("GITHUB_CACHE_UNAVAILABLE", "GitHub analytics are temporarily unavailable.", 503)
        if response.status_code != 200:
            raise BackendError("GITHUB_CACHE_UNAVAILABLE", "GitHub analytics are temporarily unavailable.", 503)
        return _cache_record(_first(response))

    async def public_cache(self, gateway: SupabaseGateway, *, viewer: AuthenticatedUser, target_id: str, profile: ProfileLink) -> CacheRecord:
        access = ProfileAuthorizationService()
        if not await access.can_view_profile(viewer, target_id, gateway):
            raise BackendError("PROFILE_NOT_AVAILABLE", "The requested profile is unavailable.", 404)

        response = await gateway.read_published_github_portfolio(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, target_id=target_id,
        )
        if response.status_code != 200:
            raise BackendError("GITHUB_CACHE_UNAVAILABLE", "GitHub analytics are temporarily unavailable.", 503)
        record = _cache_record(_first(response))
        if record is None or not record.published:
            raise BackendError("PROFILE_NOT_AVAILABLE", "The requested profile is unavailable.", 404)
        if normalize_github_username(profile.github_url) != record.github_username.casefold():
            raise BackendError("PROFILE_NOT_AVAILABLE", "The requested profile is unavailable.", 404)
        return record

    async def upsert(self, gateway: SupabaseGateway, *, user: AuthenticatedUser, username: str, account_id: int,
                     analytics: dict[str, Any], fetched_at: datetime, published: bool) -> None:
        response = await gateway.write_github_portfolio_cache(
            owner_id=user.user_id, access_token=user.access_token, github_username=username,
            github_account_id=account_id, analytics=analytics, fetched_at=fetched_at.isoformat(), published=published,
        )
        if response.status_code not in {200, 201}:
            raise BackendError("GITHUB_CACHE_WRITE_FAILED", "GitHub analytics could not be saved.", 503)

    async def set_published(self, gateway: SupabaseGateway, *, user: AuthenticatedUser, published: bool) -> bool:
        response = await gateway.set_github_portfolio_publication(owner_id=user.user_id, access_token=user.access_token, published=published)
        if response.status_code not in {200, 204}:
            raise BackendError("GITHUB_CACHE_WRITE_FAILED", "GitHub analytics publication could not be updated.", 503)
        return bool(response.json()) if response.content else True

    async def disconnect(self, gateway: SupabaseGateway, user: AuthenticatedUser) -> None:
        profile_response = await gateway.user_request(
            access_token=user.access_token, method="PATCH", schema="studos_v2", table="profiles",
            params={"auth_user_id": f"eq.{user.user_id}"}, json_body={"github_url": None},
            headers={"Prefer": "return=minimal"},
        )
        if profile_response.status_code not in {200, 204}:
            raise BackendError("GITHUB_DISCONNECT_FAILED", "The GitHub profile association could not be removed.", 503)
        await self.delete_cache(gateway, user)

    async def delete_cache(self, gateway: SupabaseGateway, user: AuthenticatedUser) -> None:
        response = await gateway.delete_github_portfolio_cache(owner_id=user.user_id, access_token=user.access_token)
        if response.status_code not in {200, 204}:
            raise BackendError("GITHUB_CACHE_WRITE_FAILED", "The GitHub cache could not be removed.", 503)

    async def invalidate(self, gateway: SupabaseGateway, user: AuthenticatedUser) -> None:
        # An account URL edit should invalidate the previous cache while
        # preserving the newly selected profile association.
        await self.delete_cache(gateway, user)


def normalize_github_username(value: str | None) -> str | None:
    if not value or not value.strip():
        return None
    from urllib.parse import urlsplit
    from re import fullmatch

    candidate = value.strip()
    if "://" in candidate or candidate.lower().startswith("github.com"):
        parsed = urlsplit(candidate if "://" in candidate else f"https://{candidate}")
        if parsed.scheme != "https" or parsed.hostname not in {"github.com", "www.github.com"} or parsed.port not in {None, 443}:
            return None
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            return None
        parts = [part for part in parsed.path.split("/") if part]
        if len(parts) != 1:
            return None
        candidate = parts[0]
    if not fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?", candidate):
        return None
    return candidate.casefold()


def _first(response: httpx.Response) -> dict[str, Any] | None:
    try:
        value = response.json()
    except ValueError:
        return None
    if isinstance(value, list):
        value = value[0] if value else None
    return value if isinstance(value, dict) else None


def _cache_record(value: dict[str, Any] | None) -> CacheRecord | None:
    if not value:
        return None
    try:
        fetched_at = datetime.fromisoformat(str(value["fetched_at"]).replace("Z", "+00:00"))
        if fetched_at.tzinfo is None:
            fetched_at = fetched_at.replace(tzinfo=timezone.utc)
        analytics = GitHubAnalytics.model_validate(value["analytics"])
        username = str(value["github_username"])
        account_id = int(value["github_account_id"])
        if normalize_github_username(username) != username.casefold() or account_id <= 0:
            return None
        return CacheRecord(username, account_id, analytics, fetched_at.astimezone(timezone.utc), value.get("published") is True)
    except (KeyError, TypeError, ValueError):
        return None


def _optional_text(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None
