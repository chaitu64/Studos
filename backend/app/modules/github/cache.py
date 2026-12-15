from __future__ import annotations

import asyncio
from collections import OrderedDict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


@dataclass(frozen=True)
class TemporaryAnalyticsEntry:
    user_id: str
    account_id: int
    username: str
    fetched_at: datetime
    analytics: dict

    def age(self) -> timedelta:
        return datetime.now(timezone.utc) - self.fetched_at


class TemporaryAnalyticsCache:
    """Bounded process-local cache. Keys never cross authenticated owners."""

    def __init__(self, max_entries: int = 500, ttl_seconds: int = 86400):
        self.max_entries = max_entries
        self.ttl = timedelta(seconds=ttl_seconds)
        self.entries: OrderedDict[tuple[str, int], TemporaryAnalyticsEntry] = OrderedDict()
        self.latest: dict[tuple[str, str], tuple[str, int]] = {}
        self.locks: dict[str, asyncio.Lock] = {}
        self._lock_guard = asyncio.Lock()

    async def lock_for(self, user_id: str) -> asyncio.Lock:
        async with self._lock_guard:
            return self.locks.setdefault(user_id, asyncio.Lock())

    def get(self, user_id: str, username: str) -> TemporaryAnalyticsEntry | None:
        key = self.latest.get((user_id, username.casefold()))
        if key is None:
            return None
        entry = self.entries.get(key)
        if entry is None or entry.age() > self.ttl * 7:
            self.entries.pop(key, None)
            self.latest.pop((user_id, username.casefold()), None)
            return None
        self.entries.move_to_end(key)
        return entry

    def put(self, entry: TemporaryAnalyticsEntry) -> None:
        # A changed account association clears previous temporary analytics for this owner.
        for key in [key for key in self.entries if key[0] == entry.user_id and key[1] != entry.account_id]:
            self.entries.pop(key, None)
        for mapping in [mapping for mapping in self.latest if mapping[0] == entry.user_id and mapping[1] != entry.username.casefold()]:
            self.latest.pop(mapping, None)
        key = (entry.user_id, entry.account_id)
        self.entries[key] = entry
        self.entries.move_to_end(key)
        self.latest[(entry.user_id, entry.username.casefold())] = key
        while len(self.entries) > self.max_entries:
            evicted, _ = self.entries.popitem(last=False)
            for mapping, mapped in list(self.latest.items()):
                if mapped == evicted:
                    self.latest.pop(mapping, None)

    def invalidate_user(self, user_id: str) -> None:
        for key in [key for key in self.entries if key[0] == user_id]:
            self.entries.pop(key, None)
        for mapping in [mapping for mapping in self.latest if mapping[0] == user_id]:
            self.latest.pop(mapping, None)

    def retain_linked_username(self, user_id: str, username: str) -> None:
        normalized = username.casefold()
        stale = [mapping for mapping in self.latest if mapping[0] == user_id and mapping[1] != normalized]
        for mapping in stale:
            key = self.latest.pop(mapping)
            self.entries.pop(key, None)
