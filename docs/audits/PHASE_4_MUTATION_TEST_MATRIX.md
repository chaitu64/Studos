# Phase 4 — Mutation Test Matrix

No mutation tests were executed because mandatory Phase 3, generated-type, deployed catalog, and nonproduction authenticated-account prerequisites are unavailable. This matrix records honest status; NOT RUN is not a pass.

| Feature | Operation | Expected result | Actual result | Schema / operation | Status | Evidence / blocker |
|---|---|---|---|---|---|---|
| Content | Create each supported kind | Authenticated owner creates draft | Not run | studos_v2 create_content | BLOCKED | Signature, kind enum, grants/RLS not verified |
| Content | Metadata and external attachment | Only owner adds authorized metadata/link | Not run | set_content_metadata/add_external_attachment | BLOCKED | Deployed contracts unavailable |
| Content | Publish | Valid owner draft publishes | Not run | publish_content | BLOCKED | Exact authorization and partial failure behavior unknown |
| Content | Edit/remove | Owner-only approved lifecycle | Not run | edit_content/remove_content | BLOCKED | RLS/soft-delete semantics unknown |
| Reactions | Add/remove | One user state, accurate aggregate | Not run | set_reaction | BLOCKED | Contract/grants unverified |
| Comments | Create/reply/edit/remove | Authorized lifecycle and counts | Not run | comment RPCs | BLOCKED | Contract/grants unverified |
| Bookmarks | Save/unsave | Private account state persists | Not run | set_bookmark | BLOCKED | Cross-account policy unverified |
| Polls | Create/vote/results | Unique permitted vote; expiry/result privacy honored | Not run | create_content/cast_poll_vote/get_poll_results | BLOCKED | Poll subtype/vote contract unknown |
| Problems | Submit/accept solution | Only authorized owner accepts | Not run | submit_problem_solution/accept_problem_solution if deployed | BLOCKED | Exact RPC contract not present |
| Help requests/services | Create/edit/close/save | Owner and visibility rules enforced | Not run | V2 content/subtype contracts | BLOCKED | Contract mapping unavailable |
| Collaboration | Submit/review/withdraw | Valid transition and membership effects | Not run | collaboration RPCs | BLOCKED | Grants, transition, transaction semantics unknown |
| Teams | Final seat acceptance | Capacity cannot be exceeded concurrently | Not run | Team/application workflow | BLOCKED | Requires verified transactional RPC and two sessions |
| Academic resource | Create/edit/remove/bookmark | Authorized metadata and secure file lifecycle | Not run | V2 resource RPC/Storage | BLOCKED | Storage policy and RPC contract unavailable |
| Profile | Work experience privacy | Owner sees private record; other account denied | Not run | V2 profile contract | BLOCKED | Contract/RLS unavailable |
| Toolkit | Submit/review/bookmark/report | Authorized pending/moderated behavior | Not run | Toolkit RPCs | BLOCKED | Hard write gate and deployed contract absent |
| Reporting | Content report | Valid report persists; private reports hidden | Not run | V2 or retained report workflow | BLOCKED | Target/permission contract unknown |
| Anonymous access | Mutate protected resource | Denied | Not run | RPC/API | BLOCKED | No live API environment |
| Cross-account | Read/write another user's private target | Denied | Not run | RLS/RPC | BLOCKED | Synthetic users unavailable |
| Restart persistence | Read confirmed mutation after relaunch | Same server-confirmed state | Not run | Supabase API | BLOCKED | Authenticated runtime unavailable |
| Production build | Verified V2 route/write behavior | Correct canonical config, no legacy fallback | Not run | Expo production config | BLOCKED | Feature flags remain dev-only; no approved config |

## Test setup required

Use a nonproduction Supabase project, synthetic accounts A/B, and dedicated fixtures. Validate fixtures before mutation. Test anonymous requests separately. Capture RPC name, input shape without secrets, response code, persisted row/aggregate state, and policy result. Use two independent DB/API sessions for final-seat concurrency. Test Storage through the actual authenticated Storage API; SQL role simulation alone is insufficient.

No production records were created or changed.

## Local validation addendum

- TypeScript: FAIL due to missing generated V2 types and TS7053 errors (details in PHASE_4_WRITE_MIGRATION_REPORT.md).
- Expo Doctor: FAIL, 19/20 checks; six installed package versions differ from Expo SDK expectations.
- Expo web export: PASS to a unique temporary output directory; bundle success is not authenticated mutation verification.
- git diff --check: PASS (exit 0; line-ending normalization warnings only).
- All mutation test rows above remain BLOCKED or NOT RUN. No database mutation was executed.

## Catalog reconciliation update

The exported catalog at docs/audits/V2_LATEST_DATABASE_CATALOG.txt confirms the V2 RPCs listed in this matrix, with authenticated EXECUTE for user-facing functions and no anon EXECUTE. This is catalog evidence only; all mutation behavior tests remain BLOCKED/NOT RUN because no authenticated nonproduction fixture/session is available. No production operation was invoked.

## Type artifact clarification

docs/audits/database.generated.ts is present but self-identifies as reconstructed and approximates database nullability/required fields. V2 imports target report/database.generated.ts, which is absent. Consequently the missing-type TypeScript errors remain and no mutation tests can be safely enabled based on this artifact alone.

## Current-state addendum — 2026-12-13

Previous rows remain NOT RUN/BLOCKED; no mutation test has been executed. The earlier type clarification is superseded: official Supabase CLI types are now at `report/database.generated.ts`, and `npx.cmd tsc --noEmit -p tsconfig.json` passes. A read-only live catalog query verifies 43 tables, 37 functions, 36 authenticated EXECUTE permissions, zero anonymous permissions and RLS on all 43 tables. Catalog presence is not a behavioral test.

The frontend hard-off `V2_MUTATION_RUNTIME_APPROVED = false` prevents content, interaction and collaboration gates from being enabled by `.env` flags. Toolkit writes remain false. Persistence, account authorization, privacy, duplicates, capacity, rollback, restart and Storage rows remain NOT RUN until synthetic nonproduction app sessions are used.

Final local checks after follow-up fixes: TypeScript PASS (`npx.cmd tsc --noEmit -p tsconfig.json`); Expo web export PASS (unique temporary directory, 1,693 modules); Expo Doctor PASS (20/20); lint PASS (zero warnings/errors); `git diff --check` PASS (line-ending warnings only). Authenticated mutation tests remain NOT RUN; V2 mutation approval remains hard-disabled.
