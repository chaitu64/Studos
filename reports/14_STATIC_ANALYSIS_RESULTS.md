# Static analysis results

## Architecture implementation validation — 2026-12-14

Current architecture pass: TypeScript PASS; ESLint PASS with 0 warnings; Expo Doctor PASS (20/20); web export PASS; backend indexer tests PASS (7), academic importer tests PASS (4); backend server `py_compile` PASS; `git diff --check` PASS. Fallow was not rerun. Authenticated app flows and native-device behavior remain NOT TESTED.

## Cleanup validation update — 2026-12-14

| Check | Latest result | Notes |
|---|---|---|
| `npx.cmd tsc --noEmit` | PASS | No diagnostics. |
| `npm.cmd run lint` | PASS | 0 errors, 0 warnings, including AUD-0020–0023. |
| `npx.cmd expo-doctor` | PASS | 20/20 checks. |
| `npx.cmd expo export --platform web` | PASS | Metro bundled and emitted web routes including compatibility screens. |
| `git diff --check` | PASS | No whitespace errors. |
| `python -m unittest backend.test_index_study_resources` | PASS | 7 tests. |
| `python -m unittest discover -s backend/academic_library -p test_import_academic_pdfs.py` | PASS | 4 tests. |
| `python -m py_compile backend/server.py` | PASS | Resource API server syntax check. |
| Fallow | NOT RUN | No new clone/dead-code count; prior 53-group snapshot remains unverified after cleanup. |
| App auth/feed/chat/search and native route flows | NOT RUN | No authenticated device/runtime smoke session. |

One initial unittest invocation used an incompatible module path and failed to import; both suites passed with the repository-compatible invocations above. No test failure was hidden.

## Checks executed (read-only)

| Check | Result | Notes |
|---|---|---|
| Repository inventory | Completed | 338 paths; 328 tracked paths represented, including 45 current worktree deletions; relevant untracked/config files included |
| Route/navigation and source searches | Completed | Expo Router files, direct route calls, V1/V2 flags, Supabase access, Opportunities/Unstop and mock/demo terms scanned |
| TypeScript `npx.cmd tsc --noEmit` | PASS | Current type references resolve through the untracked `src/types/v2Database.generated.ts`; generated-contract provenance/live parity not verified |
| ESLint `npm.cmd run lint` | PASS with 4 warnings | 0 errors; two Connect setters, one academic catalog value and one collaboration type |
| Fallow 3.58.0 report artifact | PASS for configured check; 0 findings | Concurrently generated report: 53 clone groups / 1,248 lines and 596 health-threshold items. Not invoked by this audit |
| Expo Doctor / web export / tests | Not run | No application builds or tests were needed for this read-only pass |
| Live database and authenticated runtime | Not run | No Supabase catalog, RLS, data or production changes performed |

## Current type/runtime evidence

The prior Fallow snapshot reported unresolved imports to `report/database.generated`; the current worktree instead has 13 V2 source imports from `src/types/v2Database.generated.ts` and `npx.cmd tsc --noEmit` passes. The new file has no visible provenance header, so compilation does not prove its schema matches the deployed database. No database was queried.

## Coverage limitations

The workspace changed during the audit: 45 tracked paths are now deleted and numerous source/config files are modified. The latest Fallow report attributes some changes to a concurrent cleanup and says the five test files were deleted at the user request. This audit did not perform those changes; the report directory is the only output created here. Route/asset/environment reachability is still heuristic; dynamic imports, native behavior and external links need manual review.
