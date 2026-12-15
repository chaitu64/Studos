from __future__ import annotations

import asyncio
import json
import time
import unittest
from collections import Counter
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import httpx

from backend.app.core.config import Settings
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.github.analytics import collect_analytics
from backend.app.modules.github.cache import TemporaryAnalyticsCache, TemporaryAnalyticsEntry
from backend.app.modules.github.client import GITHUB_API, GitHubClient
from backend.app.modules.github.exceptions import GitHubRateLimited
from backend.app.modules.github.repository import CacheRecord, ProfileLink, GitHubCacheRepository, normalize_github_username
from backend.app.modules.github.schemas import GitHubAnalytics
from backend.app.modules.github.service import GitHubAnalyticsService
from backend.app.modules.profile.service import AuthenticatedUser
from backend.app.modules.profile.authorization import ProfileAuthorizationService

USER_ID = "25e5b306-b234-4a7a-a87a-f33734bd1234"
OTHER_ID = "5fcebd5a-45f6-4bd9-848b-221fa8d569ef"
TOKEN = "session-token"


def settings(**changes) -> Settings:
    base = dict(
        environment="test", supabase_url="https://project.supabase.test", supabase_publishable_key="publishable",
        supabase_service_role_key="server-only-service-key", github_request_budget=35,
        github_request_budget_authenticated=150, github_max_repository_pages=4,
        github_max_language_repositories=20, github_max_request_concurrency=2,
        github_refresh_cooldown_seconds=900, github_analytics_writes_enabled=True,
    )
    base.update(changes)
    return Settings(**base)


def analytics_document() -> dict:
    return GitHubAnalytics(
        overview={"github_username": "OctoUser", "public_repositories": 0, "stars_received": 0, "forks_received": 0, "languages_used": 0},
        repository_counts={"public_repositories_reported": 0, "public_repositories_listed": 0, "owned_non_fork_repositories": 0, "forked_repositories": 0, "repository_listing_complete": True},
        primary_languages=[], language_project_counts=[], language_distribution=[],
        daily_activity={"available": False, "source": "test", "range_start": None, "range_end": None, "events_collected": None, "observed_active_days": None, "days": []},
        monthly_activity={"available": False, "source": "test", "range_start": None, "range_end": None, "months": []},
        personal_contributions={"available": False, "source": "test", "query_match_count": None, "account_attributed_commits_in_sample": None, "sample_size": None, "repositories_in_sample": [], "sample_date_start": None, "sample_date_end": None, "default_branch_commit_totals": None},
        analysis_coverage={"eligible_non_fork_repositories": 0, "language_repositories_analyzed": 0, "repository_listing_complete": True, "language_analysis_complete": True, "request_budget": 35, "requests_used": 1},
        source_metadata={"provider": "GitHub REST API", "api_version": "2022-11-28", "fetched_at": datetime.now(timezone.utc).isoformat(), "repository_population": "test", "language_population": "test"},
        warnings=[], repositories=[],
    ).model_dump(mode="json")


def repo(repo_id: int, name: str, *, fork: bool = False, private: bool = False, language: str | None = "Python", owner: str = "OctoUser", stars: int = 0, forks: int = 0) -> dict:
    return {"id": repo_id, "name": name, "full_name": f"{owner}/{name}", "description": "Public sample project", "html_url": f"https://github.com/{owner}/{name}", "homepage": None,
            "language": language, "stargazers_count": stars, "forks_count": forks, "fork": fork, "private": private,
            "owner": {"login": owner}, "default_branch": "main", "created_at": "2024-01-01T00:00:00Z", "updated_at": "2026-01-01T00:00:00Z"}


class GitHubAnalyticsTests(unittest.TestCase):
    def test_url_validation_and_username_normalization(self) -> None:
        accepted = {
            "https://github.com/Octo-User/": "octo-user",
            "https://www.github.com/Chaitu64": "chaitu64",
            "chaitu64": "chaitu64",
        }
        for value, expected in accepted.items():
            self.assertEqual(normalize_github_username(value), expected)
        for value in (
            "http://github.com/user", "https://github.com/user/repo", "https://evil.test/user",
            "https://github.com@evil.test/user", "https://github.com/user?tab=repo", "https://github.com/-invalid",
        ):
            self.assertIsNone(normalize_github_username(value), value)

    def test_repository_pagination_deduplicates_and_filters_private_or_non_owned(self) -> None:
        first = [repo(index, f"repo-{index}") for index in range(100)]
        second = [first[-1], repo(100, "new-repo"), repo(101, "private", private=True), repo(102, "member", owner="OtherUser")]
        calls: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            calls.append(request.url.params.get("page", ""))
            return httpx.Response(200, json=first if request.url.params.get("page") == "1" else second)

        async def run():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
                return await GitHubClient(settings(github_max_repositories=500), http).list_repositories("OctoUser")

        repositories, _, complete, _ = asyncio.run(run())
        self.assertEqual(calls, ["1", "2"])
        self.assertEqual(len(repositories), 101)
        self.assertEqual(len({row["id"] for row in repositories}), 101)
        self.assertTrue(complete)
        self.assertNotIn(101, {row["id"] for row in repositories})
        self.assertNotIn(102, {row["id"] for row in repositories})

    def test_analytics_aggregates_language_bytes_and_account_attributed_commits(self) -> None:
        repositories = [repo(1, "one", language="Python", stars=4, forks=1), repo(2, "forked", fork=True, language="Rust", stars=2), repo(3, "three", language="TypeScript", stars=5, forks=2)]
        user_events = [
            {"actor": {"login": "OctoUser"}, "created_at": "2026-04-01T10:00:00Z", "type": "PushEvent"},
            {"actor": {"login": "OctoUser"}, "created_at": "2026-04-01T11:00:00Z", "type": "CreateEvent"},
            {"actor": {"login": "someone-else"}, "created_at": "2026-04-02T11:00:00Z", "type": "PushEvent"},
        ]
        def handler(request: httpx.Request) -> httpx.Response:
            path = request.url.path
            if path == "/rate_limit": return httpx.Response(200, json={"resources": {"core": {"remaining": 100}}})
            if path == "/users/octouser": return httpx.Response(200, json={"id": 987, "login": "OctoUser", "name": "Octo", "followers": 3, "following": 4, "public_repos": 3})
            if path == "/users/OctoUser/repos": return httpx.Response(200, json=repositories)
            if path.endswith("/one/languages"): return httpx.Response(200, json={"Python": 60, "JavaScript": 40})
            if path.endswith("/three/languages"): return httpx.Response(200, json={"Python": 20, "TypeScript": 80})
            if path.endswith("/one/commits"): return httpx.Response(200, json=[{}], headers={"Link": '<https://api.github.com/repos/OctoUser/one/commits?page=3>; rel="last"'})
            if path.endswith("/three/commits"): return httpx.Response(200, json=[])
            if path.endswith("/events/public"): return httpx.Response(200, json=user_events)
            return httpx.Response(404)

        async def run():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
                client = GitHubClient(settings(), http)
                return await collect_analytics("octouser", settings(), client)

        account_id, username, result = asyncio.run(run())
        self.assertEqual((account_id, username), (987, "OctoUser"))
        self.assertEqual(result["overview"]["public_repositories"], 3)
        self.assertEqual(result["overview"]["stars_received"], 11)
        self.assertEqual(result["repository_counts"]["forked_repositories"], 1)
        self.assertEqual(result["repository_counts"]["owned_non_fork_repositories"], 2)
        self.assertEqual({row["language"]: row["repositories"] for row in result["language_project_counts"]}, {"Python": 2, "JavaScript": 1, "TypeScript": 1})
        self.assertEqual({row["language"]: row["bytes"] for row in result["language_distribution"]}, {"Python": 80, "JavaScript": 40, "TypeScript": 80})
        self.assertEqual(result["daily_activity"]["observed_active_days"], 1)
        self.assertEqual(result["personal_contributions"]["account_attributed_commits_in_sample"], 3)
        self.assertIsNone(result["personal_contributions"]["default_branch_commit_totals"])
        self.assertEqual(result["schema_version"], 2)
        self.assertEqual(result["technology_matrix"][0]["analysis_status"], "analyzed")
        self.assertEqual(result["profile"]["account_id"], 987)
        self.assertEqual(result["recent_event_types"], {"PushEvent": 1, "CreateEvent": 1})
        serialized = json.dumps(result)
        self.assertNotIn("private@example.invalid", serialized)
        self.assertNotIn("other@example.invalid", serialized)
        self.assertNotIn("forked/languages", serialized)

    def test_personal_commit_count_uses_link_last_page_and_handles_unavailable(self) -> None:
        async def run(headers, rows):
            async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200, json=rows, headers=headers))) as http:
                return await GitHubClient(settings(), http).repository_commit_count("owner", "repo", "owner", "main")
        self.assertEqual(asyncio.run(run({"Link": '<https://api.github.com/repos/owner/repo/commits?page=24>; rel="last"'}, [{}])), 24)
        self.assertEqual(asyncio.run(run({}, [])), 0)
        self.assertIsNone(asyncio.run(run({"Link": '<https://api.github.com/repos/owner/repo/commits?page=2>; rel="next"'}, [{}])))

    def test_missing_activity_and_contribution_data_stays_unavailable(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path == "/rate_limit": return httpx.Response(200, json={})
            if request.url.path == "/users/u": return httpx.Response(200, json={"id": 5, "login": "u", "public_repos": 0})
            if request.url.path == "/users/u/repos": return httpx.Response(200, json=[])
            if request.url.path.endswith("/events/public"): return httpx.Response(503)
            return httpx.Response(404)

        async def run():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
                return await collect_analytics("u", settings(), GitHubClient(settings(), http))
        _, _, result = asyncio.run(run())
        self.assertFalse(result["daily_activity"]["available"])
        self.assertIsNone(result["daily_activity"]["events_collected"])
        self.assertFalse(result["personal_contributions"]["available"])
        self.assertIsNone(result["personal_contributions"]["account_attributed_commits_in_sample"])

    def test_rate_limit_honors_headers_without_retrying(self) -> None:
        calls = 0
        def handler(request: httpx.Request) -> httpx.Response:
            nonlocal calls
            calls += 1
            return httpx.Response(429, headers={"Retry-After": "30", "X-RateLimit-Remaining": "0"})
        async def run():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
                with self.assertRaises(GitHubRateLimited) as context:
                    await GitHubClient(settings(), http).get_user("user")
                return context.exception
        error = asyncio.run(run())
        self.assertEqual(calls, 1)
        self.assertIsNotNone(error.retry_at)

    def test_cache_freshness_and_expired_cache_are_distinct(self) -> None:
        service = GitHubAnalyticsService(settings())
        document = GitHubAnalytics.model_validate(analytics_document())
        fresh = CacheRecord("OctoUser", 987, document, datetime.now(timezone.utc), False)
        stale = CacheRecord("OctoUser", 987, document, datetime.now(timezone.utc) - timedelta(hours=25), False)
        self.assertEqual(service._cached(fresh, "octouser").cache_state, "fresh")
        self.assertEqual(service._cached(stale, "octouser").cache_state, "stale")

    def test_changed_github_association_never_returns_old_cache(self) -> None:
        class Repo:
            async def profile(self, *_args, **_kwargs): return ProfileLink(USER_ID, "https://github.com/new-name", None)
            async def owner_cache(self, *_args, **_kwargs):
                return CacheRecord("old-name", 77, GitHubAnalytics.model_validate(analytics_document()), datetime.now(timezone.utc), True)
            async def invalidate(self, *_args, **_kwargs): raise AssertionError("Writes are disabled in this test.")

        async def run():
            return await GitHubAnalyticsService(settings(github_analytics_writes_enabled=False), Repo()).owner_analytics(AuthenticatedUser(USER_ID, TOKEN), object())
        result = asyncio.run(run())
        self.assertEqual(result.cache_state, "not_synced")
        self.assertIsNone(result.analytics)
        self.assertEqual(result.github_username, "new-name")

    def test_invalid_profile_url_is_distinct_from_unlinked_account(self) -> None:
        class Repo:
            async def profile(self, *_args, **_kwargs): return ProfileLink(USER_ID, "https://example.com/not-github", None)
            async def owner_cache(self, *_args, **_kwargs): return None

        async def run():
            return await GitHubAnalyticsService(settings(), Repo()).owner_analytics(AuthenticatedUser(USER_ID, TOKEN), object())
        result = asyncio.run(run())
        self.assertEqual(result.cache_state, "invalid_url")
        self.assertIsNotNone(result.notice)

    def test_per_user_lock_deduplicates_concurrent_refreshes_and_stale_fallback(self) -> None:
        record: CacheRecord | None = None
        profile = ProfileLink(USER_ID, "https://github.com/OctoUser", None)
        document = analytics_document()

        class Repo:
            async def profile(self, *_args, **_kwargs): return profile
            async def owner_cache(self, *_args, **_kwargs): return record
            async def upsert(self, _gateway, *, username, account_id, analytics, fetched_at, published, **_kwargs):
                nonlocal record
                record = CacheRecord(username, account_id, GitHubAnalytics.model_validate(analytics), fetched_at, published)
            async def invalidate(self, *_args, **_kwargs): raise AssertionError("No account change expected.")

        user = AuthenticatedUser(USER_ID, TOKEN)
        service = GitHubAnalyticsService(settings(), Repo())
        async def collect(*_args, **_kwargs):
            await asyncio.sleep(0.02)
            return 987, "OctoUser", document
        async def run_pair():
            async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200))) as client:
                with patch("backend.app.modules.github.service.collect_analytics", side_effect=collect) as collector:
                    first, second = await asyncio.gather(service.refresh(user, object(), client), service.refresh(user, object(), client))
                    return first, second, collector.await_count
        first, second, count = asyncio.run(run_pair())
        self.assertEqual(count, 1)
        self.assertEqual(first.github_username, "OctoUser")
        self.assertEqual(second.github_username, "octouser")

        old_record = CacheRecord("OctoUser", 987, GitHubAnalytics.model_validate(document), datetime.now(timezone.utc) - timedelta(hours=2), False)
        class FailingRepo(Repo):
            async def owner_cache(self, *_args, **_kwargs): return old_record
        stale_service = GitHubAnalyticsService(settings(), FailingRepo())
        async def fail(*_args, **_kwargs): raise RuntimeError("upstream unavailable")
        async def stale_run():
            async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200))) as client:
                with patch("backend.app.modules.github.service.collect_analytics", side_effect=fail):
                    return await stale_service.refresh(user, object(), client)
        stale_result = asyncio.run(stale_run())
        self.assertEqual(stale_result.cache_state, "stale")
        self.assertIn("last saved", stale_result.notice or "")


class PublicProfileAuthorizationTests(unittest.TestCase):
    def test_public_profile_access_stays_closed_without_visibility_contract(self) -> None:
        class Gateway:
            def __init__(self, blocked=False):
                self.blocked = blocked
                self.cache_reads = 0
            async def profile_blocked(self, **kwargs):
                self.asserted_ids = (kwargs["viewer_id"], kwargs["target_id"])
                return self.blocked

        async def run(blocked):
            gateway = Gateway(blocked)
            allowed = await ProfileAuthorizationService().can_view_profile(AuthenticatedUser(USER_ID, TOKEN), OTHER_ID, gateway)
            return gateway, allowed

        unblocked_gateway, allowed = asyncio.run(run(False))
        self.assertFalse(allowed, "No established profile visibility setting means deny by default.")
        self.assertEqual(unblocked_gateway.asserted_ids, (USER_ID, OTHER_ID))
        blocked_gateway, allowed = asyncio.run(run(True))
        self.assertFalse(allowed)
        self.assertEqual(blocked_gateway.asserted_ids, (USER_ID, OTHER_ID))


class CacheLifecycleTests(unittest.TestCase):
    def test_temporary_cache_is_bounded_owner_scoped_and_invalidates_old_accounts(self) -> None:
        cache = TemporaryAnalyticsCache(max_entries=2, ttl_seconds=60)
        now = datetime.now(timezone.utc)
        first = TemporaryAnalyticsEntry(USER_ID, 10, "alpha", now, analytics_document())
        cache.put(first)
        self.assertIs(cache.get(USER_ID, "ALPHA"), first)
        self.assertIsNone(cache.get(OTHER_ID, "alpha"))
        second = TemporaryAnalyticsEntry(USER_ID, 11, "beta", now, analytics_document())
        cache.put(second)
        self.assertIsNone(cache.get(USER_ID, "alpha"))
        cache.put(TemporaryAnalyticsEntry(OTHER_ID, 12, "gamma", now, analytics_document()))
        cache.put(TemporaryAnalyticsEntry("different-user", 13, "delta", now, analytics_document()))
        self.assertLessEqual(len(cache.entries), 2)

    def test_analyze_returns_temporary_owner_data_without_cache_table_writes(self) -> None:
        profile = ProfileLink(USER_ID, "https://github.com/OctoUser", None)
        class Repo:
            async def profile(self, *_args, **_kwargs): return profile
            async def owner_cache(self, *_args, **_kwargs): raise AssertionError("Analysis must not read persistent cache.")
            async def upsert(self, *_args, **_kwargs): raise AssertionError("Analysis must not write persistent cache.")

        service = GitHubAnalyticsService(settings(github_analytics_writes_enabled=False, github_refresh_cooldown_seconds=60), Repo())
        user = AuthenticatedUser(USER_ID, TOKEN)
        async def collect(*_args, **_kwargs): return 987, "OctoUser", analytics_document()
        async def run():
            async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200))) as http:
                with patch("backend.app.modules.github.service.collect_analytics", side_effect=collect) as mocked:
                    first = await service.analyze(user, object(), http)
                    second = await service.owner_analytics(user, object())
                    return first, second, mocked.await_count
        first, second, count = asyncio.run(run())
        self.assertEqual(count, 1)
        self.assertEqual(first.analytics.overview.github_username, "OctoUser")
        self.assertEqual(second.analytics.overview.github_username, "OctoUser")
        self.assertFalse(first.published)
        self.assertFalse(first.write_actions_enabled)

    def test_account_change_invalidation_deletes_cache_without_clearing_new_profile_url(self) -> None:
        class Gateway:
            user_request = AsyncMock()
            delete_github_portfolio_cache = AsyncMock(return_value=httpx.Response(204))

        async def run():
            gateway = Gateway()
            await GitHubCacheRepository().invalidate(gateway, AuthenticatedUser(USER_ID, TOKEN))
            return gateway

        gateway = asyncio.run(run())
        gateway.user_request.assert_not_awaited()
        gateway.delete_github_portfolio_cache.assert_awaited_once_with(owner_id=USER_ID, access_token=TOKEN)


if __name__ == "__main__":
    unittest.main()
