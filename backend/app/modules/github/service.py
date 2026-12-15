from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote

import httpx

from backend.app.core.config import Settings
from backend.app.core.exceptions import BackendError
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.github.analytics import collect_analytics
from backend.app.modules.github.cache import TemporaryAnalyticsCache, TemporaryAnalyticsEntry
from backend.app.modules.github.client import GitHubClient
from backend.app.modules.github.exceptions import GitHubError
from backend.app.modules.github.repository import CacheRecord, GitHubCacheRepository, normalize_github_username
from backend.app.modules.github.schemas import CachedAnalytics, GitHubAnalytics, PublicAnalytics
from backend.app.modules.profile.service import AuthenticatedUser

CACHE_TTL = timedelta(hours=24)


class GitHubAnalyticsService:
    def __init__(self, settings: Settings, repository: GitHubCacheRepository | None = None, temporary_cache: TemporaryAnalyticsCache | None = None):
        self.settings = settings
        self.repository = repository or GitHubCacheRepository()
        self.temporary_cache = temporary_cache or TemporaryAnalyticsCache(
            settings.github_analytics_cache_max_entries, settings.github_analytics_cache_ttl_seconds
        )
        self._user_locks: dict[str, asyncio.Lock] = {}
        self._user_lock_refs: dict[str, int] = {}
        self._lock_guard = asyncio.Lock()

    async def owner_analytics(self, user: AuthenticatedUser, gateway: SupabaseGateway) -> CachedAnalytics:
        profile = await self.repository.profile(gateway, owner_id=user.user_id, token=user.access_token)
        if profile is None:
            raise BackendError("PROFILE_NOT_AVAILABLE", "Your profile could not be loaded.", 404)
        current_username = normalize_github_username(profile.github_url)
        if not current_username:
            self.temporary_cache.invalidate_user(user.user_id)
        else:
            self.temporary_cache.retain_linked_username(user.user_id, current_username)
            temporary = self.temporary_cache.get(user.user_id, current_username)
            if temporary:
                return self._temporary_cached(temporary, current_username)
        record = await self.repository.owner_cache(gateway, user)

        if record and (current_username is None or current_username != record.github_username.casefold()):
            # Never render an old account's analytics under a newly linked URL.
            if self.settings.github_analytics_writes_enabled:
                await self.repository.invalidate(gateway, user)
            record = None
        if not current_username:
            if profile.github_url:
                return self._empty("invalid_url", notice="Use a GitHub profile URL such as https://github.com/username.")
            return self._empty("not_connected", refresh_available=self.settings.github_analytics_analysis_enabled)
        if record is None:
            return self._empty("not_synced", username=current_username, refresh_available=self.settings.github_analytics_analysis_enabled)
        return self._cached(record, current_username)

    async def public_analytics(self, viewer: AuthenticatedUser, target_id: str, gateway: SupabaseGateway) -> PublicAnalytics:
        if viewer.user_id == target_id:
            raise BackendError("NOT_FOUND", "The requested resource was not found.", 404)
        profile = await self.repository.profile(gateway, owner_id=target_id, token=viewer.access_token)
        if profile is None:
            raise BackendError("PROFILE_NOT_AVAILABLE", "The requested profile is unavailable.", 404)
        record = await self.repository.public_cache(gateway, viewer=viewer, target_id=target_id, profile=profile)
        age = _now() - record.fetched_at
        return PublicAnalytics(
            analytics=record.analytics,
            github_username=record.github_username,
            github_profile_url=f"https://github.com/{quote(record.github_username, safe='')}",
            fetched_at=record.fetched_at,
            cache_state="fresh" if timedelta(seconds=-300) <= age <= CACHE_TTL else "stale",
        )

    async def refresh(self, user: AuthenticatedUser, gateway: SupabaseGateway, client: httpx.AsyncClient) -> CachedAnalytics:
        if not self.settings.github_analytics_writes_enabled:
            raise BackendError("GITHUB_REFRESH_DISABLED", "GitHub analytics refresh is not enabled on this backend.", 503)
        async with self._user_lock(user.user_id):
            profile = await self.repository.profile(gateway, owner_id=user.user_id, token=user.access_token)
            if profile is None:
                raise BackendError("PROFILE_NOT_AVAILABLE", "Your profile could not be loaded.", 404)
            username = normalize_github_username(profile.github_url)
            if not username:
                raise BackendError("GITHUB_URL_INVALID", "Add a valid HTTPS GitHub profile URL before synchronizing.", 422)

            record = await self.repository.owner_cache(gateway, user)
            if record and username != record.github_username.casefold():
                await self.repository.invalidate(gateway, user)
                record = None

            now = _now()
            if record:
                cooldown_until = record.fetched_at + timedelta(seconds=self.settings.github_refresh_cooldown_seconds)
                if cooldown_until > now:
                    return self._cached(record, username, refresh_available=False, cooldown_until=cooldown_until)

            github = GitHubClient(self.settings, client)
            try:
                account_id, canonical_username, analytics = await collect_analytics(username, self.settings, github)
                latest_profile = await self.repository.profile(gateway, owner_id=user.user_id, token=user.access_token)
                if latest_profile is None or normalize_github_username(latest_profile.github_url) != username:
                    await self.repository.invalidate(gateway, user)
                    raise BackendError("GITHUB_ACCOUNT_CHANGED", "The linked GitHub account changed during refresh. Try again.", 409)
                old_same_account = bool(record and record.github_account_id == account_id and record.github_username.casefold() == canonical_username.casefold())
                fetched_at = _now()
                await self.repository.upsert(
                    gateway, user=user, username=canonical_username, account_id=account_id, analytics=analytics,
                    fetched_at=fetched_at, published=record.published if old_same_account and record else False,
                )
                new_record = CacheRecord(canonical_username, account_id, GitHubAnalytics.model_validate(analytics), fetched_at,
                                         record.published if old_same_account and record else False)
                return self._cached(new_record, canonical_username)
            except BackendError as exc:
                if exc.code == "GITHUB_ACCOUNT_CHANGED":
                    raise
                if record and exc.status_code != 404:
                    return self._cached(record, username, state="stale", refresh_available=False,
                                        notice="GitHub could not refresh right now. Showing the last saved synchronization.")
                raise
            except Exception as exc:
                if record:
                    return self._cached(record, username, state="stale", refresh_available=False,
                                        notice="GitHub could not refresh right now. Showing the last saved synchronization.")
                if isinstance(exc, GitHubError):
                    raise
                raise BackendError("GITHUB_SYNC_FAILED", "GitHub analytics could not be synchronized.", 502) from exc

    async def analyze(self, user: AuthenticatedUser, gateway: SupabaseGateway, client: httpx.AsyncClient) -> CachedAnalytics:
        """Collect public GitHub data for the owner without writing to Supabase cache tables."""
        if not self.settings.github_analytics_analysis_enabled:
            raise BackendError("GITHUB_ANALYSIS_DISABLED", "GitHub analytics are unavailable on this backend.", 503)
        async with self._user_lock(user.user_id):
            profile = await self.repository.profile(gateway, owner_id=user.user_id, token=user.access_token)
            if profile is None:
                raise BackendError("PROFILE_NOT_AVAILABLE", "Your profile could not be loaded.", 404)
            username = normalize_github_username(profile.github_url)
            if not username:
                self.temporary_cache.invalidate_user(user.user_id)
                raise BackendError("GITHUB_URL_INVALID", "Add a valid HTTPS GitHub profile URL before analysis.", 422)
            old = self.temporary_cache.get(user.user_id, username)
            now = _now()
            if old and old.age() < timedelta(seconds=self.settings.github_refresh_cooldown_seconds):
                result = self._temporary_cached(old, username)
                result.refresh_available = False
                result.refresh_cooldown_until = old.fetched_at + timedelta(seconds=self.settings.github_refresh_cooldown_seconds)
                return result
            try:
                account_id, canonical, analytics = await collect_analytics(username, self.settings, GitHubClient(self.settings, client))
                latest_profile = await self.repository.profile(gateway, owner_id=user.user_id, token=user.access_token)
                if latest_profile is None or normalize_github_username(latest_profile.github_url) != username:
                    self.temporary_cache.invalidate_user(user.user_id)
                    raise BackendError("GITHUB_ACCOUNT_CHANGED", "The linked GitHub account changed during analysis. Try again.", 409)
                validated = GitHubAnalytics.model_validate(analytics).model_dump(mode="json")
                entry = TemporaryAnalyticsEntry(user.user_id, account_id, canonical, _now(), validated)
                self.temporary_cache.put(entry)
                return self._temporary_cached(entry, canonical)
            except BackendError:
                raise
            except Exception as exc:
                if old:
                    stale = self._temporary_cached(old, username, state="stale", refresh_available=False,
                                                   notice="GitHub could not refresh. Showing the last temporary analysis.")
                    return stale
                if isinstance(exc, GitHubError):
                    raise
                raise BackendError("GITHUB_ANALYSIS_FAILED", "GitHub analytics could not be analyzed.", 502) from exc

    async def set_publication(self, user: AuthenticatedUser, gateway: SupabaseGateway, published: bool) -> CachedAnalytics:
        if not self.settings.github_analytics_writes_enabled:
            raise BackendError("GITHUB_PUBLICATION_DISABLED", "GitHub analytics publication is not enabled on this backend.", 503)
        profile = await self.repository.profile(gateway, owner_id=user.user_id, token=user.access_token)
        username = normalize_github_username(profile.github_url if profile else None)
        record = await self.repository.owner_cache(gateway, user)
        if not record or not username or username != record.github_username.casefold():
            raise BackendError("GITHUB_ANALYTICS_NOT_READY", "Synchronize the currently linked GitHub account before changing publication.", 409)
        await self.repository.set_published(gateway, user=user, published=published)
        updated = CacheRecord(record.github_username, record.github_account_id, record.analytics, record.fetched_at, published)
        return self._cached(updated, username)

    async def disconnect(self, user: AuthenticatedUser, gateway: SupabaseGateway) -> dict[str, bool]:
        if not self.settings.github_analytics_writes_enabled:
            raise BackendError("GITHUB_DISCONNECT_DISABLED", "GitHub disconnect is not enabled on this backend.", 503)
        async with self._user_lock(user.user_id):
            await self.repository.disconnect(gateway, user)
            self.temporary_cache.invalidate_user(user.user_id)
        return {"disconnected": True}

    @asynccontextmanager
    async def _user_lock(self, user_id: str):
        async with self._lock_guard:
            lock = self._user_locks.setdefault(user_id, asyncio.Lock())
            self._user_lock_refs[user_id] = self._user_lock_refs.get(user_id, 0) + 1
        acquired = False
        try:
            await lock.acquire()
            acquired = True
            yield
        finally:
            if acquired:
                lock.release()
            async with self._lock_guard:
                remaining = self._user_lock_refs[user_id] - 1
                if remaining == 0:
                    self._user_lock_refs.pop(user_id, None)
                    self._user_locks.pop(user_id, None)
                else:
                    self._user_lock_refs[user_id] = remaining

    def _empty(self, state: str, username: str | None = None, *, refresh_available: bool | None = None,
               notice: str | None = None) -> CachedAnalytics:
        return CachedAnalytics(
            analytics=None,
            github_username=username,
            github_profile_url=f"https://github.com/{quote(username, safe='')}" if username else None,
            github_account_id=None, fetched_at=None, published=False, cache_state=state,
            write_actions_enabled=self.settings.github_analytics_writes_enabled,
            refresh_available=self.settings.github_analytics_analysis_enabled if refresh_available is None else refresh_available,
            notice=notice,
        )

    def _cached(self, record: CacheRecord, linked_username: str, *, state: str | None = None,
                refresh_available: bool | None = None, cooldown_until: datetime | None = None,
                notice: str | None = None) -> CachedAnalytics:
        age = _now() - record.fetched_at
        cache_state = state or ("fresh" if timedelta(seconds=-300) <= age <= CACHE_TTL else "stale")
        available = self.settings.github_analytics_analysis_enabled and (age >= timedelta(seconds=self.settings.github_refresh_cooldown_seconds))
        return CachedAnalytics(
            analytics=record.analytics,
            github_username=linked_username,
            github_profile_url=f"https://github.com/{quote(linked_username, safe='')}",
            github_account_id=record.github_account_id, fetched_at=record.fetched_at, published=record.published,
            cache_state=cache_state, write_actions_enabled=self.settings.github_analytics_writes_enabled,
            refresh_available=available if refresh_available is None else refresh_available,
            refresh_cooldown_until=cooldown_until,
            notice=notice,
        )

    def _temporary_cached(self, entry: TemporaryAnalyticsEntry, linked_username: str, *, state: str | None = None,
                          refresh_available: bool | None = None, notice: str | None = None) -> CachedAnalytics:
        age = entry.age()
        cache_state = state or ("fresh" if age <= self.temporary_cache.ttl else "stale")
        available = self.settings.github_analytics_analysis_enabled and age >= timedelta(seconds=self.settings.github_refresh_cooldown_seconds)
        return CachedAnalytics(
            analytics=GitHubAnalytics.model_validate(entry.analytics), github_username=linked_username,
            github_profile_url=f"https://github.com/{quote(linked_username, safe='')}", github_account_id=entry.account_id,
            fetched_at=entry.fetched_at, published=False, cache_state=cache_state, write_actions_enabled=self.settings.github_analytics_writes_enabled,
            refresh_available=available if refresh_available is None else refresh_available, notice=notice, temporary=True,
        )


def _now() -> datetime:
    return datetime.now(timezone.utc)
