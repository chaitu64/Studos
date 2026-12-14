# Safe deletion candidates

## Cleanup disposition — 2026-12-14

| Finding | Path | Action | Verification |
|---|---|---|---|
| AUD-0002 / AUD-0060 | Six Unstop implementation files listed in report 04 | Removed feature UI/provider/extractor; removed endpoint from shared server | TypeScript, lint, Expo Doctor and web export passed; backend tests passed |
| AUD-0002 | `/explore`, `/opportunities/:id` routes | Kept minimal redirect/unavailable compatibility screens | Web export passed; no retired provider imports |
| AUD-0020–0023 | Four unused declarations and inert Connect state branch | Removed | TypeScript passed; ESLint zero warnings |
| AUD-0004 / AUD-0064–0068 | Historical/local SQL and generated DB contract | Preserved | No database operation; deployment history remains unverified |
| AUD-0030–0037 | Mock/demo findings | Preserved pending per-finding evidence | No database access or deletion |
| AUD-0190–0242 | 53 clone groups | Preserved for manual review; 0 refactored | No new Fallow run |
| AUD-0007 / AUD-0100–0104 | Pre-existing user modifications/deletions | Preserved; no restore/overwrite | Initial and final Git status reviewed |

## Confirmed SAFE REMOVE

**None identified.** No source, route, migration, asset, dependency or backend file was proven free of runtime, build, deep-link, test, deployment or data-history dependencies.

## Existing worktree deletions requiring review

At the latest observed status, 45 tracked paths were deleted by a concurrent workspace process. They were not deleted by this audit and have not been restored. The list is available through `git status --short`; the inventory includes each path and its prior tracked contents where readable. The five removed tests are `tests/profile-private-identity.test.mjs`, `tests/resource-publishing.test.mjs`, `tests/service-publishing.test.mjs`, `tests/v2-staging-preflight.mjs`, and `tests/v2-team-opening.staging.test.mjs`. Do not infer safety from the latest Fallow zero-unused-files result; explicit `node --test tests/*.mjs` workflows and test intent must be checked.

## Review candidates (not approved for deletion)

| Finding | Candidate | Why not safe yet | Evidence needed |
|---|---|---|---|
| AUD-0020/0021 | Unused setters at `ConnectExperience.tsx:77,78` | ESLint flags identifiers, but associated state and concurrent modifications require review | Inspect current diff and confirm state can be removed without behavior loss |
| AUD-0190–0242 | 53 Fallow textual clone groups / 1,248 lines | Similarity may reflect platform or contract-specific logic | Review every clone and add regression coverage before consolidation |
| AUD-0010 | `src/app/teams/create-v2.tsx` | Redirect alias can support existing URLs/deep links | Preserve until compatibility is explicitly retired |
| AUD-0002 | Opportunities/Unstop route/service/backend cluster | Product-retired intent conflicts with current live references | Approved feature retirement, route/cache/data migration, deployment and regression plan |
| AUD-0005/AUD-0067 | `supabase/.temp/cli-latest` | Tracked generated marker may be part of contributor workflow | Verify history, CI and CLI workflow |
| AUD-0068 | Deleted `report/database.generated.ts` and untracked replacement `src/types/v2Database.generated.ts` | TypeScript passes using replacement, but provenance/schema parity is unknown | Verify generation source and compare against authoritative database contract |
| AUD-0007 | 45 tracked worktree deletions and other concurrent changes | Their author/intent is outside this audit; several affect tests, types and active services | Review current diff independently before cleanup |

Zero candidates is not a claim that the repository contains no dead code. It reflects the evidence threshold required by this audit. No existing file was deleted by this audit.
