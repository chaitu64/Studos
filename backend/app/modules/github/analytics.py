from __future__ import annotations

import asyncio
from collections import Counter
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlsplit

from backend.app.core.config import Settings
from backend.app.modules.github.client import GitHubClient
from backend.app.modules.github.schemas import GitHubAnalytics


async def collect_analytics(username: str, settings: Settings, client: GitHubClient) -> tuple[int, str, dict[str, Any]]:
    warnings: list[str] = []
    limits = await client.rate_limit()
    if limits is None:
        warnings.append("GitHub rate-limit details are unavailable; the configured request budget still applies.")

    user = await client.get_user(username)
    canonical_username = user["login"]
    account_id = user["id"]
    reported_total = _integer_or_none(user.get("public_repos"))
    repos, _, listing_complete, listing_warnings = await client.list_repositories(canonical_username)
    warnings.extend(listing_warnings)

    forks = [row for row in repos if row.get("fork") is True]
    non_forks = [row for row in repos if row.get("fork") is not True]
    archived = [row for row in repos if row.get("archived") is True]
    primary = Counter(row["language"] for row in non_forks if isinstance(row.get("language"), str) and row["language"])
    language_targets = non_forks[:settings.github_max_language_repositories]
    # Preserve enough of the shared budget for per-repository commit and event stages.
    client.reserve_requests(settings.github_max_commit_repositories + 3)
    if len(non_forks) > len(language_targets):
        warnings.append(f"Language analysis covers {len(language_targets)} of {len(non_forks)} public non-fork repositories.")

    async def get_languages(row: dict[str, Any]) -> tuple[int, dict[str, int] | None]:
        owner = row.get("owner") if isinstance(row.get("owner"), dict) else {}
        name = row.get("name")
        if not isinstance(owner.get("login"), str) or not isinstance(name, str):
            return row["id"], None
        try:
            return row["id"], await client.repository_languages(owner["login"], name)
        except Exception:
            return row["id"], None

    language_results = await asyncio.gather(*(get_languages(row) for row in language_targets))
    languages_by_id = dict(language_results)
    presence: Counter[str] = Counter()
    language_bytes: Counter[str] = Counter()
    for languages in languages_by_id.values():
        if languages is None:
            continue
        for language, size in languages.items():
            if size > 0:
                presence[language] += 1
                language_bytes[language] += size
    analyzed_count = sum(value is not None for value in languages_by_id.values())
    if analyzed_count < len(language_targets):
        warnings.append("Some repository language endpoints were unavailable; missing values remain unmeasured.")

    client.reserve_requests(3)
    contribution_targets = [row for row in non_forks if not row.get("archived")][:settings.github_max_commit_repositories]
    async def get_commits(row: dict[str, Any]) -> tuple[int, int | None]:
        owner = row.get("owner") if isinstance(row.get("owner"), dict) else {}
        name = row.get("name")
        if not isinstance(owner.get("login"), str) or not isinstance(name, str):
            return row["id"], None
        try:
            count = await client.repository_commit_count(owner["login"], name, canonical_username, row.get("default_branch"))
            return row["id"], count
        except Exception:
            return row["id"], None

    commit_results = dict(await asyncio.gather(*(get_commits(row) for row in contribution_targets)))

    client.reserve_requests(0)
    try:
        events, _ = await client.public_events(canonical_username)
    except Exception:
        events = None
    event_days: Counter[str] = Counter()
    event_types: Counter[str] = Counter()
    repository_events: Counter[str] = Counter()
    if events is not None:
        for event in events:
            actor = event.get("actor") if isinstance(event.get("actor"), dict) else {}
            created = event.get("created_at")
            event_type = event.get("type")
            repo_data = event.get("repo") if isinstance(event.get("repo"), dict) else {}
            if str(actor.get("login", "")).casefold() != canonical_username.casefold() or not isinstance(created, str):
                continue
            try:
                day = datetime.fromisoformat(created.replace("Z", "+00:00")).date().isoformat()
            except ValueError:
                continue
            event_days[day] += 1
            if isinstance(event_type, str):
                event_types[event_type] += 1
            if isinstance(repo_data.get("name"), str):
                repository_events[repo_data["name"]] += 1
    months: Counter[str] = Counter()
    for day, count in event_days.items():
        months[day[:7]] += count
    days_sorted = sorted(event_days)
    daily = {
        "available": events is not None, "source": "GitHub public events API; recent limited sample, not a contribution calendar",
        "range_start": days_sorted[0] if days_sorted else None, "range_end": days_sorted[-1] if days_sorted else None,
        "events_collected": sum(event_days.values()) if events is not None else None,
        "observed_active_days": len(days_sorted) if events is not None else None,
        "days": [{"date": day, "events": event_days[day]} for day in days_sorted],
    }
    monthly = {
        "available": events is not None, "source": "Recent public event sample; event counts, not contributions",
        "range_start": min(months) if months else None, "range_end": max(months) if months else None,
        "months": [{"month": month, "events": months[month]} for month in sorted(months)],
    }

    total_bytes = sum(language_bytes.values())
    distribution = [
        {"language": name, "bytes": size, "percentage": round(size * 100 / total_bytes, 2)}
        for name, size in sorted(language_bytes.items(), key=lambda pair: (-pair[1], pair[0]))
    ] if total_bytes else []

    summaries: list[dict[str, Any]] = []
    matrix: list[dict[str, Any]] = []
    for row in repos:
        url = row.get("html_url")
        if not isinstance(url, str) or urlsplit(url).scheme != "https" or urlsplit(url).hostname != "github.com":
            continue
        topic_list = row.get("topics") if isinstance(row.get("topics"), list) else []
        languages = languages_by_id.get(row["id"])
        summaries.append({
            "id": row["id"], "name": str(row.get("name") or ""), "full_name": str(row.get("full_name") or ""),
            "description": row.get("description") if isinstance(row.get("description"), str) else None,
            "html_url": url, "homepage": _https_url(row.get("homepage")),
            "primary_language": row.get("language") if isinstance(row.get("language"), str) else None,
            "stars": _integer_or_none(row.get("stargazers_count")), "forks": _integer_or_none(row.get("forks_count")),
            "is_fork": row.get("fork") is True, "default_branch": _text(row.get("default_branch")),
            "created_at": row.get("created_at"), "updated_at": row.get("updated_at"), "pushed_at": row.get("pushed_at"),
            "topics": [item for item in topic_list if isinstance(item, str)], "archived": row.get("archived") is True,
        })
        matrix.append({
            "repository_id": row["id"], "repository_name": str(row.get("name") or ""),
            "languages": sorted(language for language, size in (languages or {}).items() if size > 0),
            "bytes_by_language": languages or {}, "primary_language": _text(row.get("language")),
            "analysis_status": "analyzed" if languages is not None else "failed" if row["id"] in languages_by_id else "not_analyzed",
            "personal_default_branch_commits": commit_results.get(row["id"]),
        })

    measured_commits = [(row, commit_results[row["id"]]) for row in contribution_targets if commit_results.get(row["id"]) is not None]
    contributions = {
        "available": bool(measured_commits),
        "source": "Per-repository commits endpoint with author filter and default branch; sampled repositories only",
        "query_match_count": None,
        "account_attributed_commits_in_sample": sum(count for _, count in measured_commits) if measured_commits else None,
        "sample_size": len(measured_commits) if measured_commits else None,
        "repositories_in_sample": [{"repository": str(row.get("full_name") or row.get("name")), "commits_in_sample": count} for row, count in measured_commits],
        "sample_date_start": None, "sample_date_end": None, "default_branch_commit_totals": None,
    }
    if events is None:
        warnings.append("Recent public event activity is unavailable; missing activity is not inactivity.")
    if not measured_commits:
        warnings.append("Default-branch personal commit counts are unavailable for the sampled repositories.")
    if reported_total is not None and len(repos) < reported_total:
        warnings.append("Only a subset of public repositories was collected under the configured repository limit.")

    coverage_complete = listing_complete and len(non_forks) <= len(language_targets) and analyzed_count == len(language_targets)
    profile = {
        "account_id": account_id, "username": canonical_username, "display_name": _text(user.get("name")),
        "avatar_url": _https_url(user.get("avatar_url")), "bio": _text(user.get("bio")),
        "profile_url": f"https://github.com/{canonical_username}", "public_repositories": reported_total,
        "followers": _integer_or_none(user.get("followers")), "following": _integer_or_none(user.get("following")),
        "created_at": user.get("created_at"),
    }
    most_primary = _first(primary)
    most_present = _first(presence)
    most_bytes = _first(language_bytes)
    most_starred = max(summaries, key=lambda item: item["stars"] if item["stars"] is not None else -1, default=None)
    insights = []
    if most_primary: insights.append({"kind": "primary_language", "title": "Most common primary language", "detail": f"{most_primary[0]} is GitHub's primary label on {most_primary[1]} listed non-fork repositories."})
    if most_present: insights.append({"kind": "language_presence", "title": "Most frequent language", "detail": f"{most_present[0]} appears in {most_present[1]} analyzed repositories."})
    if most_bytes and total_bytes: insights.append({"kind": "language_composition", "title": "Largest analyzed code share", "detail": f"{most_bytes[0]} accounts for {round(most_bytes[1] * 100 / total_bytes, 1)}% of measured language bytes."})
    if most_starred and most_starred["stars"] is not None and most_starred["stars"] > 0: insights.append({"kind": "repository_stars", "title": "Most starred repository", "detail": f"{most_starred['name']} has {most_starred['stars']} stars."})
    most_commits = max(measured_commits, key=lambda pair: pair[1], default=None)
    if most_commits and most_commits[1] > 0: insights.append({"kind": "sampled_commits", "title": "Most matched commits in the sample", "detail": f"{most_commits[0].get('name')} has {most_commits[1]} author-matched commits on its default branch."})
    recently_updated = sorted((item for item in summaries if item.get("pushed_at")), key=lambda item: item["pushed_at"], reverse=True)[:3]
    if recently_updated: insights.append({"kind": "recent_projects", "title": "Recently pushed projects", "detail": ", ".join(item["name"] for item in recently_updated)})
    if len(language_bytes) > 1: insights.append({"kind": "technical_exposure", "title": "Technology exposure", "detail": f"Measured language data spans {len(language_bytes)} languages across {analyzed_count} successfully analyzed public non-fork repositories."})

    generated_at = datetime.now(timezone.utc)
    document = GitHubAnalytics(
        schema_version=2, generated_at=generated_at, profile=profile,
        overview={"github_username": canonical_username, "public_repositories": reported_total,
                 "stars_received": _sum_known(item["stars"] for item in summaries), "forks_received": _sum_known(item["forks"] for item in summaries),
                 "languages_used": len(language_bytes) if analyzed_count else None},
        repository_counts={"public_repositories_reported": reported_total, "public_repositories_listed": len(summaries),
                           "owned_non_fork_repositories": len(non_forks), "forked_repositories": len(forks),
                           "archived_repositories": len(archived), "repository_listing_complete": listing_complete},
        primary_languages=[{"language": name, "repositories": count} for name, count in sorted(primary.items(), key=lambda pair: (-pair[1], pair[0]))],
        language_project_counts=[{"language": name, "repositories": count} for name, count in sorted(presence.items(), key=lambda pair: (-pair[1], pair[0]))],
        language_distribution=distribution, daily_activity=daily, monthly_activity=monthly, personal_contributions=contributions,
        analysis_coverage={"eligible_non_fork_repositories": len(non_forks), "language_repositories_analyzed": analyzed_count,
                          "repository_listing_complete": listing_complete, "language_analysis_complete": coverage_complete,
                          "request_budget": client.request_budget, "requests_used": client.requests_used},
        source_metadata={"provider": "GitHub REST API", "api_version": "2022-11-28", "fetched_at": generated_at,
                         "repository_population": "Public repositories owned by this account; metrics include owned forks unless stated otherwise",
                         "language_population": "Successfully analyzed public non-fork repositories"},
        warnings=list(dict.fromkeys(warnings)), repositories=summaries, projects=summaries, technology_matrix=matrix,
        contribution_calendar={"available": False, "source": "unavailable", "collected_at": generated_at, "days": []},
        recent_event_types=dict(event_types), recent_repository_events=dict(repository_events), technical_insights=insights,
    )
    return account_id, canonical_username, document.model_dump(mode="json")


def _first(values: Counter[str]) -> tuple[str, int] | None:
    return values.most_common(1)[0] if values else None


def _integer(value: Any) -> int:
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else 0


def _integer_or_none(value: Any) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None


def _sum_known(values) -> int | None:
    observed = [value for value in values if value is not None]
    return sum(observed) if observed else None


def _text(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _https_url(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    parsed = urlsplit(value)
    return value if parsed.scheme == "https" and parsed.hostname else None
