# Phase 4 — V1-to-V2 Write Migration Report

Date: 2026-12-13
Outcome: **Phase 4 remains incomplete. The only application-code change is a central hard-off gate for unverified V2 mutations; no V1 mutation was migrated.**

## Prerequisite result

| Requirement | Result | Evidence |
|---|---|---|
| Phase 1 audit | PASS | docs/audits/V1_DEPENDENCY_AUDIT.md reviewed |
| Phase 2 replacement review | PASS as prior report | docs/audits/V2_REPLACEMENT_VERIFICATION.md reviewed |
| Feature readiness/blockers | PASS as prior report | docs/audits/V2_FEATURE_READINESS_MATRIX.md and V2_MIGRATION_BLOCKERS.md reviewed |
| Phase 3 read migration report | BLOCKED | PHASE_3_READ_MIGRATION_REPORT.md not found |
| Phase 3 remaining read report | BLOCKED | PHASE_3_REMAINING_V1_READS.md not found |
| Latest deployed database catalog | BLOCKED | No catalog export in repository/report |
| Generated V2 database types | BLOCKED | report/database.generated.ts absent; V2 repositories import it |
| TypeScript | FAIL | npx.cmd tsc --noEmit -p tsconfig.json |
| V2 RPC signatures / grants / RLS | BLOCKED | No deployed definitions/catalog available |

TypeScript fails with TS2307 for missing report/database.generated.ts across V2 repositories, and TS7053 in V2CollaborationPanel.tsx and v2FeedAdapter.ts. The available src/types/database.ts is a public-schema contract with broad any shapes, not a substitute for verified V2 generated types.

## Implementation disposition

No legacy mutation was redirected. This is intentional: the task forbids migrating a write unless the corresponding read source, exact deployed RPC signature, grant, authorization, and canonical identifier are verified. Those prerequisites are absent. Changing a legacy mutation to an unverified V2 call would risk data loss, identifier mismatch, or unauthorized access. No V1 fallback or write gate was modified.

No database capability is declared missing. Absence of local SQL/catalog evidence is a verification blocker, not proof that a database function does not exist.

## Existing V2 mutation candidates

| V2 repository / operation | Observed contract call | Current restriction | Verification status |
|---|---|---|---|
| v2ContentWriteRepository.createContent | studos_v2.create_content | requireV2WriteAuthority(content) | Signature/grant/RLS unverified |
| setContentMetadata | studos_v2.set_content_metadata | same | Unverified |
| addExternalAttachment | studos_v2.add_external_attachment | same | Unverified |
| publishContent | studos_v2.publish_content | same | Unverified |
| editContent | studos_v2.edit_content | same | Unverified |
| removeContent | studos_v2.remove_content | same | Unverified |
| v2InteractionRepository.setReaction | studos_v2.set_reaction | interaction write authority | Unverified |
| setBookmark | studos_v2.set_bookmark | interaction write authority | Unverified |
| createComment/editComment/removeComment | corresponding studos_v2 RPCs | interaction write authority | Unverified |
| setCommentReaction | studos_v2.set_comment_reaction | interaction write authority | Unverified |
| castPollVote | studos_v2.cast_poll_vote | interaction write authority | Unverified |
| collaboration submit/review/withdraw | corresponding studos_v2 RPCs | collaboration write authority | Unverified |
| v2ToolkitRepository mutations | submit_tool, submit_tool_review, set_tool_bookmark, submit_report | hard-coded V2_TOOLKIT_DATABASE_WRITES_APPROVED=false | Unverified and intentionally blocked |
| problem solutions | repository/component-specific | V2_INTERACTIONS flag/UI checks | RPC contract not confirmed |
| team administration | v2TeamRepository read surface | no verified mutation contract | Unverified |
| academic resource mutations | no complete verified V2 path | legacy resource API remains | Unverified |
| profile work experience | no verified V2 write surface | existing profile route remains | Unverified |

## Shared public writes retained

The following are not classified as V1 content writes without contract evidence: Supabase Auth/profile identity, public institutions, retained public team infrastructure, opportunities, direct/private messaging and chat rooms, notifications where shared, and Storage media operations. Their authorization still requires independent verification.

## Validation performed

- Read-only Git status/worktree inspection: completed. Numerous pre-existing modified/deleted/untracked files preserved.
- Static repository and call-site inspection: completed.
- TypeScript: FAIL as above.
- Expo Doctor, Expo export, mutation tests: NOT RUN; no source implementation was made, and build/runtime checks cannot validate missing database contracts.
- Database/API/Storage tests: BLOCKED; no verified nonproduction credentials/session/catalog.
- No production records or database operations were touched.

## Required next steps

1. Restore PHASE_3_READ_MIGRATION_REPORT.md and PHASE_3_REMAINING_V1_READS.md or provide their authoritative locations.
2. Provide/export the deployed catalog and V2 generated types.
3. Resolve the V2 TypeScript failures.
4. Verify each relevant function's exact signature, execution grants, RLS, ownership, and transaction behavior using read-only catalog inspection.
5. Confirm corresponding read paths and canonical IDs are V2.
6. Only then migrate individual mutations in a controlled nonproduction session.

## Addendum — verification commands executed

This addendum supersedes the earlier “NOT RUN” wording for local build checks:

| Check | Result | Actual result |
|---|---|---|
| TypeScript | FAIL | npx.cmd tsc --noEmit -p tsconfig.json reports TS2307 for missing report/database.generated.ts in V2 repositories and TS7053 in V2CollaborationPanel.tsx and v2FeedAdapter.ts |
| Expo Doctor | FAIL | 19/20 checks passed; six SDK package version mismatches: expo, expo-router, expo-web-browser, react-native-screens, expo-status-bar, react-native |
| Expo web export | PASS | npx.cmd expo export --platform web --output-dir <unique temp directory> bundled 1,689 modules and exported successfully. This does not verify V2 mutation routes or authenticated writes. |
| git diff --check | PASS | Exit code 0; Git emitted existing LF/CRLF normalization warnings for modified working-tree files |
| Authenticated mutation tests | BLOCKED / NOT RUN | No nonproduction authenticated test session and no verified RPC contract |

No package versions, source files, flags, or database data were changed by these checks.

## Catalog reconciliation update — 2026-12-13

The authoritative snapshot is now available at docs/audits/V2_LATEST_DATABASE_CATALOG.txt. It reports capture time 2026-12-12T16:23:21.885703Z, PostgreSQL 17.11, 42 V2 base tables and 35 studos_v2 routines. The 99_end section counts match the exported sections. Effective permissions in the snapshot: 34 V2 routines executable by authenticated, zero executable by anon. The only V2 routine without authenticated EXECUTE is check_collaboration_open(uuid); it is SECURITY DEFINER with an explicit empty search_path in the catalog and should remain internal unless a reviewed UI need requires otherwise. All 35 V2 functions are marked SECURITY DEFINER with explicit search_path configuration in the export.

The catalog confirms signatures and effective grants for the listed RPCs, including create_content, set_content_metadata, add_external_attachment, publish_content, edit_content, remove_content, set_reaction, get_content_engagement, comment RPCs, set_bookmark, cast_poll_vote, get_poll_results, submit_problem_solution, accept_problem_solution, collaboration request RPCs, Toolkit submission/review/bookmark, and submit_report. This verifies existence/signature/grant evidence from the exported snapshot; it does not prove current live state after capture, API behavior, correctness of every policy path, or frontend persistence.

This improves the database-contract evidence but does **not** clear the Phase 4 implementation prerequisites: Phase 3 read reports remain absent; report/database.generated.ts remains absent; TypeScript still fails. Therefore no source mutation was migrated and no write gate was altered.

Verified from catalog export (not independently re-queried live):
- Required core RPC signatures: PRESENT in snapshot.
- Authenticated EXECUTE for the user-facing RPCs listed above: PRESENT.
- Anonymous EXECUTE: NONE among the 35 V2 functions.
- Function mode/search path: all 35 are SECURITY DEFINER with an explicit empty search_path.
- Database behavior tests: NOT RUN.

## Generated-type path clarification

A file is now present at docs/audits/database.generated.ts. It is explicitly labeled a **reconstructed schema contract, not generated by Supabase CLI**; its header says row fields are conservatively nullable because nullability was not exported and Insert/Update optionality does not encode database requirements. V2 source imports '../../../../report/database.generated', so this file is not the module currently resolved by those imports. It must not be treated as verified generated types or moved/copied over the expected path without approval and validation.

Thus the type prerequisite remains BLOCKED. The previous TypeScript result remains applicable: TS2307 for unresolved report/database.generated imports and TS7053 inference failures. No import-path workaround or type assertion was added.

## Superseding reconciliation — 2026-12-13

The preceding sections record the earlier checkout state. Current evidence supersedes their catalog, generated-type and compile status:

- The earlier Phase 3 reports were not recovered from the worktree or Git history. Fresh source-audit reports now exist at `docs/audits/PHASE_3_READ_MIGRATION_REPORT.md` and `docs/audits/PHASE_3_REMAINING_V1_READS.md`; they do not claim historical runtime tests.
- A read-only live catalog query through the already authenticated Supabase CLI reports PostgreSQL 17.11, 43 `studos_v2` base tables, 37 functions, 36 effective authenticated EXECUTE permissions, zero anonymous EXECUTE permissions, and RLS enabled on all 43 tables. The older checked-in 42/35/34 snapshot is stale. The additions are `work_experience`, `put_work_experience(p_id uuid,p_kind text,p_organization text,p_role_title text,p_start_date date,p_end_date date,p_description text) returns uuid`, and `remove_work_experience(p_id uuid) returns uuid`. Catalog facts do not prove runtime behavior.
- Official Supabase CLI type generation for `public,studos_v2` now produces `report/database.generated.ts`. The reconstructed `docs/audits/database.generated.ts` was not copied. The generated contract includes the new table and RPC signatures.
- `npx.cmd tsc --noEmit -p tsconfig.json` passes (exit 0); the previous missing-module and TS7053 errors are resolved without `any` or suppression.
- No authenticated nonproduction app session, synthetic account pair or persisted mutation test evidence was available. No Phase 4 mutation is runtime verified.
- The current `.env` enables several development read previews. Before this reconciliation, content, interaction and collaboration write gates could be enabled by those flags. `src/services/v2/core/v2WriteAuthority.ts` now has `V2_MUTATION_RUNTIME_APPROVED = false`, shared by all three domains. Toolkit writes remain separately hard-disabled. This is a frontend safeguard, not a database security boundary.
- Reachable V1 paths remain in AppContext/Home, poll cards, community details, Profile saved content, Search and Connect. See the Phase 3 inventory and `PHASE_4_REMAINING_V1_WRITES.md`.

### Current verification status

| Check | Current result | Limit |
|---|---|---|
| Official generated database types | PASS | CLI-generated for `public,studos_v2`; types do not prove behavior |
| Expo TypeScript compilation | PASS | `npx.cmd tsc --noEmit -p tsconfig.json`, exit 0 |
| Live structural catalog | PASS (read-only) | 43 tables / 37 functions / 36 authenticated / 0 anonymous; no operation-level behavior test |
| Expo Doctor | PASS | `npx.cmd expo-doctor`: 20/20 checks after aligning Expo SDK dependencies |
| Expo web export | PASS | `npx.cmd expo export --platform web --output-dir <unique temp>` exported 1,693 modules successfully; route bundling only, not authenticated functionality |
| `git diff --check` | PASS | Exit 0; only existing CRLF normalization warnings. Created-file whitespace check also passed. |
| Lint | PASS | `npm.cmd run lint`: exit 0, no warnings or errors after correcting the reported hook/compiler lint issues |
| Authenticated V2 mutations / persistence | NOT RUN | Requires approved nonproduction authenticated session and fixtures |

Write approval remains false until authenticated nonproduction testing demonstrates persistence, ownership/privacy enforcement, duplicate handling and failure recovery. Phase 4 is not complete.

### Follow-up fixes — 2026-12-13

Resolved all reported static/build errors: aligned the six Expo SDK dependencies using `npx.cmd expo install --fix`; fixed the React Compiler memoization dependency and synchronous-effect state update lint errors; removed stale logo state effects and unused/type-style warnings; preserved account isolation by keying hook snapshots and hiding prior-account results during refetch. Updated `package.json` and `package-lock.json` through Expo's installer. The installer reports 11 npm audit vulnerabilities (8 low, 1 moderate, 1 high, 1 critical); no broad `npm audit fix` was run.

Final checks after those edits: TypeScript PASS, lint PASS (0 errors, 0 warnings), Expo Doctor PASS (20/20), Expo web export PASS (1,693 modules), and `git diff --check` PASS. Authenticated V2 mutation/persistence tests remain NOT RUN, so the hard-off mutation approval remains false and Phase 4 is still incomplete.
