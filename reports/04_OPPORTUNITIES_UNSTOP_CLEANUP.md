# Opportunities and Unstop audit

## Decision

The intended product direction says Opportunities/Unstop is retired. In this checkout it is still connected end to end, so the feature is **OBSOLETE FEATURE — ACTIVE / BLOCKED**, not SAFE REMOVE. Remove it only in a separately approved product cleanup after account/bookmark/deep-link behavior is resolved.

## Active path and evidence

`/(tabs)/explore` (`src/app/(tabs)/explore.tsx`) → `dataService.getOpportunities()` → AsyncStorage cache (`@studos_opportunities_v2`, legacy `@studos_opportunities`) → `fetchLiveOpportunities()` → optional `EXPO_PUBLIC_API_URL/api/opportunities` proxy or direct native Unstop call → `backend/server.py` → `backend/unstop_extractor.py` → Unstop endpoint. Cards use `OpportunityCard`; detail uses `/opportunities/[id]`; global search includes opportunities; `AppContext` stores opportunities and saved IDs and loads them on `/explore`, `/search`, and detail routes.

| Path | Evidence | Finding |
|---|---|---|
| `src/app/(tabs)/explore.tsx` | imports `OpportunityCard`, `Opportunity`, category filters and `dataService`; loads and refreshes live records | Active screen; not removable alone |
| `src/components/cards/OpportunityCard.tsx` | routes to `/opportunities/[id]`, save and source helpers | Active downstream component |
| `src/components/opportunities/OpportunityDescription.tsx` | imported by opportunity detail; text decoding and section formatting | Active downstream component |
| `src/app/opportunities/[id].tsx` | Expo route, app Stack registration, search/notification links | Active deep-link destination |
| `src/context/AppContext.tsx` | Opportunity state, route-aware load, saved IDs/toggle | Cross-feature global dependency |
| `src/services/shared/dataService.ts` | cache, filtering, sorting, live refresh and saved operation | Active data/cache boundary |
| `src/services/shared/opportunities/unstopService.ts` | API categories, parsing, fallback and backend routing | Active provider implementation |
| `src/services/shared/opportunities/opportunityUtils.ts` | active status, reward mapping/sorting helpers | Imported by service and card code |
| `src/utils/opportunityText.ts` | used by Unstop description/card renderer | Active helper |
| `src/types/index.ts` | `Opportunity`, type/category unions, context interfaces | Shared type dependency |
| `backend/server.py` | `/api/opportunities`, cache and extractor imports; `npm run start:backend` launches it | Active optional backend endpoint |
| `backend/unstop_extractor.py` | fetch/normalization/export implementation | Active server dependency and CLI entry block |
| `backend/requirements.txt` | Python dependencies include API/extractor stack | Backend provisioning dependency |
| `README.md` | setup, API URL, Unstop, cache documentation | Stale relative to intended removal, but still current instructions |
| `src/app/search/index.tsx` | opportunity search results route to detail | Cross-feature navigation dependency |
| `src/app/notifications/index.tsx` | allow-list includes `/opportunities/...` | Deep-link dependency |
| `src/services/sharedContentService.ts` | explicit unavailable saved opportunity adapter | Related save contract; do not assume no-op is dead |

`hackathons`, competitions and events also appear in team collaboration, profile skill options and migration constraints. Those are distinct team-building features, not proof that Unstop ingestion is required. Preserve them.

## Environment/dependency review

The backend uses `requirements.txt`, `server.py`, and `unstop_extractor.py`; package script `start:backend` launches it. The exact Python dependency imports need a dedicated manifest-to-import cross-check. README contains hard-coded localhost/deployed API setup guidance. Actual env values were not printed. No schema or external system was modified.

## Safe disposition

No Opportunities/Unstop file is safe to delete in isolation. Once the feature retirement is approved, first remove visible entry points and notification/search destinations, then context state and save references, then frontend providers/helpers, then backend endpoint/extractor and requirements, and finally stale docs/tests. Confirm old AsyncStorage keys and user-held deep links are intentionally unsupported before retiring caches/routes. Preserve team event/hackathon collaboration functionality.

## Cleanup execution update — 2026-12-14

**Status: COMPLETED for active product retirement.** Unstop data fetching, cache reads/writes, saved-opportunity state, search results, category filtering, and the ingestion endpoint have been removed from active StudOS functionality. The old `/explore` path redirects to Home. `/opportunities/:id` remains as a small unavailable-feature screen so old notifications and external links resolve without loading the retired implementation. The notification target allow-list retains this legacy route so old notification links reach the unavailable screen; the feature is no longer a normal UI destination.

Removed files: `src/components/cards/OpportunityCard.tsx`, `src/components/opportunities/OpportunityDescription.tsx`, `src/services/shared/opportunities/unstopService.ts`, `src/services/shared/opportunities/opportunityUtils.ts`, `src/utils/opportunityText.ts`, and `backend/unstop_extractor.py`.

The Python server remains because it serves academic resource APIs; only its Unstop extractor, cache, category endpoint and opportunity endpoint were removed. Both retired AsyncStorage keys have no remaining application references. No storage is cleared. Historical `saved_opportunities` schema remains in migration history. Hackathon/team collaboration and other student features remain.

Validation: TypeScript, ESLint (zero warnings), Expo Doctor (20/20), web export, `git diff --check`, resource-index tests (7), and academic-library tests (4) passed. Authenticated UI and push delivery were not exercised on a device.
