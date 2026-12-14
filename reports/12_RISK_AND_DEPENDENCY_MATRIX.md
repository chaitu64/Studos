# Risk and dependency matrix

## Architecture implementation update — 2026-12-14

The five-tab order, Connect initial tab, and Toolkit compatibility route are implemented and web export passes. Remaining architecture risks: authenticated/native deep-link behavior was not manually tested; `AppContext` still owns feature datasets; V2 repositories remain centrally located; generated DB contract provenance and applied migration state are unresolved. The starting dirty-worktree risk remains open and user changes were preserved.

## Cleanup status update — 2026-12-14

| ID | Updated status | Evidence / remaining concern |
|---|---|---|
| AUD-0002 | RESOLVED for active app functionality | Unstop provider, search, cache and endpoint removed; compatibility routes remain by design. External deployments outside this repository were not changed. |
| AUD-0001 / AUD-0068 | OPEN | Generated type provenance and deployed schema parity remain unverified. |
| AUD-0003 | OPEN | Broader V1 compatibility review was outside this feature retirement. |
| AUD-0004 | OPEN | No applied-migration catalog comparison; all history preserved. |
| AUD-0005 / AUD-0067 | OPEN | Tracked CLI marker workflow remains unknown. |
| AUD-0006 | PARTIALLY RESOLVED | README Unstop guidance updated; missing `.env.example` and mixed root requirements concern remain. |
| AUD-0007 | OPEN | Starting worktree already had extensive unrelated edits/deletions; preserved. |
| AUD-0020–0023 | RESOLVED | Latest ESLint has zero warnings. |
| AUD-0100–0104 | OPEN / USER WORKTREE DELETIONS | Test deletions predated this cleanup and remain un-restored. |
| AUD-0190–0242 | OPEN | 53 clone groups remain; no semantic duplicate refactor was claimed. |
| AUD-0066 | OPEN | New migration/backfill/preview artifacts preserved and not executed. |

| ID | Risk | Severity | Dependency chain / evidence | Gate before cleanup |
|---|---|---|---|---|
| AUD-0001/AUD-0068 | Generated DB type provenance and deployed parity unknown | Critical | `report/database.generated.ts` deleted; 13 modules use untracked `src/types/v2Database.generated.ts`; TypeScript passes | Verify generator/source and compare against authoritative schema; keep compile passing |
| AUD-0002 | Retired Opportunities remains active | High | Explore → AppContext/data service → Unstop frontend/backend → detail/search/saved state | Approved feature retirement plus route/cache/data/deployment regression |
| AUD-0003 | V1 compatibility remains on active paths | High | Home/profile/search/resources/services/team use compatibility facades and flags | Per-feature V2 replacement and authenticated access/persistence verification |
| AUD-0004 | Applied migration state unknown | Critical | Historical and current SQL define RLS/RPCs/triggers; no live comparison | Preserve history; inspect deployed migration state before any proposal |
| AUD-0005/AUD-0067 | Tracked generated CLI marker despite ignore | Medium | `supabase/.temp/cli-latest` tracked | Confirm CI and developer workflow before untracking |
| AUD-0006 | Manifest/documentation drift | Medium | Missing `.env.example`, stale README references, mixed requirements | Identify deployment/onboarding consumers first |
| AUD-0007 | Concurrent worktree modifications/deletions | Critical | 45 tracked deletions plus source/manifest edits and new generated type/migrations/backfills; not made by this audit | Review ownership, intent, full diff and test impact before cleanup |
| AUD-0010 | Create Team redirect alias could be removed accidentally | Medium | `/teams/create-v2` redirects to `/teams/create`; deep links may depend on it | Retain until links and compatibility are explicitly retired |
| AUD-0020/0021 | ESLint flags two Connect setters | Low | `ConnectExperience.tsx:77–78` | Review current concurrent diff; run lint/typecheck/UI smoke after approved change |
| AUD-0100–0104 | Previously analyzer-flagged tests are now deleted in worktree | High | Explicit `node --test tests/*.mjs` invocation; latest Fallow snapshot cannot validate removed tests' value | Inspect deletion diff and restore or replace coverage as needed |
| AUD-0190–0242 | 53 textual clone groups / 1,248 lines | Medium | Fallow similarity report; clone detection is not semantic equivalence | Review individual groups and protect platform/authorization behavior |
| AUD-0066 | Untracked migrations/backfill artifacts | High | Team-opening population migration, preview and backfill files are present | Do not execute/apply; inspect separately and obtain database approval |

Risk describes cleanup consequences, not exploitability. No live database, RLS policy, or credential value was accessed in this audit.
