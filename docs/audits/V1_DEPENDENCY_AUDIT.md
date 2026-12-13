# StudOS V1 Dependency and Legacy Code Audit

Audit date: 2026-12-13
Scope: Static source and configuration inspection. No source, database, environment, dependency, or flag changes were made. The only intended file change is this report.

## A. Executive summary

The active Expo source tree contains **177 files** (rg --files src). This is a static dependency review, not a live runtime or database test. A reliable exhaustive per-operation database inventory cannot be completed from the current checkout because report/ contains only SRC_FILE_INVENTORY.md; the requested live catalog, generated database contract, and earlier V2 reports are not present here. Consequently, function permissions, RLS, triggers, Storage policies, and deployed schema parity are **not database-verified**.

| Measure | Audit result |
|---|---:|
| Source files scanned | 177 |
| Legacy/transitional service files specifically named in request and reviewed | 18 starting-point files |
| Active V1 operations | Confirmed in feed/content, ideas, polls, community/problem, service, resource, team-application and issue-report paths |
| Conditional V1 paths | Confirmed in Home/context, Idea Hub, Study Hub, Swipe team openings, Profile and saved-content paths |
| Mixed-source files | resourceApi.ts, studentDirectoryService.ts, sharedContentService.ts, AppContext.tsx, Home/Profile routes |
| Unused candidates | None established safely |
| Safe-removal candidates | None established safely |
| Shared infrastructure | Supabase Auth/client, profiles, institutions, teams where retained, messaging/chat, opportunities, notifications and Storage |
| Fully migrated feature surfaces | Some V2 read surfaces exist; no feature can be declared fully V2-only from this static review |
| Highest-risk blocker | Legacy services remain imported by reachable routes and are used when corresponding V2 flags are off; some are also used by mixed UI paths |

Status definitions: source-verified means confirmed in checked-in source; runtime-verified and database-verified are not claimed unless stated explicitly.

## B. Complete legacy file inventory

Import count means direct references found by a source-wide name scan, not runtime invocation count. Expo Router screens are treated as reachable entry points even without imports.

| File path | Database source | Runtime status | Classification | Risk / evidence |
|---|---|---|---|---|
| src/services/postService.ts | Legacy public posts/likes/comments/saved-post relations; public profiles for author display | Reachable | ACTIVE_V1 / CONDITIONAL_V1 | High: creates and mutates legacy content and engagement |
| src/services/ideasService.ts | Legacy public ideas, sparks/comments/requests/collaborators | Reachable | ACTIVE_V1 / CONDITIONAL_V1 | High: legacy idea reads and writes |
| src/services/pollService.ts | Legacy poll RPC, posts metadata and poll_votes | Reachable | ACTIVE_V1 | High: poll creation/voting can use legacy path |
| src/services/studentCommunityService.ts | Legacy problems/help_requests/team_openings/problem suggestions and saves | Reachable | ACTIVE_V1 / CONDITIONAL_V1 | High |
| src/services/problemInteractionService.ts | Legacy problem engagement RPC and problem_votes/saves/suggestions | Reachable | ACTIVE_V1 | High |
| src/services/studentIdeaBookmarksService.ts | Legacy public idea_saves | Reachable | CONDITIONAL_V1 | Medium: used when V2 Idea Hub flag is off |
| src/services/studentServicesService.ts | Legacy public services/service_saves | Reachable | ACTIVE_V1 | High |
| src/services/sharedContentService.ts | Mixed: legacy generic content/team applications plus retained public profiles, teams, opportunity saves and chat rooms/messages | Reachable | MIXED_SOURCE | High; split by operation, not remove as a whole |
| src/services/resourceApi.ts | Mixed: V2 academic repository branch plus legacy public study_resources/saved_resources/reports and uploads | Reachable | MIXED_SOURCE / CONDITIONAL_V1 | High |
| src/services/studyHubPdf.ts | Transitional resource and PDF helper; delegates to resource API/shared storage helpers | Reachable | MIXED_SOURCE | Medium |
| src/services/shared/academic/academicPdfService.ts | Shared academic PDF operations; legacy integration where called | Reachable/delegated | MIXED_SOURCE / NEEDS_VERIFICATION | Medium |
| src/services/shared/dataService.ts | Retained shared opportunities/conversations and public data operations | Reachable | KEEP_SHARED / MIXED_SOURCE | High if removed; classify each method independently |
| src/services/contentReconciliation.ts | No direct database access; merges cloud/local values | Consumer status not shown obsolete | NEEDS_VERIFICATION | Low |
| src/services/homeDiscoveryData.ts | Domain types/adapters, not a database authority by itself | Reachable | KEEP_SHARED / NEEDS_VERIFICATION | Low |
| src/services/studentDirectoryService.ts | Mixed: public profiles plus legacy post/community/idea/service/resource data | Reachable | MIXED_SOURCE | High; aggregate traverses multiple legacy services |
| src/services/issueReportService.ts | Legacy public app_issue_reports | Reachable | ACTIVE_V1 / NEEDS_MIGRATION | Medium |
| src/services/studyResourceLinkValidation.ts | No database authority; URL validation utility | Reachable | KEEP_SHARED | Low |
| src/services/v2/core/v2FeatureFlags.ts | No DB call; controls V2 routing | Reachable | KEEP_V2 | High migration control |
| src/services/v2/core/v2WriteAuthority.ts | No DB call; gates V2 content/interactions/collaboration mutations | Reachable | KEEP_V2 | High safety control |
| src/services/v2/collaboration/v2CollaborationFlags.ts | No DB call | Reachable | KEEP_V2 | Medium |
| src/services/v2/toolkit/v2ToolkitFlags.ts | No DB call; hard-off | Reachable | KEEP_V2 | Medium |
| src/services/v2/core/v2ReadRepository.ts | studos_v2 schema via shared authenticated client | Reachable | KEEP_V2 | Low |

These classifications are not deletion instructions. No safe-removal candidate was established.

## C. V1 import dependency inventory

Verified high-impact imports; exact line numbers refer to the present checkout.

| Legacy export | Importing file / line evidence | Feature | Reachability |
|---|---|---|---|
| postService feed/create/update/delete/like/save/comment methods | src/context/AppContext.tsx:16; src/app/(tabs)/profile.tsx:237,470-472; src/app/post/[id].tsx:175,197; HomeFeedItem and search/directory references | Home, details, profile, saved content | Reachable |
| ideasService get/create/comment/spark/save methods | src/context/AppContext.tsx:23; src/services/studentDirectoryService.ts:6; Idea Hub/detail routes | Ideas | Reachable |
| pollService | src/app/poll/create.tsx; src/components/home/CommunityPollCard.tsx; AppContext | Polls | Reachable |
| studentCommunityService | src/services/studentDirectoryService.ts:5; src/components/connect/ConnectExperience.tsx:109; Profile/AppContext/community routes | Problems, help, openings | Reachable |
| problemInteractionService | Community detail and Profile action handlers; src/app/(tabs)/profile.tsx:237 | Problem votes/saves/suggestions | Reachable |
| studentIdeaBookmarksService | src/app/(tabs)/profile.tsx:237 conditional selection | Saved ideas | Reachable when V2 Idea Hub disabled |
| studentServicesService | src/services/studentDirectoryService.ts:3; src/context/AppContext.tsx:20,165; Profile/service detail | Services | Reachable |
| sharedContentService | src/context/AppContext.tsx:17,164,167; team/chat/opportunity routes | Shared and legacy content | Reachable |
| resourceApi | src/services/studentDirectoryService.ts:4; Study Hub/resource/Profile routes | Academic resources | Reachable |
| issueReportService.submitIssueReport | src/components/feedback/ReportIssueModal.tsx:20 | Reporting | Reachable |
| V2 repositories | src/services/v2/** and src/hooks/v2/**; Home at src/app/(tabs)/index.tsx:58-59; detail at src/app/v2-content/[id].tsx:16-20 | V2 read/write preview | Reachable behind development flags |

This is not a generated exhaustive symbol graph; broad source search found extensive concurrent uncommitted changes, and no baseline revision was used to infer prior reachability.

## D. Feature migration matrix

| Feature | Read source | Write source | V1 fallback | V2 readiness | Status |
|---|---|---|---|---|---|
| Home feed | V2 feed when V2_HOME_FEED; otherwise AppContext/postService | V2 content repository for supported forms; legacy postService remains reachable | Yes | V2 feed/write repos exist; legacy consumers remain | CONDITIONAL_V1 |
| Stories/achievements/projects | V2 contents with Home/Profile flags; legacy posts overlap | V2 create/edit RPC path and legacy post mutations | Yes | Not all forms source-aware | MIXED_SOURCE |
| Ideas/Idea Hub | V2 repository when flag active; legacy ideasService otherwise | V2 write repository exists; legacy mutations remain | Yes | Partial integration | CONDITIONAL_V1 |
| Swipe/team openings | V2 opening query with V2_SWIPE; else studentCommunityService | V2 collaboration RPC gated; legacy team applications remain | Yes | Discovery exists, mutations gated | CONDITIONAL_V1 |
| Polls | V2 feed/results in V2 paths; pollService legacy path | V2 vote gated; legacy RPC/table path remains | Yes | Creation route not proven fully V2 | MIXED_SOURCE |
| Problems/solutions | Legacy community service; V2 content/solution components exist | Legacy suggestions; V2 writes where implemented are gated | Yes | Partial | NEEDS_MIGRATION |
| Help requests | Legacy studentCommunityService | Legacy service | No complete V2 UI replacement established | Incomplete | ACTIVE_V1 |
| Student services | Legacy studentServicesService | Legacy service | No verified V2 domain repository | Incomplete | ACTIVE_V1 |
| Reactions/comments/bookmarks | V2 interaction repository when enabled; legacy post/idea/problem/resource paths remain | V2 RPCs flag-gated; legacy writes remain | Yes | Partial centralized state | MIXED_SOURCE |
| Content create/edit/remove | V2 content repository on V2 forms; old forms invoke legacy paths | V2 RPCs gated; legacy operations remain | Yes | Not every form verified connected | MIXED_SOURCE |
| Collaboration requests | V2 repository on V2 source; legacy post/idea/team paths remain | V2 RPCs gated; legacy direct writes remain | Yes | Partial | CONDITIONAL_V1 |
| Teams | Retained public teams/team_members plus legacy applications; V2 team repository for V2 relationships | Legacy direct writes and gated V2 operations | Yes | Shared entity and V2 links need contract parity | MIXED_SOURCE |
| Study Hub/PDF | V2 academic repository with flag; legacy study_resources without it | resourceApi legacy writes/report/bookmarks; V2 write completeness unverified | Yes | Reads partly V2; writes legacy/unknown | MIXED_SOURCE |
| Toolkit | V2 Toolkit repository | Mutations hard-off | No V1 fallback confirmed on V2 routes | Read preview; writes disabled | WRITE_DISABLED |
| Profile/Portfolio | V2 profile repository when enabled; public profiles retained | Shared profile services and legacy work/content paths; V2 writes unverified | Yes | Partial portfolio read | MIXED_SOURCE |
| Notifications | Shared/legacy notification services/tables | Existing shared mechanisms; V2 event coverage unverified | Shared source | Not verified | NEEDS_VERIFICATION |
| Global search | Mixed studentDirectoryService and V2 reads | Mostly read-only | Yes | Partial | MIXED_SOURCE |
| Private messaging/chat rooms | Retained public/shared conversation infrastructure | Shared authorized messaging operations | Not applicable | Preserve shared service | KEEP_SHARED |
| Explore opportunities | Shared opportunity provider/dataService and saved-opportunity relation | Shared infrastructure | Not applicable | Existing implementation | KEEP_SHARED |
| Reporting | Legacy app_issue_reports and shared reports; V2 report mechanism may exist | Legacy insert and/or gated V2 | Unclear | Contract not matched | NEEDS_VERIFICATION |
| User blocking | Shared profile infrastructure; exact call path not completely established | Unknown | Unknown | Requires route/policy trace | NEEDS_VERIFICATION |

## E. Database table and RPC inventory

Source-observed operations; unqualified .from/.rpc calls use the shared client and are classified as public/legacy unless the operation is known retained shared infrastructure. Exact exposed schema must be checked against live catalog.

| Table/RPC | Schema | Operation | Calling file | Classification |
|---|---|---|---|---|
| posts, post_likes, post_comments, saved_posts | public legacy application data | select/insert/update/delete/upsert | src/services/postService.ts | V1 Legacy |
| ideas, idea_sparks, idea_comments, idea_requests, idea_collaborators, idea_saves | public legacy application data | CRUD/save | ideasService.ts, studentIdeaBookmarksService.ts, sharedContentService.ts | V1 Legacy |
| get_community_poll, create_community_poll, poll_votes | public legacy RPC/table | call/select/insert | pollService.ts | V1 Legacy |
| get_problem_engagement, problem_votes, problem_saves, problem_suggestions | public legacy RPC/table | call/select/upsert/delete/insert | problemInteractionService.ts | V1 Legacy |
| problems, help_requests, team_openings | public legacy application records | CRUD/select | studentCommunityService.ts | V1 Legacy |
| services, service_saves | public legacy application records | CRUD/select/save | studentServicesService.ts | V1 Legacy |
| study_resources, saved_resources, resource_reports | public legacy resource records | CRUD/save/report | resourceApi.ts | V1 Legacy |
| profiles | public retained identity/profile infrastructure | select and shared profile edits | multiple | Shared Public; field privacy needs verification |
| institutions | public retained directory | select/search | onboarding/identity services | Shared Public |
| teams, team_members, team_applications | retained team infrastructure plus legacy application relation | select/insert/review | sharedContentService.ts and team screens | Mixed |
| saved_opportunities/provider operations | retained opportunity infrastructure | select/insert/delete | sharedContentService.ts, dataService.ts | Shared Public |
| chat_rooms, chat_room_members, chat_room_messages and conversations/messages | retained messaging | select/insert | sharedContentService.ts, dataService.ts, messaging services | Shared Public |
| app_issue_reports | public legacy reporting | insert | issueReportService.ts | V1 Legacy |
| studos_v2.contents and detail/relationship tables | studos_v2 | select via typed schema accessor | V2 repositories | V2 |
| set_reaction, get_content_engagement, create_comment, edit_comment, remove_comment, set_comment_reaction, set_bookmark, cast_poll_vote, get_poll_results | studos_v2 | RPC calls | v2InteractionRepository.ts | V2; live signature/grants not verified here |
| create_content, publish_content, edit_content, remove_content | studos_v2 | RPC calls | v2ContentWriteRepository.ts | V2; live permission state not verified |
| submit_collaboration_request, review_collaboration_request, withdraw_collaboration_request | studos_v2 | RPC calls | v2CollaborationRepository.ts | V2; gated |
| Toolkit tool/review/bookmark/report functions | studos_v2 | repository reads/RPC calls | v2ToolkitRepository.ts | V2; writes hard-disabled |
| Storage signing/upload | Supabase Storage | signed URL/upload | shared/storage/postMediaService.ts, profileMediaService.ts | Shared Storage; bucket policies unavailable |

## F. V1-to-V2 replacement mapping

| Legacy service/function | V2 replacement | Current callers | Readiness / missing functionality |
|---|---|---|---|
| postService feed/create/update/delete/like/save/comments | v2FeedRepository, v2ContentWriteRepository, v2InteractionRepository | Home/detail/Profile and legacy composer | V2 repos exist; legacy callers remain; type/permission parity unverified |
| ideasService discovery/create/spark/comment/request | v2IdeaHubRepository + content/interaction/collaboration repos | Idea Hub/context/directory | Partial; legacy branches remain |
| studentIdeaBookmarksService | V2 Idea Hub saved rows / interaction bookmark | Profile/Idea Hub | Conditional; old saver active when flag off |
| pollService | V2 feed + interaction poll vote/results | poll/create and poll card | V2 read/vote exists; create/edit path not proven connected |
| studentCommunityService | V2 content/discovery/collaboration/team repositories | Connect/community/Profile | Help request replacement not established; problem/opening partial |
| problemInteractionService | V2 interaction repository and V2 problem solution components | community detail/Profile | Partial; legacy suggestion semantics need mapping |
| studentServicesService | No verified equivalent domain repository | service detail/directory/Home | Missing replacement contract |
| resourceApi | v2AcademicResourceRepository | Study Hub/resource/Profile | Read branch exists; write/upload/report/bookmark parity unverified |
| sharedContentService legacy methods | V2 collaboration/team/interaction/report repos; retain shared methods | teams/content/chat | Split method-by-method; messaging/team/opportunities must remain |
| issueReportService | V2 report repository if target contract matches | ReportIssueModal | Not verified |
| studentDirectoryService | V2 profile/content/discovery repositories | Search/student profile | Still aggregates legacy services |
| shared dataService | V2 feature repos only for migrated domains; retain opportunity/messaging | AppContext/Explore/chat | Required shared methods remain |

“Replacement exists” is source-level only. The missing live catalog prevents verifying signatures, permissions, RLS, or production readiness.

## G. Feature flag and fallback audit

src/services/v2/core/v2FeatureFlags.ts:2-13 defines development-only flags; each is false absent an explicit dev environment value, and production is always false.

| Flag/gate | Default and behavior | Fallback effect |
|---|---|---|
| EXPO_PUBLIC_V2_HOME_FEED | false absent explicit dev value | AppContext loads legacy posts at line 154/168 |
| EXPO_PUBLIC_V2_ACADEMIC_RESOURCES | false absent explicit dev value | Academic UI/API selects legacy resources |
| EXPO_PUBLIC_V2_IDEA_HUB | false absent explicit dev value | Legacy idea and bookmark services remain selected |
| EXPO_PUBLIC_V2_SWIPE | false absent explicit dev value | ConnectExperience.tsx:109 uses studentCommunityService team openings |
| EXPO_PUBLIC_V2_INTERACTIONS | false absent explicit dev value | V2 interaction path disabled; legacy handlers remain |
| EXPO_PUBLIC_V2_PROFILE | false absent explicit dev value | Legacy profile aggregation remains |
| EXPO_PUBLIC_V2_TOOLKIT | false absent explicit dev value | Toolkit development preview disabled |
| EXPO_PUBLIC_V2_DIAGNOSTICS | false absent explicit dev value | Diagnostics only |
| EXPO_PUBLIC_V2_COLLABORATION | separate dev-only gate | V2 collaboration preview/write gate |
| V2_INTERACTION_DATABASE_WRITES_APPROVED | __DEV__ and interaction flag | V2 writes only when enabled in development |
| V2_COLLABORATION_DATABASE_WRITES_APPROVED | __DEV__ and collaboration env value | V2 collaboration writes gated |
| V2_CONTENT_DATABASE_WRITES_APPROVED | __DEV__ and Home or Idea Hub flag | V2 content writes gated |
| V2_TOOLKIT_DATABASE_WRITES_APPROVED | hard-coded false | Toolkit writes always blocked |

No flag was changed. Configured environment values are not represented as permanent facts and no secrets are included.

**Fallback finding:** V2 is not exclusive. Disabling flags restores legacy branches for several migrated features. Some V2 repository errors throw without fallback, but that does not remove independent flag-off V1 paths.

## H. Protected files

Retain pending explicit method-level review:

- src/services/shared/supabase.ts and AuthContext: one authenticated Supabase client/session.
- shared/auth and onboarding: Supabase Auth and identity mapping.
- shared/profiles/public profiles: retained identity infrastructure; audit privacy field-by-field.
- institution directory and membership association.
- retained teams/team_members where canonical.
- shared/messaging, conversations and chat rooms.
- shared/opportunities and provider integrations.
- shared notifications where contracted.
- shared/storage and existing Storage objects.
- Expo Router routes, platform-specific files, SQL migrations, build configuration, generated database types and documentation.

Public-schema usage alone is not a legacy classification.

## I. Safe removal candidates

**None confirmed.**

| Later review candidate | Evidence and references | Runtime risk | Confidence |
|---|---|---|---|
| postService, ideasService, pollService, studentCommunityService, problemInteractionService, studentIdeaBookmarksService, studentServicesService | V2 analogues exist for parts | Reachable importers, routes, writes and flag branches | High confidence active; low confidence removable |
| resourceApi legacy branch | V2 academic repository exists | Study Hub, reader, saved resource and creation callers | High confidence active |
| sharedContentService legacy methods | Same module contains retained chat/team/opportunity behavior | Whole-file removal breaks shared infrastructure | High |
| contentReconciliation.ts | Utility may have few static consumers | Dynamic/local synchronization not completely excluded | Low; only an UNUSED_CANDIDATE for further validation |

No lack-of-import result is treated as proof of obsolescence. No files should be removed based on this audit.

## J. Migration blockers

1. Legacy writes remain reachable for posts, ideas, polls, problems, help requests, services, resources, saves, team applications and issue reports.
2. V2 feature flags can restore V1 paths when disabled.
3. V2 writes depend on development gates; Toolkit mutations are hard-disabled.
4. The live catalog/generated types are absent from this checkout, preventing signature/grant/RLS verification.
5. Student directory aggregation calls legacy services across content categories.
6. Poll creation and subtype forms are not all demonstrated connected to V2.
7. Complete V2 service/help-request workflows are not established.
8. Academic resource upload/edit/remove/report and secure Storage authorization remain legacy or unverified.
9. Legacy team applications and V2 collaboration requests may overlap; canonical relationship and duplicate prevention need database contract validation.
10. Profile saved-content loading combines legacy save tables and V2 bookmarks.
11. Reporting remains connected to app_issue_reports; V2 report target compatibility is unverified.
12. Live RLS, RPC grants, triggers, Storage policies and notification coverage were not inspected.
13. Authenticated runtime tests were not run.

## K. Recommended migration order

**Investigation / low risk**
1. Restore the authoritative live catalog, generated types and approved database contracts to the workspace.
2. Produce a verified table/RPC/grant/RLS/Storage matrix.
3. Decide canonical source per feature, retaining shared public infrastructure deliberately.

**Implementation / high risk**
4. Make Home, detail, Idea Hub and Profile source-aware consistently; remove V1 fallback only after supported V2 reads exist.
5. Connect each create/edit/remove form to typed V2 RPC and subtype contracts.
6. Migrate polls, help requests, problems/solutions, services, openings and team applications.
7. Unify reactions, comments, bookmarks and saved screens with canonical IDs.
8. Migrate academic metadata and Storage lifecycle without widening bucket access.
9. Migrate reports and notifications to verified authorized contracts.
10. Validate with synthetic accounts, cross-account isolation and authenticated Storage tests.
11. Prepare separate Phase 6 cleanup only after runtime/build dependency checks.

## L. Final verdict

1. **Is StudOS exclusive to V2 for migrated features?** No; legacy routes and service calls remain reachable.
2. **Which features still depend on V1?** Posts/feed operations, ideas, polls, problems, help requests, services, academic-resource fallback/writes, parts of saved content, team applications and issue reporting.
3. **Which features read V2 but write V1?** Study Hub/resource and mixed Profile/discovery paths contain V2 reads while legacy write handlers remain reachable; exact route behavior depends on flags.
4. **Which features are write-disabled?** Toolkit is hard-disabled. V2 interaction/content/collaboration writes require development gates; deployed permissions are unverified.
5. **Which legacy files are safe removal candidates?** None established.
6. **Which files must be migrated before removal?** postService, ideasService, pollService, studentCommunityService, problemInteractionService, studentIdeaBookmarksService, studentServicesService, resourceApi and legacy operations in sharedContentService/studentDirectoryService.
7. **Which shared public services must remain?** Auth, profiles/identity, institutions, retained teams, messaging/chat, opportunities, contracted notifications and Storage.
8. **What prevents V1 retirement?** Reachable legacy reads/writes and flag-off branches, incomplete V2 mappings for several features, absent deployed catalog in this checkout, and no runtime verification.
9. **Next implementation phase?** Restore contract evidence, map every live route/action to verified V2 operations, then migrate remaining feature paths. No implementation change was made in this audit.

## Verification record

| Check | Result |
|---|---|
| Source file enumeration | 177 files under src |
| Static import/database-call search | Performed with rg across src |
| Git root/branch/worktree/status | Read-only inspected: C:/Users/leela/Desktop/studos, main, one listed worktree; existing modified/deleted/untracked files preserved |
| TypeScript/runtime/database tests | Not run |
| Live catalog/RLS verification | Requested exports unavailable in current report directory; not verified |
| Application source changes | None |
