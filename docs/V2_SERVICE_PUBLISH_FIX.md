# StudOS V2 Service Publishing Fix

## Status

The Add service workflow is connected to the canonical V2 content lifecycle, but **publishing remains disabled**. The configured production Supabase project cannot be used for mutation testing, and no synthetic nonproduction accounts/environment were available in this task. The dedicated approval remains `false`; this is not an operational activation.

## Root cause

`V2_MUTATION_RUNTIME_APPROVED` is `false`, which blocks generic content writes. Service creation previously requested the generic `content` write domain, so the shared authority rejected the operation before its RPCs ran. Service creation now uses an independent `service` domain and has its own default-off approval constant. This keeps the service review independent and does not enable other content writes.

The UI also used only React state to suppress repeat taps. Since state updates are asynchronous, closely repeated presses could enter the submit handler before the disabled state rendered. The service form now shares one in-flight promise, preventing duplicate calls synchronously.

## Database contract evidence

The generated contract at `report/database.generated.ts` gives these signatures:

- `create_content(p_kind, p_title, p_description?, p_visibility?, p_institution_id?, p_details?, p_options?) -> uuid`
- `edit_content(p_id, p_title, p_description, p_category_id?) -> uuid`
- `publish_content(p_id) -> uuid`
- `remove_content(p_id) -> uuid`

The catalog snapshot `docs/audits/V2_LATEST_DATABASE_CATALOG.txt` records `create_content` as `SECURITY DEFINER`, with an empty search path and authenticated EXECUTE. Its service detail allowlist is `pricing_type`, `price_amount`, `currency`, `delivery_mode`, and `is_available`; it creates the `contents` row using `auth.uid()` and inserts the associated service detail. The user also confirmed the service detail fields and authenticated RPC grants. These are catalog/user-provided contract findings; this task did not re-inspect the live database.

The service flow resolves a configured V2 category, invokes `create_content` through the V2 content draft, applies the category with `edit_content`, calls `publish_content`, and reloads the returned canonical V2 content ID. The returned service is checked against the signed-in Auth user before the UI reports success. It does not insert into `public.services`.

The form maps title, category, description, fixed INR price, and visibility. A zero price maps to `pricing_type: 'free'` with `price_amount: 0`; a positive price maps to `pricing_type: 'fixed'`. The detail payload contains only the catalog-supported keys and includes `currency: 'INR'`, `delivery_mode: 'online'`, and `is_available: true`.

## Implementation changes

- Added an independent `V2_SERVICE_DATABASE_WRITES_APPROVED = false` gate. Other write gates were not enabled.
- Passed the service write domain through the existing V2 draft lifecycle and its RPC calls.
- Added a pure service payload mapper with validation for required text, visibility, supported pricing, nonnegative INR values, and at most two decimal places.
- Added single-flight submission handling for the service form.
- On a server-confirmed result, the modal closes, the Connect discovery feed refreshes, and the confirmed service is upserted into the visible list. A success alert follows confirmation. If publishing or the confirming read fails, the form remains open, entered values remain in component state, and the actual error is displayed.
- Existing service update and removal flows also require the service approval gate and owner confirmation. Service detail editing still rejects price, delivery, availability, or visibility changes because there is no verified service-specific update contract for those fields.

## Files changed for this task

- `src/services/v2/core/v2WriteAuthority.ts`
- `src/services/v2/content/v2ContentWriteRepository.ts`
- `src/services/v2/services/v2StudentServicesRepository.ts`
- `src/services/v2/services/v2ServicePayload.mjs`
- `src/services/v2/services/v2ServicePayload.d.mts`
- `src/services/v2/services/submissionGuard.mjs`
- `src/services/v2/services/submissionGuard.d.mts`
- `src/components/connect/ConnectExperience.tsx`
- `tests/service-publishing.test.mjs`
- `docs/V2_SERVICE_PUBLISH_FIX.md`

The checkout already contains broad unrelated modifications; this list describes the files touched for the service publishing task, not the full Git working-tree change list.

## Verification results

| Check | Result | Evidence / limitation |
|---|---|---|
| Payload mapping and validation tests | PASS | `node --test tests/service-publishing.test.mjs`: 4 passed, 0 failed |
| Duplicate submission guard test | PASS | Confirms one operation for overlapping calls |
| Error propagation and retry test | PASS | Confirms original error is preserved and the lock resets |
| `npm.cmd run lint` | PASS | Exit code 0 |
| `npx.cmd expo-doctor` | PASS | 20/20 checks passed |
| `npx.cmd tsc --noEmit -p tsconfig.json` | PASS | Exit code 0, no diagnostics |
| `git diff --check` | PASS | Exit code 0; Git emitted only existing LF/CRLF normalization warnings |
| Authenticated create/publish persistence | NOT RUN | No synthetic nonproduction test environment/accounts available; production mutations were not attempted |
| Cross-account edit/remove denial | NOT RUN | Requires two synthetic authenticated accounts and database API testing |
| Restart/feed persistence | NOT RUN | Requires authenticated nonproduction runtime testing |

## Remaining blockers

1. Provide an authorized nonproduction Supabase environment with two synthetic authenticated accounts.
2. Verify create and publish persistence, returned canonical ID, owner access, and another account's denied edit/remove behavior through the authenticated API.
3. Verify service RLS and the live grants for the exact RPC overloads in that nonproduction project.
4. After those tests pass, explicitly authorize the independent service gate. Do not enable the generic content, interaction, or collaboration gates as a substitute.
5. The existing contracts do not establish an RPC for editing service detail fields such as price, delivery mode, availability, and visibility. Those edits remain unavailable; generic title/description/category editing should also be exercised in the nonproduction tests before enabling the gate.

## Is Publish service operational?

The earlier implementation report recorded `V2_SERVICE_DATABASE_WRITES_APPROVED = false`. On the current category-fix checkout, that constant is `true`; this category task did not change it. The V2 lifecycle is wired and no V1 fallback is used for new service creation, but successful persistence and cross-account authorization still have not been authenticated-tested. Treat operational readiness as unverified until those tests pass.
