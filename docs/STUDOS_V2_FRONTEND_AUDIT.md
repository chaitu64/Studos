# StudOS V2 Frontend Audit

Audit date: 2026-12-13
Scope: Static inspection of the current Expo/React Native source, its generated-type files, available database catalog export, package scripts, and current Git worktree. This audit did not modify application code, run database mutations, or alter Supabase.
Evidence labels: **Source verified** means observed in this checkout; **Export verified** means present in a local catalog/type export only; **Live verified** means queried from the deployed project during this audit. No database operation was live-verified in this audit.

## A. Executive summary

StudOS is **not V2-only**. It is a mixed V1/V2 frontend. Development-only V2 flags choose V2 previews for several features; disabling a flag can route reads and writes through legacy `public` tables and RPCs. Some features have V2 reads but incomplete or gated writes. The latest task-provided database changes (seven V2 profile/messaging/notification tables, policies, and signup trigger) are represented in `report/database.generated.ts`, but the available `docs/audits/V2_LATEST_DATABASE_CATALOG.txt` is older: it describes public messaging/profile contracts and does not list those seven V2 tables. It must not be used as proof of the newly deployed contract.

The source scan found **29 files with literal database relation or RPC calls through the default Supabase client**. The default client is created without a default schema override, so these calls address `public`; this includes legacy application data, retained public infrastructure, and several V2 adapters still obtaining profile/team/institution data from public. This is a file count, not a count of unique dependencies. Authentication (`auth.*`), Storage (`storage.*`) and Realtime are Supabase-managed services and are not public application tables.

| Measure | Finding |
|---|---:|
| Active Expo source files | 177 (`rg --files src` at audit time) |
| Files with default-client table/RPC calls | 29 |
| V2 repository folders present | 10 (academic, collaboration, content, core, discovery, interactions, profile, services, teams, toolkit) |
| Production V2 flags | Always false in this build because each is gated by `__DEV__` |
| Global V2 mutation approval | Hard-coded `false` |
| Toolkit mutation approval | Hard-coded `false` |
| Live V2 schema/RLS/grants/Storage verification performed | 0 |
| Source files changed by this audit | 0; only this report was created |

The repository worktree was already heavily modified before this audit (tracked modifications/deletions and untracked feature directories). Those changes were preserved. Git root is `C:/Users/leela/Desktop/studos`, branch `main`, worktree `d9d1715`; no separate worktree was listed.

## B. Dependency inventory

### Default-client and public dependencies

All calls listed below use the default schema unless a V2 typed schema accessor is explicitly noted. `requireSupabase()` and the shared client do not select `studos_v2`; therefore `.from(...)` and `.rpc(...)` calls on that client address `public`. The V2 schema boundary is `src/services/v2/core/v2ReadRepository.ts:11-18`.

| File | Default-schema relations/RPCs observed | Classification and status |
|---|---|---|
| `src/app/chat/room/[id].tsx` | `chat_rooms` | Public legacy community-room read; reachable route |
| `src/app/team-opening/[id].tsx` | `team_openings` | Public legacy opening detail read; reachable route |
| `src/components/chat/ChatPush.tsx` | `conversation_members`, `register_chat_device` | Public/shared push registration; V2 messaging device contract not established |
| `src/services/ideasService.ts` | `ideas`, `idea_sparks`, `idea_comments`, `idea_collaborators`, `idea_requests`, `profiles` | Legacy operations remain reachable; reads branch to V2 only for selected methods; several V2-mode mutation methods throw read-only errors |
| `src/services/issueReportService.ts` | `app_issue_reports` | Public application bug reports; distinct from content moderation reports; purpose-specific migration decision required |
| `src/services/pollService.ts` | `get_community_poll`, `poll_votes` | Legacy poll detail/vote path; V2 poll creation exists, resulting detail calls back into this service |
| `src/services/problemInteractionService.ts` | `get_problem_engagement`, `problem_votes`, `problem_saves`, `problem_suggestions`, `profiles` | Legacy problem interaction path; V2 solution component exists separately |
| `src/services/resourceApi.ts` | `study_resources`, `saved_resources`, `profiles` | V1 fallback reads remain; V2 resource writes/read methods are present in a different repository; caller source routing remains mixed |
| `src/services/shared/academic/academicPdfService.ts` | `academic_pdfs`, Storage bucket `academic-pdf-files` | Historical/shared PDF metadata and file path; not migrated as a V2 file workflow |
| `src/services/shared/institutions/institutionService.ts` | `institutions` | Shared directory source, but conflicts with target that application profiles/institution membership live in V2; institution directory retention needs an explicit contract |
| `src/services/shared/messaging/chatService.ts` | `profiles`, `conversations`, `conversation_members`, `conversation_requests`, `user_chat_settings`, `messages`; RPCs `chat_inbox_activity`, `direct_chat_contact_status`, `request_direct_conversation`, `respond_to_conversation_request`, `cancel_conversation_request`, `set_chat_request_preference`, `block_chat_user`, `send_chat_message_029`, `mark_chat_read` | Entire active chat data path uses default/public schema; incompatible with reported V2 messaging tables until migrated and verified |
| `src/services/shared/notifications/notificationService.ts` | `notifications` | List, update-read, and Realtime subscription use public |
| `src/services/shared/profiles/githubRepositoryService.ts` | `profile_featured_repositories` | Profile adjunct remains public; V2 featured-item contract exists in generated types but UI/service has not moved |
| `src/services/shared/profiles/profileService.ts` | `profiles`, `profile_private`; RPCs `ensure_student_profile`, `save_student_profile` | Signup/profile load/onboarding/edit path remains public; core cutover blocker |
| `src/services/sharedContentService.ts` | `team_members`, `team_applications`, `profiles`, `saved_opportunities`, `idea_comments`, `reports`, `post_collaborations`, `chat_rooms`, `chat_room_members`, `chat_room_messages`; RPC `respond_to_team_application_021` | Mixed legacy application, shared opportunity, and public chat-room service; migrate method-by-method, retain only explicitly approved shared domains |
| `src/services/studentCommunityService.ts` | `problems`, `help_requests`, `help_request_saves`, `help_request_comments`, `reports`, `team_openings`, `profiles` | Legacy community CRUD/interaction and opening paths remain |
| `src/services/studentDirectoryService.ts` | `profiles`, `team_openings`, `teams`, `idea_collaborators`, `ideas` | Mixed student directory and legacy portfolio/discovery aggregation |
| `src/services/studentIdeaBookmarksService.ts` | `idea_saves` | Legacy save path selected in Profile when the Idea Hub V2 flag is off |
| `src/services/studentServicesService.ts` | `services`, `service_saves`, `profiles` | V2 service repository is present, but flag-dependent reads still select V1; service writes are guarded in V2 mode and legacy behavior remains possible when V2 is disabled |
| `src/services/studyHubPdf.ts` | `study_resources` | Legacy PDF helper/delegation remains reachable |
| `src/services/v2/academic/v2AcademicResourceRepository.ts` | `institutions` plus V2 `contents`, `resource_details`, `attachments`, `bookmarks` | V2 resource reads plus a public institution lookup |
| `src/services/v2/collaboration/v2CollaborationRepository.ts` | V2 collaboration/content tables plus public `teams`, `profiles` | Mixed source; V2 content relationship reads still rely on public profile/team identity data |
| `src/services/v2/content/v2FeedRepository.ts` | V2 content/detail tables plus public `profiles` | V2 feed; author profile relation remains public |
| `src/services/v2/content/v2PostService.ts` | V2 content plus public `profiles` | V2 detail adapter; public author reads remain |
| `src/services/v2/core/v2Diagnostics.ts` | V2 probes plus public `profiles` | Diagnostics explicitly tests public profile source |
| `src/services/v2/discovery/v2IdeaHubRepository.ts` | V2 idea/content tables plus public `profiles` | V2 idea discovery with public author enrichment |
| `src/services/v2/discovery/v2SwipeRepository.ts` | V2 content/team-opening tables plus public `profiles`, `teams` | Mixed; team entity and student identity remain public |
| `src/services/v2/services/v2StudentServicesRepository.ts` | V2 services/bookmarks/categories plus public `profiles` | V2 service read path; profile enrichment remains public |
| `src/services/v2/teams/v2TeamRepository.ts` | V2 membership/opening tables plus public `teams` | V2 team relationships over retained public team records |

**Count methodology:** unique source files containing literal `.from('...')`/`.rpc('...')`-style calls on the default client; it includes both legacy application tables and intentionally/shared candidates. It does not count every indirect caller, every dynamic table name, or `auth`, Storage, and Realtime API use. The 29-file count is therefore a reproducible source metric, not a claim that all 29 should be deleted or that all are V1.

### V2 client and type boundary

- `src/services/shared/supabase.ts` creates the single authenticated Supabase client with `src/types/database.ts`; it checks the configured project ref against `vkdviiwejdthsrgaxtsg`. It does not set a default database schema.
- `src/services/v2/core/v2ReadRepository.ts:11-18` selects `studos_v2` using a typed client view imported from `report/database.generated.ts`. This is a TypeScript cast on the existing client, not a second client.
- `src/types/database.ts` and `report/database.generated.ts` are separate type contracts. The former is used for base client construction/public; the latter is used for V2. Drift must be checked against a fresh official CLI generation.
- `report/database.generated.ts` includes `studos_v2.profiles`, `profile_private`, `conversations`, `conversation_members`, `conversation_requests`, `messages`, and `notifications` (e.g. table definitions around lines 82, 115, 157, 641, 680, 1137, 1165). This is **generated-file evidence**, not deployed-state verification.
- `docs/audits/V2_LATEST_DATABASE_CATALOG.txt` contains the earlier public chat/profile RPC definitions and public Realtime table design, and its V2 catalog snapshot predates the reported seven-table change. It is not authoritative evidence for the latest live database. `supabase/.temp/linked-project.json` points to the configured project, but no `supabase/config.toml` or local Supabase stack is present; `supabase status` could not inspect Docker. No live catalog query was run.

### Storage and Realtime

- `src/services/shared/profiles/profileMediaService.ts` uploads and signs profile media through Storage; bucket/policy authorization was not inspected live.
- `src/services/shared/storage/postMediaService.ts` handles content media with Storage; V2 attachment registration and Storage object authorization are distinct operations.
- `src/services/shared/academic/academicPdfService.ts` reads `academic_pdfs` and uses `academic-pdf-files`. The available older export/report identifies the bucket as admin-upload controlled; that does not establish the current live policy. No student PDF upload capability is demonstrated by frontend source.
- Messaging Realtime subscriptions in `chatService.ts` use `schema: 'public'` for conversations, memberships, requests, messages, and notifications; community room Realtime in `sharedContentService.ts` uses public `chat_room_messages`; notification service also subscribes to public notifications. V2 Realtime publication, table membership, and row visibility were not verified.

## C. Feature readiness matrix

| Feature / operation | Current source | Read status | Write status | Main blocker / migration status |
|---|---|---|---|---|
| Home feed | `src/app/(tabs)/index.tsx`, `v2FeedRepository.ts`, `postService.ts`, `AppContext.tsx` | V2 when `V2_HOME_FEED` is on; otherwise legacy feed | V2 composer uses `V2ContentDraft`; all content RPCs require global false gate. Legacy AppContext handlers/services remain reachable | Mixed read/write source; feature is development-only; no runtime V2 persistence evidence |
| Stories/achievements/projects | V2 unified `contents` plus detail tables; legacy post service | Conditional V2 | V2 generic create/edit/remove path exists but gated; subtype forms are uneven | Verify every subtype payload, metadata, and lifecycle; remove legacy fallback only after parity |
| Idea Hub | `v2IdeaHubRepository`, `ideasService`, Idea Hub routes | V2 under `V2_IDEA_HUB`; V1 otherwise | Existing `ideasService` deliberately rejects several mutations in V2 mode; V2 content/collaboration RPC paths are gated | Read-preview is not full feature parity; legacy saves/comments/sparks remain |
| Swipe/discovery | `v2SwipeRepository`, `ConnectExperience` | V2 ideas/projects/team openings under dev flag; student/service sources remain mixed | V2 request lifecycle gated; local gestures do not establish persistent match | Team entity/profile source remains public; legacy team opening discovery active when flag off |
| Poll creation | `poll/create.tsx`, `V2ContentDraft` | V2 route/detail after creation | V2 `create_content`/`publish_content`, global content gate | No persistence test; generated/catalog contract freshness not established |
| Poll detail/vote/results | `pollService.ts`, `CommunityPollCard.tsx`, interaction repo | Legacy poll detail RPC remains; V2 feed path can use V2 result/read contract | Legacy `poll_votes` insert remains in poll service; V2 cast vote exists behind interaction gate | Mixed poll source; route result type compatibility and vote immutability need test |
| Problems/solutions | `studentCommunityService.ts`, `problemInteractionService.ts`, `V2ProblemSolutions.tsx` | Legacy problem/community reads plus V2 content/detail reads | Legacy votes/saves/suggestions reachable; V2 solution RPC path is gated or not fully UI-connected | Need one canonical solution lifecycle and verified owner acceptance |
| Help requests | `studentCommunityService.ts` plus V2 `help_request_details` in feed | Legacy listing/detail paths remain; V2 detail data can be hydrated | Legacy writes remain reachable; generic V2 create is gated and subtype edit/close contract incomplete | V2 form and closure semantics need source-bound integration |
| Student services | `studentServicesService.ts`, `v2StudentServicesRepository.ts` | V2 or V1 by selected flags | V2 create/edit/remove/bookmark repository exists but content/interaction gates block; V1 path remains reachable when flags off | Not V2-only; persistence, owner checks, and category setup need tests |
| Collaboration | `v2CollaborationRepository.ts`, `useV2Collaboration.ts`, panels | V2 reads plus public profile/team enrichment | Submit/review/withdraw use V2 RPCs but collaboration approval false | Authz, atomic acceptance, membership side effects, and notifications not runtime-verified |
| Teams | `v2TeamRepository.ts`, AppContext, `sharedContentService.ts`, teams routes | V2 openings/memberships plus public `teams`; list/create remains legacy | Team create/apply/review uses legacy shared service; V2 write operations not established beyond content lifecycle/opening/application RPCs | Canonical team identity/source and mutation contract unresolved |
| Chat / message requests | `chatService.ts`, chat screens, ChatPush | Public conversations/messages/profile; bounded message reads | Public RPC/table writes | V2 tables exist in generated types/user report, but no V2 table/RPC calls or V2 Realtime subscriptions found in active chat service |
| Notifications | `notificationService.ts`, notification screen, AppContext | Public `notifications` table | Public updates to mark read/all read | V2 table exists in generated types; UI/service still targets public; notification generation and V2 Realtime need verification |
| Own/public profile | AuthContext, `profileService.ts`, `v2ProfileRepository.ts`, Profile routes | Public identity/profile for auth/onboarding; V2 portfolio content only under `V2_PROFILE` | Public `save_student_profile` and profile/media adjunct operations; V2 profile repository is primarily portfolio reads | Core profile is not V2; new V2 profile initialization trigger may coexist with public trigger; uniqueness/dual creation must be checked |
| Work experience / skills / links | `profile/add-work.tsx`, profile service, V2 profile repo | Mixed public profile fields and V2 portfolio/skills reads | Public profile RPC/feature tables; V2 write path not established in screens | Work/private-field and skill visibility authorization needs exact V2 workflow |
| Academic resource library | `resourceApi.ts`, V2 academic repository, Study Hub screens | V2 when academic flag enabled; historical public resource fallback remains | New resource metadata uses V2 lifecycle but global content gate blocks; legacy resource/save paths still exist | Direct student PDF upload is not supported by evidenced workflow; Storage policy needs live verification |
| Student Toolkit | V2 Toolkit repo/routes | V2 preview behind development flag | All four repository mutation methods hard-blocked by `V2_TOOLKIT_DATABASE_WRITES_APPROVED = false` | Tools/offers/reviews/bookmarks/report persistence and RLS not runtime-tested |
| Search / student directory | `studentDirectoryService.ts`, `globalSearch.ts`, `connectSearch.ts` | Mixed public legacy content and V2 profile/content branches | Mostly read-only; constituent legacy services may expose mutations | Search result IDs may cross legacy/V2 source boundaries; explicit source-aware routes required |
| Explore/opportunities | `dataService.ts`, `shared/opportunities/unstopService.ts`, shared opportunity saves | External provider/shared public infra | Shared saved-opportunity writes | Intentionally not V2 content; preserve provider integration, decide whether save records move into V2 |
| Reporting/moderation | `issueReportService.ts`, `studentCommunityService.ts`, Toolkit submit_report | Public app issue reports; V2 report RPC for Toolkit | Both public report storage and gated V2 report RPC | Bug reports vs moderation must stay separate; target types and review permissions need verification |
| User blocking | `chatService.blockUser` | Public RPC `block_chat_user` | Public RPC | V2 block entity/RPC and bilateral filtering across V2 content are not demonstrated |

## D. Authentication analysis

1. **Registration:** `src/services/shared/auth/authService.ts:69-74` calls Supabase Auth `signUp` and sends supported signup fields as Auth user metadata. This correctly retains Supabase Auth; it does not itself write a V2 profile.
2. **Profile creation/loading:** `src/services/shared/profiles/profileService.ts:46-66` invokes public `ensure_student_profile`, then reads public `profiles` and `profile_private`. The reported `studos_v2.initialize_v2_student()` trigger may create a V2 row at signup, while the existing public signup trigger and this public ensure RPC may continue creating a public profile. Trigger coexistence and one-to-one identity mapping are not verified.
3. **Email/OAuth callbacks:** `authService.ts` handles password signup/sign-in, Google OAuth, callback exchange, sign-out, password reset, and password update using the same Supabase Auth client. `AuthContext.tsx` consumes auth events and restores session with `getSession`.
4. **Session restoration/account switching:** `src/services/shared/supabase.ts` persists native auth through AsyncStorage and uses Supabase web defaults on web. `AuthContext.tsx` resets loaded profile state/in-flight request generations on account change and sign-out, then loads the profile. This is source-supported isolation, not cross-account runtime-tested.
5. **Onboarding/profile edits:** `profileService.ts:122` invokes public `save_student_profile`; `src/app/onboarding.tsx` submits through that service. Phone/date-of-birth are carried through `profile_private`. Current frontend profile writes therefore do not target the reported V2 `profiles`/`profile_private` tables.
6. **Authentication verdict:** Keep Auth as Supabase-managed. Migrate profile persistence and reads to V2 without creating another auth client/system, confirm trigger ordering/duplicate behavior, and test existing-user backfill/identity mapping before retiring public profile paths.

## E. V2 mutation gate

### Exact gate and affected methods

`src/services/v2/core/v2WriteAuthority.ts:8-20` contains `V2_MUTATION_RUNTIME_APPROVED = false`. `requireV2WriteAuthority(domain)` rejects every `content`, `interaction`, or `collaboration` write because all three approvals depend on that constant. It also requires development mode and corresponding feature flags/environment for interaction, collaboration, and content.

- **Content domain:** `src/services/v2/content/v2ContentWriteRepository.ts` guards account validation used by `createContent`, `setContentMetadata`, `addExternalAttachment`, `publishContent`, `editContent`, and `removeContent`. It therefore blocks the shared lifecycle and all service/resource/form operations that delegate to it.
- **Services:** `v2StudentServicesRepository.ts` explicitly checks content approval for create/update and interaction approval for save/unsave; removal delegates to the guarded content repository.
- **Academic resources:** `v2AcademicResourceWriteRepository.ts` checks content approval for create/update, interaction approval for bookmark, and delegates removal/link registration to the guarded content repository.
- **Interactions:** `src/services/v2/interactions/v2InteractionRepository.ts` calls `requireV2WriteAuthority('interaction')`; supported reaction, comment/reply, comment reaction, bookmark, poll-vote and problem-solution mutations routed through this repository are blocked.
- **Collaboration:** `v2CollaborationRepository.ts:266,275,285` separately checks the collaboration flag before submit/review/withdraw RPCs.
- **Toolkit:** `src/services/v2/toolkit/v2ToolkitFlags.ts:2` hard-codes `V2_TOOLKIT_DATABASE_WRITES_APPROVED = false`; tool/review/bookmark/report mutations are independently blocked.
- **Other legacy writes:** The V2 gate does not prevent V1 fallback calls when a feature flag is disabled. It is a V2 write gate, not a repository-wide write authority or database security boundary.

### RPC/source compatibility evidence and limits

`report/database.generated.ts` declares the V2 arguments/returns for `create_content`, `publish_content`, `edit_content`, `remove_content`, `set_bookmark` and the new messaging/profile contracts. The older catalog export includes function bodies/grants for core content/bookmark functions and shows authenticated execution with no anonymous execution for those captured functions. But it predates the reported V2 profile/messaging work; generated types may be stale or reconstructed, and the export is not current live verification. No authenticated RPC was executed in this audit.

The UI generally surfaces repository errors in the new V2 forms/components, but several old service wrappers still deliberately throw read-only messages or continue to legacy operations when V2 flags are disabled. A successful optimistic UI update, where present, is not evidence of database persistence; rollback consistency requires authenticated testing.

### Safe enablement conditions

Do not set the global boolean to true. Before enabling a capability, require: (1) a confirmed isolated nonproduction project ref and separate credentials; (2) two synthetic authenticated accounts; (3) a fresh deployed catalog/types export including arguments, grants, RLS, triggers and Storage policies; (4) positive owner operation tests; (5) denial tests for anonymous, cross-account, private/institution and blocked-user cases; (6) persistence after refetch/restart; (7) no legacy row changes; (8) recorded explicit approval for that environment and operation. Then use narrow, default-disabled domain approvals. Frontend gates never replace RLS/RPC authorization.

## F. Messaging migration

The current `src/services/shared/messaging/chatService.ts` uses unqualified/default client relations and public RPCs for inbox/activity, profile recipients, direct request status/creation, requests, membership, messages, send, read, preferences, and blocking. `src/components/chat/ChatPush.tsx` also queries membership and invokes public `register_chat_device`. `notificationService.ts` queries and subscribes to public notifications. Community chat-room screens and `sharedContentService.ts` use separate public `chat_rooms`, `chat_room_members`, and `chat_room_messages`; do not conflate those with private direct/team conversations.

The user-reported V2 additions include `conversations`, `conversation_members`, `conversation_requests`, `messages`, and `notifications`, and `report/database.generated.ts` includes those relations and RPC entries. However, active `chatService.ts` has **no** `.schema('studos_v2')` or `v2ReadRepository.schema()` use. It continues to call public relation/RPC names, and its Realtime filters explicitly specify `schema: 'public'` (`chatService.ts:255-281`; notifications `notificationService.ts:12-13`).

Required migration/verification: map public and V2 column differences; compare every RPC signature including send idempotency/read receipts/request/blocking; enforce membership and bilateral blocking in database functions/RLS; move queries and Realtime subscriptions to V2 only after publication and RLS configuration is verified; verify recipient/contact privacy and unread aggregation; keep community rooms separate until a product/data contract says otherwise. The latest catalog is stale for this task and cannot prove the new V2 behavior. No message send, request, read, or realtime operation was tested.

## G. Backend requirements to verify

These are **requirements**, not claims that the deployed backend is missing them.

| Requirement to verify | Frontend dependency | Evidence gap / expected check |
|---|---|---|
| Current V2 schema/table/function catalog and PostgREST exposure | All repositories; especially seven newly reported tables | Refresh live catalog; compare generated types, grants, policies, triggers and exposed schemas |
| Profile trigger coordination/backfill | Auth signup and `profileService` | Verify V2 trigger exists/enabled, old public triggers still run as reported, no duplicate rows, Auth ID FK uniqueness, migration for existing accounts |
| V2 profile read/write/private profile RPC and RLS | Profile/onboarding/edit screens | Frontend still calls public ensure/save/read; verify exact V2 APIs and owner-only private fields |
| V2 chat RPCs and grants | `chatService.ts` operations | Generated types show some new contract, but fresh deployed signatures/grants and exact semantics not established; avoid assuming existing public RPC equivalents are V2 |
| V2 Realtime publication/authorization | Chat, notifications | Confirm tables in publication, authenticated filters, membership-safe row visibility, and channels use correct schema |
| V2 notification write/read semantics | Notifications + domain event triggers | Verify event generation, no duplicates/self-notify/private-target leakage; mark-read operation permissions |
| Public profile exposure policy | V2 authorship/directory/chat enrichment | Determine which public profile columns may remain public; migrate application identity to V2 while preserving only approved directory projection |
| V2 teams relationship with retained `public.teams` | V2 team and collaboration repositories | Establish canonical team ID source and membership FK; avoid duplicated team records |
| Resource Storage/student uploads | Academic library | Verify bucket policies, upload RPC/workflow, signed URL rules; current source offers external links and legacy admin bucket helper |
| V2 direct writes versus RPC-only policy | Every direct `.from().insert/update/delete` | Inspect live table grants/RLS and compare to called mutations; no permission changes proposed |
| Legacy public signup triggers | Signup/profile source | Confirm trigger inventory, whether public rows are required temporarily, and rollback/retirement plan |

## H. Ordered implementation plan

1. **Authentication and profiles:** refresh live catalog; coordinate V2 signup trigger and existing public triggers; add/migrate profile repository, onboarding, profile edit, private information, media, and account backfill; test old and new users.
2. **V2 data repositories:** declare source/canonical ID types for content, profile, team, resources and notification targets; update V2 adapters that still join `public.profiles`, `public.teams`, or `public.institutions`; define explicitly retained shared projections.
3. **Content writes:** establish nonproduction fixture accounts; test create/publish/edit/remove for each actual supported subtype; connect remaining forms and replace public write fallbacks feature-by-feature; scope write approvals only after tests.
4. **Messaging and notifications:** reconcile seven new tables/RPCs with generated types; migrate private chat repositories, screens, push registration, notifications and realtime; test cross-account, membership, send dedupe, ordering, read state and unread counts.
5. **Collaboration and teams:** settle team ID ownership; test request transitions/capacity/concurrency; migrate team creation/application/roster operations; preserve only approved shared team infrastructure.
6. **Remaining features:** polls, problems/solutions, help requests, services, academic resources, Toolkit, reports, search and blocking. Keep unsupported operations visibly unavailable; do not silently fall back.
7. **Performance optimization:** after correctness, profile query counts and plans; add query batching/pagination/cancellation only where measurements support it; keep message history bounded and subscriptions scoped.
8. **Legacy removal and final regression tests:** only after every consumer and route is V2 or explicitly shared, remove obsolete branches in a later approved change; run multi-account API/Storage/realtime regression and restore/rollback rehearsal.

## I. File-by-file change plan

| Path | Current responsibility / evidence | Proposed migration change and reason |
|---|---|---|
| `src/services/shared/supabase.ts` | Single authenticated client; default public; project-ref guard | Preserve one client; add no second client. Keep explicit schema selection at repository boundaries and refresh type source |
| `src/services/v2/core/v2ReadRepository.ts` | Typed `studos_v2` selector | Keep as canonical V2 schema boundary; validate types against freshly generated deployed contract |
| `src/context/AuthContext.tsx` | Auth state/session restoration and profile route gate | Keep Supabase Auth; replace dependent profile loader with V2 identity repository after trigger verification |
| `src/services/shared/auth/authService.ts` | Auth signup, password/OAuth, reset/callback/logout | Retain Auth. Verify signup metadata maps to V2 trigger fields; no second auth implementation |
| `src/services/shared/profiles/profileService.ts` | Public ensure/read/private-read/save profile | Migrate profile data paths to V2 contracts, preserve only approved public projection; reconcile triggers |
| `src/app/onboarding.tsx`, `src/app/profile/add-work.tsx`, `src/app/(tabs)/profile.tsx`, `src/app/student/[type]/[id].tsx` | Onboarding, own/public profile, work/portfolio | Bind edits and reads to V2 profile contracts; keep privacy and owner/public boundaries explicit |
| `src/services/v2/profile/v2ProfileRepository.ts` | V2 authored content, solutions, skills, links, featured items, follows | Extend/adjust only against live table policies; integrate into Profile UI mutations where contracts exist |
| `src/services/v2/content/v2FeedRepository.ts`, `v2PostService.ts` | V2 feed/detail hydration; public author lookup | Migrate author lookup to approved V2 profile projection; retain public only if specifically approved |
| `src/services/postService.ts`, `src/services/ideasService.ts`, `src/services/pollService.ts` | Legacy wrappers and conditional V2 branches | Convert each exported method and caller to source-aware V2 repository; remove V1 fallback only after parity |
| `src/services/studentCommunityService.ts`, `src/services/problemInteractionService.ts` | Legacy problems/help/openings/votes/suggestions | Map to V2 details, interactions, solutions, collaboration and opening workflows; retain no legacy write path after verified migration |
| `src/services/studentServicesService.ts`, `src/services/v2/services/v2StudentServicesRepository.ts` | Legacy/V2 service selection and V2 implementation | Route every service caller with canonical source; test V2; eliminate public service mutation/read fallback after cutover |
| `src/services/studentIdeaBookmarksService.ts`, `src/services/v2/interactions/v2InteractionRepository.ts` | V1 idea save and V2 shared bookmark | Normalize saved-content state to V2 canonical IDs; keep no mixed bookmarks after migration |
| `src/context/AppContext.tsx` | Shared cached student/services/ideas/teams/posts/chat/opportunities, legacy mutation API | Split domain state/repositories; prevent AppContext callbacks from calling legacy writes; retain external opportunities only as approved |
| `src/services/shared/messaging/chatService.ts` | Active public private-chat service | Move each query/RPC to verified V2 schema/functions; preserve bounded pagination, idempotency and membership enforcement |
| `src/components/chat/ChatPush.tsx` | Device registration and member check | Validate V2 membership/registration contract and move references after it exists |
| `src/services/shared/notifications/notificationService.ts`, `src/app/notifications/index.tsx` | Public notification reads/updates/realtime | Move to V2 notification contract/publication and test per-recipient visibility |
| `src/services/sharedContentService.ts`, `src/app/chat/room/[id].tsx` | Mixed teams, public community room, reports, opportunity saves | Split by domain; do not blindly migrate or remove community rooms/opportunities; migrate legacy application operations |
| `src/services/v2/teams/v2TeamRepository.ts`, `src/services/v2/collaboration/v2CollaborationRepository.ts`, `src/services/v2/discovery/v2SwipeRepository.ts` | V2 team relationships with public team/profile joins | Reconcile canonical V2 profile/team IDs and enforce approved visible fields |
| `src/services/resourceApi.ts`, `src/services/studyHubPdf.ts`, `src/services/shared/academic/academicPdfService.ts` | Mixed V1 resource metadata, V2 metadata, PDF storage | Route all resource metadata/bookmarks to V2; retain Storage only through verified upload/signed-download workflows |
| `src/services/studentDirectoryService.ts`, `src/utils/globalSearch.ts`, `src/utils/connectSearch.ts` | Mixed legacy and V2 discovery/profile aggregation | Use typed source-aware result IDs and V2 visibility-aware queries; keep external opportunities as approved integration |
| `src/services/issueReportService.ts`, `src/services/v2/toolkit/v2ToolkitRepository.ts` | Separate app bug reports and V2 moderation reports | Preserve separate purposes; choose database contracts and report target types explicitly |
| `src/services/v2/core/v2FeatureFlags.ts`, `v2WriteAuthority.ts`, `src/services/v2/toolkit/v2ToolkitFlags.ts`, `v2CollaborationFlags.ts` | Dev-only reads, global false write gate, Toolkit hard-off | Do not enable during this audit. Later replace global approvals with narrow gates after per-operation nonproduction evidence |
| `src/types/database.ts`, `report/database.generated.ts`, `docs/audits/database.generated.ts` | Multiple type snapshots | Regenerate official types from verified deployed schemas, record generation date/source, remove no files until dependency review |

## J. Verification commands and audit execution

Repository scripts observed in `package.json`: `npm run lint` (`expo lint`), `npm run start`, `npm run web`, `npm run android`, `npm run ios`. TypeScript uses the isolated Expo config `tsconfig.json`.

Recommended nonmutating checks:

```powershell
npx.cmd tsc --noEmit -p tsconfig.json
npm.cmd run lint
npx.cmd expo-doctor
$out = Join-Path $env:TEMP ('studos-audit-web-' + [guid]::NewGuid().ToString('N'))
npx.cmd expo export --platform web --output-dir $out
git diff --check
```

For actual V2 API behavior, separately run approved nonproduction integration tests with two synthetic accounts. Cover signup/profile trigger outcomes, owner CRUD, anonymous/cross-account denial, private/institution visibility, chat membership, duplicate message IDs, request lifecycle, notification isolation, Storage upload/download, realtime events, and persistence after fresh session/refetch. SQL role simulation alone is not proof of API, Auth, Storage, or Realtime behavior.

This audit did not run authenticated integration tests or database mutations. TypeScript (`npx.cmd tsc --noEmit -p tsconfig.json`) and lint (`npm.cmd run lint`) both completed with exit code 0. Expo Doctor and web export were not run as part of this audit. No authenticated UI workflow was run.

## Final answers

1. **Does StudOS currently use V1, V2, or both?** Both. V2 previews/repositories are active behind development flags; reachable public/V1 reads and writes remain.
2. **Why are V2 content writes disabled?** `V2_MUTATION_RUNTIME_APPROVED` is hard-coded false, and the content approval is also conditioned on `__DEV__` and selected feature flags. This is an intentional safety gate until authenticated nonproduction authorization/persistence tests and explicit approval exist. It must not be bypassed by changing an env value.
3. **How many files still depend on `public`?** 29 files in the source scan with literal default-client relation/RPC calls. This includes legacy features, retained/shared candidates, and public profile/team/institution joins inside V2 repositories. It is not a deletion count.
4. **Which frontend features are incomplete?** Core profiles/onboarding, messaging/realtime, notifications, teams, idea mutations, polls (V1 detail/vote versus V2 create), problems/solutions, help requests, service source cutover, academic-resource migration/upload, Toolkit mutations, moderation, global search and blocking are mixed, gated, or unverified as detailed in the matrix.
5. **Which database operations must be implemented or verified?** Fresh V2 catalog/types/grants/RLS for the seven reported tables; profile trigger coordination and profile/private-profile RPCs; V2 chat and notification RPC semantics; V2 Realtime publication/access; team identity relationship; Storage upload/signed access; all feature mutation authorization and persistence.
6. **Is the frontend ready for a V2-only cutover?** No. The active profile, chat, notifications, teams, search, and several content/community service paths still use public/V1 data. Production also forces all V2 feature flags off in this app build. A V2-only cutover would currently break or misroute these features.

**Stop point:** This report is an audit only. No source, feature flag, environment, database, or UI changes were made. Do not retire legacy paths until the staged implementation and verification sequence above is approved and completed.
