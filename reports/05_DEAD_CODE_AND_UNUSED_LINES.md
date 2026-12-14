# Dead code and unused-line audit

Static lint is evidence, not a whole-program proof. `npm.cmd run lint` completed with **0 errors and 2 warnings**:

| ID | Location | Symbol | Evidence | Runtime/build effect | Recommendation | Confidence |
|---|---|---|---|---|---|---|
| AUD-0020 | `src/components/connect/ConnectExperience.tsx:77:22` | `setOwnedTeams` | ESLint `@typescript-eslint/no-unused-vars`; setter is never read/called in current source | No direct runtime effect for setter; associated state may still be read elsewhere | Review/remove unused setter/state in a focused later cleanup; source has shared form branches | High for setter, medium for state |
| AUD-0021 | `src/components/connect/ConnectExperience.tsx:78:24` | `setTeamsLoading` | ESLint same rule | No direct runtime effect for setter; associated state/branch needs inspection | Review/remove setter/state only after confirming no modal route behavior | High for setter, medium for state |

`npx.cmd tsc --noEmit` fails on the current worktree. Primary evidence is the absent `report/database.generated.ts` imported with `../../../../report/database.generated` by V2 academic, collaboration, content, core, discovery, interaction, profile, services, teams and Toolkit repositories. Dependent TS7053 errors in `V2CollaborationPanel.tsx` and `v2FeedAdapter.ts` cannot be reliably assessed until the authoritative generated DB type is restored. Do not misclassify those downstream diagnostics as independent dead code.

Other promising review targets are not deletion findings: `ConnectExperience` contains legacy-compatible route and source logic; `AppContext` still supplies active screens; profile and home routes are large and mix responsibilities; code in `V2TeammatesExperience.tsx` and Problems modules is currently modified/untracked in the user's working tree. No broad line-removal estimate is defensible. Confirmed removable source lines: **0**. The exact two unused setter declarations are the only lint-identified candidates; no file deletion is justified.

No automatic formatter, fix mode, codemod, dependency analyzer install, or source modification was performed. ESLint diagnostics were run in non-fix mode.

## Current static-analysis findings

The current workspace reports 4 ESLint warnings and no ESLint errors. Fallow 3.58.0's latest JSON snapshot reports zero check findings, zero unused files/exports/types/dependencies, zero unresolved imports, zero circular dependencies and zero route collisions. It reports 53 textual clone groups, 125 clone instances and 1,248 duplicated lines across 177 analyzed files; clone similarity is not removable-line proof. The Fallow report notes 596 health-threshold findings, which are not classified as dead code.

### ESLint unused declarations

| ID | Location | Symbol | Evidence | Recommendation |
|---|---|---|---|---|
| AUD-0020 | `src/components/connect/ConnectExperience.tsx:77` | `setOwnedTeams` | `@typescript-eslint/no-unused-vars` | Review associated form state before any edit |
| AUD-0021 | `src/components/connect/ConnectExperience.tsx:78` | `setTeamsLoading` | Same ESLint rule | Review associated form state before any edit |
| AUD-0022 | `src/data/academicCatalog.ts:67` | `uniqueBranchValues` | Same ESLint rule | Check public data consumers and current working diff |
| AUD-0023 | `src/services/v2/collaboration/v2CollaborationRepository.ts:8` | `CollaborationStatus` | Same ESLint rule | Verify generated contract type replacement before removing |

### Concurrently deleted test files

The latest worktree marks these tracked tests deleted. The Fallow report says an earlier cleanup deleted five flagged tests at the user's request; this audit did not delete or restore them. They are listed as current worktree deletions and require explicit review because the audit instruction was read-only and the repository has no `test` npm script.

| ID | Path | Prior Fallow finding | Current status |
|---|---|---|---|
| AUD-0100 | `tests/profile-private-identity.test.mjs` | Static unused-file lead | Tracked file deleted in worktree |
| AUD-0101 | `tests/resource-publishing.test.mjs` | Static unused-file lead | Tracked file deleted in worktree |
| AUD-0102 | `tests/service-publishing.test.mjs` | Static unused-file lead | Tracked file deleted in worktree |
| AUD-0103 | `tests/v2-staging-preflight.mjs` | Static unused-file lead | Tracked file deleted in worktree |
| AUD-0104 | `tests/v2-team-opening.staging.test.mjs` | Static unused-file lead | Tracked file deleted in worktree |

The prior Fallow markdown snapshot (17 findings/12 missing-type imports) was superseded. The current snapshot plus TypeScript check indicate those imports now target `src/types/v2Database.generated.ts`. No dead-code item is classified SAFE REMOVE. No lines were removed by this audit.

## Cleanup execution update — 2026-12-14

Removed the four ESLint findings: `setOwnedTeams`, `setTeamsLoading`, `uniqueBranchValues`, and `CollaborationStatus`. In `ConnectExperience`, their permanently inert state and unreachable loading/team-choice branch were removed; the current V2 Open Roles handoff remains. No ESLint suppression was added.

Cleanup removed **3,020 source lines** across the retired feature and verified dead declarations/branches. This count is based on the cleanup diff against the starting worktree; it excludes documentation, generated output and pre-existing user changes. Latest `npx.cmd tsc --noEmit` passed. Latest `npm.cmd run lint` passed with **0 warnings and 0 errors**. No additional lint warnings remain.

The broad Fallow clone snapshot was not rerun; its previously reported 53 clone groups / 1,248 lines are not treated as completed removals. See report 07.
