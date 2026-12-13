# StudOS V2 Toolkit, Teams, and Service Category Cutover

## Status

**Partial implementation; cutover is not complete.** The Home service composer now uses the same canonical V2 service repository as Connect. Toolkit review summaries now use the aggregate RPC shown in the latest supplied catalog, and the tool submission form is wired to the existing V2 submission RPC behind its disabled approval gate. Formal team writes remain on the existing shared `public` team path because the supplied deployed catalog does not contain the V2 team/application mutation contract needed for a safe cutover.

No remote SQL was executed. No records were created, modified, migrated, or removed. The supplied catalog snapshot was captured on 2026-12-12; it is exported evidence, not a fresh authenticated check during this task.

## Root causes and corrections

### Home service category

`PostComposerModal` uses the shared `ServiceCategoryPicker`, which returns the selected `studos_v2.categories.id`. The Home V2 branch in `src/app/(tabs)/index.tsx` treated this UUID as a tag and used the generic content draft. That omitted the canonical `contents.category_id` relationship. The separate non-Home service branch already called the V2 service adapter.

Home service submissions now go through `studentServicesService.create`, the same V2 service repository used by Connect. The repository resolves the submitted category UUID against the V2 service directory, supplies it as `categoryId` to the V2 content draft, publishes the service, reloads the V2 record, and confirms ownership. The Home state is updated only with that server-returned record. Price validation, visibility, and availability description are retained. There is no V1 fallback in this path.

This is a source-level correction. The V2 category rows and successful publication were not authenticated-runtime verified in this session.

### Toolkit

The supplied catalog and generated database types both contain `studos_v2.get_tool_review_summaries(uuid[])`. The old repository implementation incorrectly threw that no aggregate RPC existed. The repository now calls it in batches of no more than 50 unique canonical tool IDs, and the detail hook/UI displays the approved review average/count or a genuine no-review state.

The Submit Tool screen now has an actual call path to `submit_tool`, preserves entered form values on failure, prevents repeated submit presses, reloads the user's submissions after success, and displays the database error. The screen remains disabled by `V2_TOOLKIT_DATABASE_WRITES_APPROVED = false`; this gate was not enabled because the requested two-account persistence and authorization tests could not be run.

## Verified Toolkit database evidence

The catalog records these authenticated, `SECURITY DEFINER`, empty-search-path RPCs:

| RPC | Signature / behavior evidenced by snapshot | Frontend status |
|---|---|---|
| `studos_v2.submit_tool` | `(p_name text, p_slug text, p_url text, p_description text DEFAULT '', p_pricing text DEFAULT NULL) RETURNS uuid`; validates required fields and HTTPS URL; inserts with `submitted_by = auth.uid()` and table default verification status | Repository and form call path exist; gate remains off |
| `studos_v2.submit_tool_review` | `(p_tool_id uuid, p_rating smallint, p_use_case text DEFAULT NULL, p_review text DEFAULT NULL) RETURNS uuid`; validates rating and content; upserts one review per author/tool and resets status to pending | Repository method exists; detail UI still presents read-only controls |
| `studos_v2.set_tool_bookmark` | `(p_tool_id uuid, p_enabled boolean) RETURNS boolean`; authenticated, idempotent insert/delete scoped to `auth.uid()` | Repository method exists; UI mutation remains disabled |
| `studos_v2.get_tool_review_summaries` | `(p_tool_ids uuid[]) RETURNS TABLE(tool_id uuid, review_count bigint, average_rating numeric, rating_breakdown jsonb)`; authenticated, maximum 50 IDs, only approved reviews on verified tools | Newly connected to detail hook/UI |
| `studos_v2.submit_report` | `(p_target_type text, p_target_id uuid, p_reason text, p_details text DEFAULT NULL) RETURNS uuid`; snapshot supports `tool` and `tool_review` targets | Repository method exists; UI mutation remains disabled |

The snapshot shows authenticated EXECUTE and no anonymous EXECUTE for these RPCs. It shows Toolkit tables with RLS enabled and authenticated table privileges limited to SELECT. These catalog facts do not replace two-account API tests or prove current live state.

### Missing Toolkit contracts

The catalog does not show tool edit/deactivation RPCs, category/logo parameters on `submit_tool`, or any offer submission/edit/removal RPC. `tool_offers` has no submitter/owner column in the exported columns; authenticated direct table writes are not granted. Its read policy exposes verified, unexpired offers for verified tools. `tool_category_links` likewise has no authenticated write grant. Therefore the requested logo/category assignment and student offer lifecycle cannot be enabled with the current exported contracts. They require additive database contracts and a refreshed generated type file before frontend RPC calls can be safely compiled and used.

No administrative authorization source for tool/offer verification was established from the reviewed evidence. New client-controlled verification actions would be unsafe; verification must remain unavailable until a trusted database-admin role/claim contract is confirmed.

## Teams and applications

Current source paths still use shared `public` infrastructure:

- `AppContext.createTeam` calls `sharedContentService.create('teams', ...)`.
- Team listing reads shared team identity from `public.teams` and `public.profiles`; visible membership comes from the authenticated user's self-scoped `studos_v2.team_members` rows. It no longer queries the unavailable `public.team_members` or `public.team_applications` relations.
- Applying inserts into `public.team_applications`.
- Decisions call `public.respond_to_team_application_021`.
- `v2TeamRepository` reads public team identity plus V2 `team_members`/opening records, but its formal team mutation methods throw “unavailable” because no reviewed V2 RPC exists.

The supplied catalog confirms `public.teams` and `studos_v2.team_members`; the latter has only authenticated SELECT privilege and a self-read policy. The V2 relation listing contains neither a V2 formal `teams` entity nor a V2 application relation. The catalog does not list `public.team_members`, `public.team_applications`, or `public.respond_to_team_application_021`, despite the legacy write paths in source. The active team listing no longer reads those missing public relations, eliminating the `PGRST205` read warnings without treating missing application data as an empty result. Legacy application writes remain unsupported until a reviewed V2 contract exists. No team identifiers, application statuses, or historical records were changed.

Consequently, team creation, editing, archival, applications, decisions, roster authorization, and transactional capacity enforcement are **not cut over to V2**. Do not enable V2 team writes or remove the current shared path until a reviewed V2 model/RPC set exists, exact legacy tables are confirmed, migration mapping/counts are validated, and concurrency/cross-account tests pass.

## Write gates and test accounts

- Toolkit gate: `V2_TOOLKIT_DATABASE_WRITES_APPROVED = false` (unchanged).
- General mutation master gate: `V2_MUTATION_RUNTIME_APPROVED = false` (unchanged).
- Service gate: `V2_SERVICE_DATABASE_WRITES_APPROVED = false` (unchanged).
- No Toolkit or team database mutation was attempted.
- No authenticated nonproduction test sessions or credentials were available to this run. No production mutation was attempted.

The frontend approval constants are only UI safeguards; server-side RPC authorization remains the security boundary.

## Files changed

- `src/app/(tabs)/index.tsx` — unified Home service publishing through the V2 service repository and canonical category ID.
- `src/services/v2/toolkit/v2ToolkitRepository.ts` — connected the catalog-confirmed aggregate RPC with bounded batching.
- `src/hooks/v2/useV2Toolkit.ts` — loads the authorized review summary for tool details with account/stale-response protection.
- `src/app/toolkit/[id].tsx` — displays server-provided approved summary rather than claiming no aggregate exists.
- `src/app/toolkit/submit.tsx` — wired form submission to the existing V2 RPC while respecting the default-off gate.
- `docs/STUDOS_V2_TOOLKIT_TEAMS_SERVICES_CUTOVER.md` — this status and evidence report.

## Verification

| Check | Result |
|---|---|
| `npx.cmd tsc --noEmit -p tsconfig.json` | PASS |
| `npm.cmd run lint` | PASS |
| `npx.cmd expo-doctor` | PASS — 20/20 checks |
| `git diff --check` | PASS |
| Authenticated Toolkit create/review/bookmark tests | NOT RUN — no usable nonproduction authenticated sessions were available |
| Toolkit ownership/cross-account denial tests | NOT RUN |
| Toolkit logo/category and offer lifecycle | BLOCKED — required database contracts absent from supplied catalog |
| Formal team migration/backfill | BLOCKED — V2 team/application write model absent and source/catalog mismatch unresolved |
| Service category read/publish persistence | NOT RUN — no authenticated nonproduction run |

The repository has no dedicated unit/integration test script configured in `package.json`; no new test runner or dependencies were added.

## Remaining work before cutover

1. Refresh the authenticated catalog to reconcile the public team-application source references with deployed relations/functions.
2. Approve and apply additive Toolkit RPCs for owner editing/deactivation, logo/category submission, and offer lifecycle, including offer submitter ownership, strict authenticated grants, and moderation authorization design.
3. Regenerate official Supabase types after database changes; do not represent proposed function types as generated live types.
4. Define a canonical V2 formal-team/application schema and transactional RPC contract, including capacity locking and migration mapping. Validate source row counts/relationships before backfill.
5. Run the specified isolated two-account tests in nonproduction, including persistence, cross-account denial, team concurrency, and no legacy duplicate writes.
6. Only then enable individually approved write gates. Keep all current gates unchanged until that evidence exists.
