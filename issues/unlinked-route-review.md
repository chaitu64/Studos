# STUDOS Unlinked Route Review

- **Review date:** 2026-12-10
- **Scope:** Expo Router screens under `src/app/` and in-app navigation references found under `src/`.
- **Purpose:** Identify routes that appear inaccessible from normal in-app navigation so they can be reviewed before any removal.

## Summary

Five registered screens appear to have no normal entry point from the app's primary navigation. They are candidates for either a deliberate navigation link, a redirect/consolidation, or removal after checking product intent and external links.

This is a static source review, not proof that a route is unused. Direct URLs, external links, notifications, and old bookmarks may still reach these routes. **No routes or code were removed.**

## Candidate issues

### ROUTE-01 — IdeaHub listing has no normal browse entry

- **Route:** `/ideahub`
- **Priority:** High
- **Evidence:** The screen is registered in the root stack ([root layout](../src/app/_layout.tsx#L43)). Home's Create menu sends users directly to `/ideahub/submit`, while idea feed items open `/ideahub/[id]` ([Home navigation](../src/app/(tabs)/index.tsx#L302), [Create menu](../src/app/(tabs)/index.tsx#L428)). The list route itself links to submission and idea details ([IdeaHub screen](../src/app/ideahub/index.tsx#L70), [idea list](../src/app/ideahub/index.tsx#L118)).
- **Observed behavior:** No primary tab or normal Home/Explore action opens the IdeaHub listing. The only inbound in-app route found is the submit form's no-history fallback ([submit fallback](../src/app/ideahub/submit.tsx#L182)).
- **Review decision:** Either add a clear “Browse ideas” entry from Home/Explore, or confirm that IdeaHub is obsolete and remove the listing route and its stack registration. Do not remove the idea detail or submission screens based on this finding.

### ROUTE-02 — Opportunities catalogue has no entry point

- **Route:** `/opportunities`
- **Priority:** Medium
- **Evidence:** The catalogue screen is registered in the root stack ([root layout](../src/app/_layout.tsx#L55)) and contains its own search, filters, and opportunity list ([catalogue screen](../src/app/opportunities/index.tsx#L32)). In-app results open individual `/opportunities/[id]` pages ([search results](../src/app/search/index.tsx#L567)); no navigation call to the catalogue route was found.
- **Review decision:** Link the catalogue from Explore or Search, or confirm the catalogue is no longer needed and remove it. Opportunity detail routes remain reachable from search results.

### ROUTE-03 — Student directory appears disconnected from student discovery

- **Route:** `/students`
- **Priority:** Medium
- **Evidence:** A standalone searchable directory exists ([Students screen](../src/app/students/index.tsx#L13)) and is registered in the root stack ([root layout](../src/app/_layout.tsx#L70)), but no in-app navigation call to `/students` was found. Connect already exposes teammate discovery, and the chat inbox's “Find students” action opens its inline recipient picker rather than this route.
- **Review decision:** Decide whether this is the canonical student directory. If so, add an entry point; otherwise consolidate it with Connect/chat discovery and remove the unused route.

### ROUTE-04 — Impact Leaderboard has no entry point

- **Route:** `/leaderboard`
- **Priority:** Medium
- **Evidence:** The screen is registered in the root stack ([root layout](../src/app/_layout.tsx#L57)) and implemented as a standalone leaderboard ([Leaderboard screen](../src/app/leaderboard/index.tsx#L16)). No in-app navigation call to `/leaderboard` was found. `AppContext` has a route-specific data-loading condition, but that does not provide a user-facing link ([AppContext](../src/context/AppContext.tsx#L163)).
- **Review decision:** Add a link from Profile or another intended destination, or remove the route and route-specific loading if the feature is retired.

### ROUTE-05 — Standalone Saved Content route duplicates Profile's Saved section

- **Route:** `/saved`
- **Priority:** Low
- **Evidence:** A standalone saved-content screen exists ([Saved screen](../src/app/saved.tsx#L24)) and is registered in the root stack ([root layout](../src/app/_layout.tsx#L66)). No in-app navigation call to `/saved` was found. Profile already has a Saved section and loads saved items there ([Profile Saved tab](../src/app/(tabs)/profile.tsx#L244), [Profile saved content](../src/app/(tabs)/profile.tsx#L310)).
- **Review decision:** Prefer one canonical Saved experience. If Profile is canonical, redirect `/saved` to Profile's Saved section for compatibility, then remove the duplicate screen after checking external links/bookmarks.

## Routes checked and not marked as orphaned

- `/ideahub/submit` is opened from Home's Create menu and from the IdeaHub listing.
- `/ideahub/[id]` is opened from Home feed, search, and saved-idea entries.
- `/chat-rooms` is linked from Search.
- `/teams` is linked from the chat inbox's empty-state action.
- `/messages` intentionally re-exports the hidden `(tabs)/chat` route for existing deep links ([messages route](../src/app/messages.tsx#L1)); it is opened from the global header. Do not treat the hidden tab as an unused duplicate without a separate compatibility review.
- Resource, post, service, community, student, team, and opportunity detail routes have in-app callers or are reached through their corresponding listings.

## Before removing any candidate

1. Confirm with product whether the feature should still exist.
2. Check deployed web links, notification payloads, and bookmarks for external route dependencies.
3. If retiring a route, decide whether to redirect it before deleting it.
4. Remove related route-specific data loading and stack configuration only after the route decision is approved.
