# Mock, sample and demo data audit

## Findings

| ID | Evidence | Classification | Risk / recommendation |
|---|---|---|---|
| AUD-0030 | `src/services/shared/supabase.ts:21-23` comment explicitly says local/demo screens remain usable without Supabase; null client path is guarded by `requireSupabase()` | D — development/local fallback, exact consuming paths need review | Do not equate “Supabase absent” with safe mock behavior; trace data source by each screen and ensure errors are not converted into fake records |
| AUD-0031 | `src/services/shared/profiles/studentIdentity.ts:3-8` distinguishes Auth-backed `real` identity from `demo`; `/student/[type]/[id]` accepts both | C/D — demo identity compatibility | Routes must not permit demo identity to receive real requests; current Connect code contains explicit view-only checks. Verify all entry points before removal |
| AUD-0032 | `src/components/connect/ConnectExperience.tsx` blocks service/team requests for demo/uncontactable profiles and labels unavailable team request flow | D — safety placeholder/state | Preserve; not fake content |
| AUD-0033 | Migration 014/015 preflight mentions expected demo profile/identity counts; migration 017 adds `demo_author_id` support; migration 024 explicitly excludes demo/legacy idea rows | E — historical data/schema semantics | Preserve historical migrations and discriminator behavior; never bulk-delete demo-linked historical records from static evidence |
| AUD-0034 | `src/app/teams/[id].tsx` hides “Message” for demo team leader identities | D — explicit capability gating | Preserve unless identity model is changed and verified |
| AUD-0035 | `src/components/connect/FindTalentExperience.tsx` uses display fallback text such as “Open to joining a team”, “No introduction provided”, and “Not specified” | D — UI placeholders for null public data | Not fake student data. Consider product review only; do not delete based on keyword scan |
| AUD-0036 | `supabase/previews/team_opening_details_backfill_preview.sql` (untracked) filters records with synthetic/test/e2e markers | B/E — test/backfill preview logic | Do not treat as production fixture records; inspect only under an approved DB review |
| AUD-0037 | `src/services/v2/core/v2Diagnostics.ts` contains a no-private-fixture diagnostic message and logs safe counts/status | C — development diagnostics | Feature is gated; preserve security comments and verify build-time flag before classifying |

The keyword scan found many ordinary `placeholder` attributes and references to project `demo_url`; these are not demo content. No hard-coded fake student/service listing was proven to be served on a production discovery path in this audit. No production mock is marked SAFE REMOVE.

## High-risk review

Inspect every `supabaseConfigured` fallback with real unauthenticated/offline tests. Specifically, a thrown Supabase error must remain an error rather than falling through to `dataService` local records in an authenticated flow. `studentServicesService`, `studentDirectoryService`, profile detail and Home are source-aware and require per-operation tracing. This audit did not run the app or query production data, so no claim is made that the fallback paths are harmless or leaking.

## Cleanup execution update — 2026-12-14

No mock/demo records, test fixtures, or database rows were deleted. The eight findings remain preserved as follows: AUD-0030 local Supabase fallback requires per-screen runtime review; AUD-0031 demo identity is still a compatibility/security discriminator; AUD-0032 request gating remains protective; AUD-0033 historical migration semantics remain; AUD-0034 team message gating remains; AUD-0035 null-data display labels remain; AUD-0036 unexecuted backfill preview remains user work; AUD-0037 development diagnostics remain useful. No production database cleanup was previewed or executed. The Opportunities retirement did not alter these demo-related paths.
