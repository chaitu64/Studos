# V2 Toolkit Submit Tool Activation

## 2026-12-13 integration update

This section supersedes earlier statements below wherever they describe the old `submit_tool` contract or say logo, category, and offers have no RPC. Those statements are retained as implementation history.

The Toolkit UI and repository now also use the four deployed RPC signatures supplied by the owner:

- `studos_v2.submit_tool_with_details(p_name text, p_slug text, p_url text, p_description text, p_pricing text, p_logo_url text, p_category_id uuid) RETURNS uuid`
- `studos_v2.update_submitted_tool(p_tool_id uuid, p_name text, p_url text, p_description text, p_pricing text, p_logo_url text, p_category_id uuid) RETURNS uuid`
- `studos_v2.submit_tool_offer(p_tool_id uuid, p_title text, p_description text, p_eligibility text, p_redemption_url text, p_expires_at timestamptz) RETURNS uuid`
- `studos_v2.update_submitted_tool_offer(p_offer_id uuid, p_title text, p_description text, p_eligibility text, p_redemption_url text, p_expires_at timestamptz) RETURNS uuid`

The Home-independent Toolkit form now loads V2 categories, stores the selected category UUID, accepts an optional HTTPS logo URL, and sends both through `submit_tool_with_details`. It reloads the returned tool by UUID and `submitted_by`, then compares the saved submitted values and category relationship before reporting success. The form retains entered values on errors and avoids an immediate duplicate press. Owner tools show their actual verification status and can be opened in an edit draft.

The detail route now shows the authenticated user's own offers by filtering `tool_offers.submitted_by` to the current Auth user; the My Submissions screen lists each offer and its actual moderation state. Selecting one opens the owner edit form, backed by `update_submitted_tool_offer`. This read follows the live `tool_offer_submitter_read` policy confirmed by the owner. The new offer read and edit behavior is implemented, but the write gate remains closed pending runtime authorization tests.

The legacy generated database types and local catalog predate the four RPCs and the `tool_offers.submitted_by` column. There is no installed Supabase CLI, project-ref link, or Supabase access-token environment variable in this workspace, so official type regeneration is blocked. A narrow temporary type adapter documents the owner column and RPC arguments supplied/confirmed by the owner; it must be replaced by CLI-generated types once authenticated CLI access is configured.

### Current write gates and test status

- Tool submit, tool edit, offer submit, and offer edit are all hard-disabled by independent constants pending authenticated persistence/readback, anonymous denial, and cross-account authorization tests. The old local development override no longer enables this newly deployed RPC contract.
- Tool edit and offer submit/edit each use separate hard-off constants; all remain false pending authenticated persistence, owner readback, anonymous denial, and second-account authorization tests.
- Toolkit review, bookmark, and report operations remain behind the existing broad false gate.
- No authorized staging write context or synthetic second-account session was available. `.env.test.local` disables writes and points at the application project while app-project writes are disallowed, so it was not used for mutations. The live RPC/policy facts in this update are owner-confirmed, not independently queried. No RPC was called and no database record was created or changed.
- Owner offer reads now use the owner-confirmed `submitted_by = auth.uid()` RLS policy and always add the same `submitted_by` equality filter in the repository. This policy was not independently queried in this environment; live API verification remains NOT RUN.
- The supplied RPC signatures do not include an idempotency key. The UI suppresses concurrent repeated taps, but a timeout after server commit cannot be made transactionally idempotent by the client alone.

### Files changed in this update

- `src/services/v2/toolkit/v2ToolkitMutationContract.ts` (temporary narrow TypeScript contract for supplied RPCs; replace after official type generation)
- `src/services/v2/toolkit/v2ToolkitRepository.ts`
- `src/services/v2/toolkit/v2ToolkitFlags.ts`
- `src/hooks/v2/useV2Toolkit.ts`
- `src/app/toolkit/submit.tsx`
- `src/app/toolkit/[id].tsx`
- `docs/STUDOS_V2_TOOLKIT_WRITE_ACTIVATION.md`

### Verification in this update

| Check | Result |
|---|---|
| TypeScript (`npx.cmd tsc --noEmit -p tsconfig.json`) | PASS |
| Expo web export to `.tmp-toolkit-export-activation-20261213` | PASS after final source changes; route bundle completed |
| ESLint (`npm.cmd run lint`) | PASS on rerun after deferring category loading from the effect |
| Expo Doctor | PASS, 20/20 after sandbox network failure was retried with network access |
| Authenticated create/update/offer persistence | NOT RUN; no authenticated staging session |
| Cross-account ownership denial | NOT RUN; no second synthetic test account/session |
| Anonymous RPC denial and deployed EXECUTE grants for new RPCs | NOT RUN; latest local catalog predates the four RPCs |
| Owner-scoped offer read and edit form | IMPLEMENTED from owner-confirmed `submitted_by` and RLS contract; authenticated API result NOT RUN |
| Official Supabase type regeneration | BLOCKED; `supabase` CLI/link/auth is not available in the workspace |

The final `git diff --check` completed with no whitespace errors; Git emitted only line-ending normalization notices for existing working-tree files. A later path-scoped `git diff --stat` could not run because Git reported a dubious-ownership/safe-directory restriction; no global Git configuration was changed.

### Fresh validation rerun

| Check | Result |
|---|---|
| TypeScript (`npx.cmd tsc --noEmit -p tsconfig.json`) | PASS |
| ESLint (`npm.cmd run lint`) | PASS, 0 errors and 1 warning at `src/components/connect/V2TeammatesExperience.tsx:80` |
| Expo Doctor (`npx.cmd expo-doctor`) | PASS, 20/20 |
| Existing Node tests (`node --test`) | PASS, 13 passed, 1 staging test skipped, 0 failed |
| Toolkit authenticated submit/edit/offer persistence and ownership checks | NOT RUN; the available test configuration is not authorized for writes |

The remainder of this file records the previous activation attempt and is superseded by the 2026-12-13 update above. The current state has all four new mutation gates closed; the old development override does not activate them.

## Result

The frontend submission path now targets the existing `studos_v2.submit_tool` RPC only. Submit Tool is enabled in development when `EXPO_PUBLIC_STUDOS_TEST_ALLOW_WRITES=true`; the Expo-compatible flag was added based on the existing local `STUDOS_TEST_ALLOW_WRITES=true` approval. The broad `V2_TOOLKIT_DATABASE_WRITES_APPROVED` gate remains false, and reviews, bookmarks, and reports remain blocked. Production builds cannot enable the narrow tool-submission gate because it also requires `__DEV__`.

Authenticated persistence and second-account authorization tests were not available in this run. The development-only enablement is therefore for the owner's requested app verification; it is not evidence that those runtime tests passed.

No SQL was executed, no database permission was changed, and no tool row was created.

## Database contract evidence

The latest supplied catalog snapshot (`docs/audits/V2_LATEST_DATABASE_CATALOG.txt`, captured 2026-12-12) records:

- `studos_v2.submit_tool(p_name text, p_slug text, p_url text, p_description text DEFAULT '', p_pricing text DEFAULT NULL) RETURNS uuid`.
- Effective `authenticated` EXECUTE: true; `anon` EXECUTE: false.
- The function requires `auth.uid()`, validates name/slug/HTTPS URL/description/pricing lengths, inserts into `studos_v2.tools` with `submitted_by = auth.uid()`, and relies on the table's pending verification default.
- The catalog snapshot is the latest local evidence available here, not an authenticated live catalog query performed during this task.

The client uses the existing authenticated Supabase client and `v2ReadRepository.schema()` for both RPC and readback. It sends only the five supported parameters. Logo and category values are not sent; the form explains they are unavailable under this contract. Student offers remain unavailable and are never routed through this RPC.

## Implementation

- Repository input is normalized and checked against the exported database validation limits.
- A currently authenticated account is required.
- Submission calls the existing typed RPC and receives its canonical UUID.
- The repository then reloads by both returned UUID and `submitted_by = auth.uid()` and returns the actual row, including `verification_status`.
- A same-account retry with the same slug and same payload returns the existing row instead of creating a duplicate. Reusing the slug with different fields returns an error. Unique-conflict races are re-read and accepted only when the saved row matches the request.
- UI prevents repeated presses, validates name, slug, HTTPS URL, description and pricing, preserves fields on failure, reloads the owner's submission list, and reports the server's moderation status. It does not call the V1 schema.
- The Submit Tool button uses the separate, development-only `V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED` gate. The broader Toolkit gate remains false, so reviews, bookmarks, and reports stay disabled.

## Modified files

- `src/services/v2/toolkit/v2ToolkitRepository.ts`
- `src/app/toolkit/submit.tsx`
- `docs/STUDOS_V2_TOOLKIT_WRITE_ACTIVATION.md`

## Verification

| Check | Result |
|---|---|
| TypeScript | PASS |
| ESLint (`npm.cmd run lint`) | PASS |
| Expo Doctor | PASS, 20/20 |
| `git diff --check` | PASS |
| Authenticated `submit_tool` RPC persistence | NOT RUN — no authenticated session was available to this run |
| Owner-scoped V2 readback through a real session | NOT RUN |
| Second-account modification denial | NOT RUN |
| Anonymous execute denial via live API | NOT RUN in this task; catalog snapshot reports no anonymous EXECUTE |

The form currently uses only supported fields. Logo/category support and offer submission remain unavailable until separate V2 contracts are approved and applied. Tool editing/removal was not part of this activation and remains unsupported by the supplied catalog.

## Activation blocker

Do not change `V2_TOOLKIT_DATABASE_WRITES_APPROVED` to `true` until the following tests are run against the intended nonproduction project with two synthetic authenticated users:

1. Account A submits a valid unique-slug tool and receives a UUID.
2. A fresh owner-scoped read returns the same UUID, `submitted_by = Account A`, and the actual moderation status.
3. Account B cannot edit or remove A's row through the API; no such mutation RPC is exported in the supplied contract.
4. Anonymous execution is denied by the actual API.
5. Retry behavior does not create a second row.

The current environment exposed only Supabase URL/anon-key variable names, not authenticated test sessions. The anon-only V2 REST probe previously returned permission denied for `studos_v2`, so it cannot prove authenticated behavior. The owner must sign in with the synthetic test account(s) in a nonproduction app session and provide test execution access or results before the gate can be enabled.
