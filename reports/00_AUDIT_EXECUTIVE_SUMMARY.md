# StudOS repository audit — executive summary

## Feature-first architecture update — 2026-12-14

The current implementation has five tabs in the required order and feature-owned screens behind stable Expo Router routes. 45 screen/component modules moved to feature/shared ownership paths; 26 route wrappers preserve existing paths. No feature implementations, duplicate groups, backend files, database objects, or production data were removed or changed in this architecture pass. See [architecture map](../docs/STUDOS_V2_ARCHITECTURE.md) and [cleanup status](../STUDOS_CLEANUP_STATUS.md).

## Cleanup execution status — 2026-12-14

| Measure | Cleanup result |
|---|---:|
| Files deleted by this cleanup | 6 |
| Files modified by this cleanup (including 12 audit reports) | 28 |
| Source lines removed by this cleanup | 3,020 |
| ESLint findings resolved | 4; latest warnings: 0 |
| Duplicate clone groups resolved | 0; 53 remain for manual review |
| Opportunities/Unstop | Retired from active product functionality; two compatibility routes remain |
| Mock/demo data | No verified fake listings or data removed; all eight findings preserved with reasons |
| SQL/migrations removed | 0; migration history preserved |

Automated validation passed: TypeScript, ESLint, Expo Doctor (20/20), web export, `git diff --check`, and 11 academic resource tests. Interactive login, signup and authenticated feature flows were not run. The starting worktree already contained substantial unrelated user changes and deletions; those were preserved. Remaining risks include generated DB type provenance, applied migration state, five pre-existing test deletions, external backend deployments, and 53 unreviewed clone groups.

**Audit date:** 2026-12-14  
**Scope:** Read-only repository inspection. This audit created files only under `reports/`; it did not edit application code, dependencies, or the database. The shared worktree changed concurrently during the audit; those changes are documented below and were not made or reverted by this audit.

## Findings at a glance

| Measure | Result | Basis |
|---|---:|---|
| Git-tracked paths in HEAD | 328 | `git ls-files` snapshot |
| Inventory rows | 338 | Tracked paths plus relevant untracked/ignored files; includes deleted tracked paths using HEAD content |
| Tracked deletions currently visible | 45 | Final observed `git status --short` |
| Source paths under `src/` represented | 218 | 209 present, 9 deleted in the worktree |
| Source lines represented under `src/` | 34,067 | 33,502 present and 565 from deleted files |
| Readable text lines inventoried | 67,941 | Inventory snapshot; binary line counts are blank |
| Expo Router route modules | 49 | Includes two layouts |
| Leaf route files | 47 | Excludes layouts; reachability includes deep links and runtime navigation caveats |
| Potentially orphaned route candidates | 1 review candidate | Hidden `/explore` is still active; `/teams/create-v2` redirects for compatibility |
| V2-namespaced source modules | 49 | `src/services/v2`, `src/hooks/v2`, `src/features/toolkit` |
| Legacy/mixed adapters | 9 | Active facade paths; not V1-exclusive file count |
| Confirmed semantic duplicate components/files | 0 | Names/responsibility overlap alone was not treated as proof |
| Fallow clone groups / flagged lines | 53 / 1,248 | Concurrently generated report snapshot; requires manual review, not deletion evidence |
| Opportunities/Unstop core files | 8 | Product-retired by task intent but still on live paths |
| Mock/demo findings | 8 | See AUD-0030–0037; most are guarded placeholders, fixtures or uncertain cases |
| Current Fallow unused-file findings | 0 | Latest observed JSON snapshot; does not prove absence of dead code |
| ESLint warnings | 4 | Exact locations in reports 05 and 14; zero errors |
| Confirmed safe deletion candidates | 0 | Strict dependency and runtime evidence threshold |
| Estimated removable files/lines | 0 confirmed | Similarity and static flags are not safe deletion proof |

The inventory includes all 328 tracked paths, including deleted paths represented from Git HEAD, plus 10 relevant untracked/ignored project files. Generated dependency/build/cache trees and Git internals are excluded from line-by-line analysis; tracked generated artifact `supabase/.temp/cli-latest` is included. Readable line counts are a snapshot and the concurrent Fallow artifact may change.

## Overall assessment

StudOS has one Expo Router application entry (`expo-router/entry`) and a substantial V2 service layer. The repository is **not demonstrably V2-only**: active routes/services still include compatibility and data-service paths, environment-driven V2 flags, and legacy-shaped context/store models. Removing V1-named code wholesale would risk active behavior.

Opportunities/Unstop is described as retired, yet remains connected to Explore, AppContext, data-service caches, Unstop service/backend, search, detail and saved-state flows. Retirement is a product decision and multi-layer migration, not a safe file-only cleanup.

## High-risk findings

- **AUD-0001 — Generated database type provenance unresolved.** `report/database.generated.ts` is deleted in the worktree; 13 V2 modules now import untracked `src/types/v2Database.generated.ts`. TypeScript passes, but provenance and deployed-schema parity have not been established.
- **AUD-0002 — Retired Opportunities remains executable.** Preserve its dependency chain until approved retirement covers routes, caches, saved state, search, notifications and backend deployment.
- **AUD-0003 — V1 compatibility remains active.** Verify each feature replacement, production flag configuration and user-data mapping before removal.
- **AUD-0004 — Historical migration state unknown.** Preserve migrations 001–039 and all local Supabase migration history; no live migration/catalog comparison was performed.
- **AUD-0005 — `supabase/.temp/cli-latest` is tracked despite ignore rules.** Workflow use is unknown.
- **AUD-0006 — Documentation/configuration drift.** README references Unstop and absent `.env.example`; `requirements.txt` combines Python and JS/Expo packages.
- **AUD-0007 — Concurrent worktree changes.** At final observation, 45 tracked paths were deleted and many other source/config files modified; new migration/backfill/type/component files were present. These are not audit edits and were left untouched.

## Validation and limitations

- `npx.cmd tsc --noEmit`: **PASS** on the final observed worktree, using the untracked generated type replacement. This does not prove database type parity.
- `npm.cmd run lint`: **PASS with 4 warnings, 0 errors**. Locations: `ConnectExperience.tsx:77–78`, `academicCatalog.ts:67`, `v2CollaborationRepository.ts:8`.
- Latest Fallow artifact: zero unused-file/export/type/dependency findings, zero unresolved imports/cycles/route collisions; 53 clone groups / 1,248 lines. Fallow ran concurrently, not as part of this audit.
- Expo Doctor, web export, test suite, live Supabase catalog/RLS inspection and authenticated navigation were not run.
- Dynamic imports, push/deep links held by users, native behavior and external deployments cannot be fully proven through static searches; uncertain cases are marked for manual review.

## Recommended first cleanup batch

After approval, first review the generated database type’s source/provenance and compare it to the authoritative deployed V2 contract; then resolve the four lint warnings in a focused change. Do not combine that with feature retirement or V1 removal. The observed concurrent source changes/deletions should be reviewed independently before cleanup begins.

See [the step-by-step plan](13_STEP_BY_STEP_CLEANUP_PLAN.md), [risk matrix](12_RISK_AND_DEPENDENCY_MATRIX.md), and [complete inventory](01_COMPLETE_FILE_INVENTORY.csv).
