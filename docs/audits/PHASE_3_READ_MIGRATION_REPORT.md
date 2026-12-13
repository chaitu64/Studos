# Phase 3 — V1-to-V2 Read Migration Report (Fresh Reconciliation)

Date: 2026-12-13
Scope: current checkout source inspection and read-only deployed catalog/type verification. This is a fresh reconstruction because the earlier Phase 3 reports were not present in the checkout or Git history. It does not claim historical Phase 3 tests.

## Summary

The application is **not V2-only**. Several V2 read repositories are implemented and selected by development-only flags. Their own request failures generally surface through error state rather than silently falling back, but disabling a flag selects a separate legacy read implementation. Multiple screens and shared state still call legacy services directly, even when a V2 preview exists.

The old catalog at `docs/audits/V2_LATEST_DATABASE_CATALOG.txt` is stale relative to a read-only query against the configured Supabase project. Current query results: PostgreSQL 17.11; 43 V2 base tables; 37 V2 functions; 36 authenticated EXECUTE grants; zero anonymous EXECUTE grants; RLS enabled on all 43 tables. The delta from the snapshot is `work_experience` plus `put_work_experience(uuid,text,text,text,date,date,text) returns uuid` and `remove_work_experience(uuid) returns uuid`. These counts do not establish application behavior or prove policies are correct.

Official Supabase CLI-generated types were written to `report/database.generated.ts` for `public,studos_v2`. The reconstructed `docs/audits/database.generated.ts` was not copied or treated as generated. TypeScript passes with the official file (see verification below).

For a future refresh, an authorized operator can use `npx.cmd supabase db query --remote --read-only --output-format json "<read-only catalog SELECT>"` and `npx.cmd supabase gen types typescript --project-id <PROJECT_REF> --schema public,studos_v2 > report/database.generated.ts`. Do not put credentials in command arguments or commit them. This task queried live aggregate counts but did not replace the full detailed catalog export with partial results.

## Evidence and read-path map

| Feature/read path | Current V2 path | Legacy or shared path still reachable | Flag / identifier | Migration disposition |
|---|---|---|---|---|
| Home feed | `src/app/(tabs)/index.tsx` calls `v2FeedRepository.page()` when `V2_HOME_FEED` is on; canonical content UUID routes to `/v2-content/[id]` | Same screen and `AppContext` load `postService.feed`; Home still separately loads legacy problems, help requests and services | `V2_HOME_FEED`, V2 content UUID | V2 feed is source-inspectable for represented types; category coverage and full legacy replacement remain incomplete |
| Content details | `src/app/v2-content/[id].tsx` uses `v2FeedRepository.detail()` and idea detail repository | `/post/[id]`, `/community/[kind]/[id]`, `/service/[id]` remain reachable legacy detail routes | Route identity is a V2 content UUID only on the V2 route | Keep source-aware routes; do not pass prefixed/legacy IDs into V2 calls |
| Ideas / Idea Hub | `v2IdeaHubRepository` discovery/detail/saved rows; V2 content route for V2 IDs | `ideasService` remains used by AppContext, directory and legacy Idea Hub branches | `V2_IDEA_HUB`; V2 flag is false in current `.env` | V2 read exists, not exclusive; V1 reads remain active on flag-off paths |
| Swipe / open roles | `v2SwipeRepository.teamOpenings()` via `ConnectExperience` | `studentCommunityService.teamOpenings()` when flag off; student directory and services remain legacy/shared | `V2_SWIPE`; V2 flag false in `.env`; opening IDs are `v2:<content UUID>` adapter values and must be resolved explicitly | Only open V2 ideas/projects/team openings path is present; student/service discovery intentionally remains distinct |
| Academic resources | `v2AcademicResourceRepository.page/get`; resource detail selects V2 route/source where flagged | `resourceApi`, `studyHubPdf` and shared academic PDF services retain public `study_resources` paths and storage operations | `V2_ACADEMIC_RESOURCES`; flag true in `.env`; V2 resource content UUID | V2 metadata reads exist. Full upload/storage authorization and exclusive routing need runtime/storage verification |
| Own/public Profile | `v2ProfileRepository.load/contentPage/problemSolutionsPage` under Profile flag; V2 sections use content UUID | Profile still reads `postService.feed`, legacy save tables, services, problems/help and resources; student portfolio aggregation uses `studentDirectoryService` | `V2_PROFILE`; flag true in `.env`; `public.profiles.auth_user_id` corresponds to auth identity, not profile row ID | Partial V2 preview. Owner-only profile extensions are RLS-limited; never equate profile row IDs with auth IDs |
| Polls | V2 feed/detail/interaction repository exposes options/current vote/results | `pollService.get/create/vote` and `CommunityPollCard` remain reachable; create form chooses V2 only under Home flag | `V2_HOME_FEED`; poll content UUID/options IDs are distinct | Read contract source-inspectable; complete poll UI and permissions require runtime verification |
| Problems/help/services | V2 content can represent supported `problem` and `help_request`; V2 solution component/repository exists | Home, community detail, Search, Profile and Connect directly invoke `studentCommunityService`, `problemInteractionService`, `studentServicesService` | Primarily legacy; no flag-complete repository/adapter wiring | Not safe to declare migrated; legacy reads are reachable |
| Search/directory | V2 sources appear in individual V2 screens/repositories | `src/app/search/index.tsx`, `studentDirectoryService.ts` aggregate legacy community/services/resources/ideas and retained public profiles | Mixed aggregation; IDs and routes depend on result kind/source | Migrate each collection separately, preserving `public.profiles` and shared opportunity sources |
| Toolkit | `v2ToolkitRepository` reads tools/categories/offers/reviews and own bookmarks | Toolkit feature routes are V2 repository based; shared Auth/profile fields remain public | `V2_TOOLKIT`; flag true in `.env` | V2 read implementation exists; check per-route flags and live RLS before calling fully verified |
| Chat, opportunities, notifications, identity | Intentionally retained shared services and public infrastructure | Public/shared source | Not a V2 application-content fallback | Keep as shared infrastructure unless a specific replacement contract is approved |

## Flag behavior observed

`src/services/v2/core/v2FeatureFlags.ts` gates Home, academic resources, ideas, Swipe, interactions, profile, Toolkit and diagnostics with `__DEV__ && EXPO_PUBLIC_* === 'true'`. Therefore release builds ignore these development flags. Flag-off branches in Home, Study, Idea Hub, Connect and other callers can select legacy data/services; the V2 repository itself does not silently fallback after its own failed request. The independent branches still mean V2 is not the exclusive read source.

Safe read-only flag values found in `.env`: Home=true; Academic=true; Profile=true; Interactions=true; Toolkit=true; Idea Hub, Swipe and Collaboration are unset/false. No secret values were displayed.

## Read paths safe to migrate next

1. Home content types already returned by the V2 feed and verified against canonical content UUIDs, after confirming the item adapter/renderers support every subtype.
2. Idea Hub discovery/detail, preserving V2 route source and request errors.
3. Academic metadata reads where metadata authorization is established; file access remains separately gated on actual Storage authorization.
4. Profile authored V2 content pages with independent bounded cursors; do not replace shared profile identity.
5. Toolkit directory reads where the current verified/public RLS contract applies.

Do not switch problem/help/service directory, legacy saved-content aggregation, resource uploads/PDF downloads, or student search wholesale until the exact contract and end-to-end identifier route are verified.

## Identity and fallback rules

- V2 content/idea/project/resource IDs are UUIDs in `studos_v2.contents`; they must open `/v2-content/[id]` or the dedicated V2 resource route.
- Swipe adapter IDs may be prefixed (`v2:`); strip and validate only at an explicit adapter boundary.
- Team-opening content UUID and retained `public.teams.id` are different identifiers.
- Profile application identity is `auth.users.id` / `public.profiles.auth_user_id`; it is not automatically the profile table primary key.
- Toolkit tool, offer, review IDs are domain IDs and must never be supplied to generic content RPCs.
- Legacy rows have no implicit V2 mapping. Do not treat UUID shape as proof of source.

## Validation

| Check | Result | Evidence / limit |
|---|---|---|
| Official generated database type file | PASS | Supabase CLI remote generation for `public,studos_v2`; output at `report/database.generated.ts` |
| TypeScript | PASS | `npx.cmd tsc --noEmit -p tsconfig.json`, exit 0 after type generation |
| Live catalog counts | PASS (read-only) | PostgreSQL catalog query via authenticated Supabase CLI read-only query; 43 tables, 37 functions, 36 auth execute, 0 anon execute; all 43 RLS-enabled |
| Phase 3 authenticated application reads | NOT RUN | No authenticated Expo session provided; SQL catalog inspection is not app runtime verification |
| Cross-account privacy / Storage | NOT RUN | Requires synthetic authenticated accounts and authorized Storage API sessions |
| Earlier Phase 3 tests | NOT RECOVERED | Reports were absent in checkout and Git history; no earlier results are asserted |

## Verdict

Phase 3 cannot be marked complete from source inspection alone. V2 read repositories and several flag-selected paths exist, but legacy reads remain reachable and authenticated runtime privacy/persistence tests were not performed. Safe continuation is feature-by-feature, keeping identity, chat, opportunities and other explicitly shared infrastructure intact.
