# Step-by-step cleanup plan (approval required before execution)

## Feature-first architecture execution — 2026-12-14

| Phase | Status | Result |
|---|---|---|
| A — Baseline and dependency mapping | COMPLETED | Reviewed routes, existing feature Toolkit, auth redirect behavior, service consumers, and dirty Git state. No commit/stash checkpoint was made because the worktree already contained unrelated user edits. |
| B — Five-tab navigation | COMPLETED | Connect → Home → Toolkit → Study → Profile; Connect is the group initial route; Toolkit reuses the existing screen. |
| C — Shared foundation | PARTIALLY COMPLETED | Shared swipe deck moved to `components/discovery`; existing UI, Supabase singleton, theme tokens and storage remain in their current locations. |
| D — Feature screen/component migration | PARTIALLY COMPLETED | 45 modules moved and 26 route wrappers preserved paths. Repositories and AppContext datasets remain central. |
| E — Backend organization | NOT STARTED | Existing Python entrypoints and file locations deliberately remain unchanged. |
| F — Obsolete locations/imports | COMPLETED for migrated modules | Imports rebased; prior Opportunities retirement remains in force. No duplicate implementations removed. |
| G — Validation | COMPLETED for automated checks | TypeScript, lint, Expo Doctor, web export, backend tests, Python compile and diff check pass. Interactive/native flows remain not tested. |

## Execution checklist — 2026-12-14

| Task | Status | Actual paths / result |
|---|---|---|
| Baseline review | COMPLETED | Read all initial reports; reviewed `git status --short` and existing diffs; user changes preserved. No commit/stash checkpoint was created because the worktree was already dirty; cleanup remains in the reviewable diff. Generated DB type provenance remains a risk. |
| Four unused declarations | COMPLETED | `ConnectExperience.tsx`, `academicCatalog.ts`, `v2CollaborationRepository.ts`; TypeScript and zero-warning ESLint pass. |
| Opportunities/Unstop retirement | COMPLETED | Six implementation files removed; shared context/search/types/data service/backend cleaned; `/explore` redirect and unavailable detail route retained. See report 04. |
| Mock/demo cleanup | PARTIALLY COMPLETED | Reviewed findings; none had evidence supporting removal. Guards, diagnostics, fixtures and historical semantics preserved. |
| Duplicate refactoring | NOT STARTED | 53 Fallow clone groups remain; broad refactoring requires group-by-group review. |
| SQL cleanup | BLOCKED | Applied/pending status unknown; zero SQL removed and no DB operation performed. |
| Dependency cleanup | PARTIALLY COMPLETED | Removed no packages because no Unstop-exclusive dependency was proven; README updated. Existing package/lock changes preserved. |
| Assets/docs | PARTIALLY COMPLETED | README updated; no assets or standalone docs deleted. Pre-existing doc deletions preserved. |
| Full automated verification | COMPLETED | TypeScript, lint, Expo Doctor, web export, diff check and 11 backend tests passed. |
| Interactive product flows / native device | BLOCKED | No authenticated runtime/device session was available; flows were not claimed as tested. |

No cleanup batch was executed by this audit. The current worktree already contains 45 tracked deletions and numerous modifications made concurrently; review those changes independently before using this sequence. No database operation is included.

| Batch | Finding IDs / paths | Dependencies | Expected change | Risk | Required verification | Rollback |
|---|---|---|---|---|---|---|
| 0 — Establish trustworthy baseline | AUD-0001/AUD-0068: old `report/database.generated.ts`, current `src/types/v2Database.generated.ts`; AUD-0007 current worktree diff | V2 repository type imports, concurrent deletes/edits | No deletion estimate; provenance and worktree ownership review | Critical | Generated type provenance/schema parity, Git diff review, TypeScript | Revert only a dedicated, reviewed commit |
| 1 — Proven local dead declarations | AUD-0020/0021: `ConnectExperience.tsx:77–78` | State, effects, current user edits | At most two setters after behavior review | Low | ESLint, typecheck, Connect smoke | Revert focused commit |
| 2 — Mock/demo findings | AUD-0030–0037 | Auth, test fixtures, UI empty states | No proven removal; zero lines | Medium | Authenticated/anonymous flows and test coverage | Revert focused commit |
| 3 — Retire Unstop frontend | AUD-0002/AUD-0060: Explore, opportunity cards/details/search/cache/context/service | Routes, saved IDs, deep links, notifications, caches | Unknown until migration diff | High | Route, search, push/deep-link, saved-state regression | Revert dedicated retirement commit; preserve data |
| 4 — Retire Unstop backend | AUD-0060: `backend/server.py`, `backend/unstop_extractor.py`, scripts/config | Hosting, cron/local scripts, API consumers | Unknown | High | Deployment and endpoint-consumer review, backend smoke | Restore deployment/configuration and code |
| 5 — Route compatibility cleanup | AUD-0010 and route review candidates | Expo Router paths, notifications, external links | No deletion approved | High | Generated route manifest; native/web direct-link tests | Restore route alias |
| 6 — Components/hooks/services | AUD-0040–0050 and Fallow clone findings AUD-0190–0242 | Dynamic imports, platform logic, tests | No proven count | Medium | Import/route/runtime graph and tests | One module family per commit |
| 7 — V1 removal after V2 verification | AUD-0003 and feature-specific dependencies | Existing user content, IDs, write guards, feature flags | Feature-by-feature; currently unknown | Critical | Two-user authenticated persistence/RLS and old-link checks | Revert feature commit; do not roll back DB history blindly |
| 8 — Dependencies/configuration | AUD-0070–0075; current `package.json`/lock changes | Native plugins, scripts, deployment | No additional package removal approved | Medium | Clean install, Expo Doctor, platform builds, backend deploy smoke | Restore manifest and lock together |
| 9 — Assets/docs/temp artifacts | AUD-0005, AUD-0080–0086 | App config, operations, historical evidence | No proven deletion | Low–High | Asset build, link checks, migration recovery | Restore from Git |
| 10 — Full regression | All approved findings | App, backend, database contracts | No cleanup | High | Typecheck, lint, Expo Doctor/web export, tests, route and runtime flows | Revert by batch commit |

Keep batches separate. Every batch requires explicit approval and a reviewable diff; feature retirement, V1/V2 changes, dependency cleanup and database work must not be bundled with routine lint cleanup.
