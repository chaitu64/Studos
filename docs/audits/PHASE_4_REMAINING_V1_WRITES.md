# Phase 4 — Remaining V1 Writes

These are source-observed legacy mutation paths. No source was changed. Classification as V1 is limited to application-domain tables/RPCs; retained shared infrastructure is separately called out.

| File | Function / mutation | Legacy target | Current caller / route | Why retained | V2 replacement needed | DB change? | Severity |
|---|---|---|---|---|---|---|---|
| src/services/postService.ts | create, update, remove | public.posts | Home composer, post detail, AppContext | V2 contract/types and phase 3 read proof missing | create/edit/publish/remove content lifecycle | Unknown | P1 |
| same | toggleLike | public.post_likes | HomeFeedItem, Profile, post detail | No verified write contract/grant | set_reaction | Unknown | P1 |
| same | toggleSave, saved | public.saved_posts | Profile and content screens | Mixed saved-content source | set_bookmark + saved content reads | Unknown | P1 |
| same | addComment, updateComment, deleteComment | public.post_comments | Post detail/Home | Legacy callbacks remain | create/edit/remove_comment | Unknown | P1 |
| src/services/ideasService.ts | createStudentIdea, updateStudentIdea | public.ideas | Idea Hub submit/detail | V2 subtype contract unverified | create/edit/publish content lifecycle | Unknown | P1 |
| same | toggleIdeaSpark | public.idea_sparks | Idea card/detail | Legacy caller remains | set_reaction with verified reaction kind | Unknown | P1 |
| same / studentIdeaBookmarksService.ts | toggleIdeaSave/toggle | public.idea_saves | Profile/Idea Hub when V2 flag off | Flag branch | set_bookmark | Unknown | P1 |
| ideasService.ts | addIdeaComment/deleteIdeaComment | public.idea_comments | Idea detail and shared content routes | Legacy path still reachable | V2 comment RPCs | Unknown | P1 |
| ideasService.ts | requestIdeaCollaboration | public.idea_requests or legacy relation | Idea detail | V2 request workflow gated | submit_collaboration_request | Unknown | P1 |
| src/services/pollService.ts | create | public create_community_poll RPC and legacy post/poll relations | src/app/poll/create.tsx when V2_HOME_FEED off | V2 poll subtype schema not verified | create_content + poll detail/options contract | Unknown | P1 |
| pollService.ts | vote | public.poll_votes | CommunityPollCard legacy mode | V2 cast contract unverified | cast_poll_vote | Unknown | P1 |
| src/services/studentCommunityService.ts | create/update/delete problem | public.problems | Community composer/detail | V2 contract and read migration not verified | content lifecycle and problem_details | Unknown | P1 |
| same | create/update/delete help request | public.help_requests | Community composer/detail | Full V2 lifecycle not verified | content lifecycle/help_request_details | Unknown | P1 |
| same | create/update/close team opening | public.team_openings | Connect/team-opening routes | Legacy team opening path remains | V2 content/team_opening_details + collaboration | Unknown | P1 |
| same | toggleHelpSaved | public.help_request_saves | Profile/community detail | V2 bookmark mapping unknown | set_bookmark | Unknown | P2 |
| same | add/edit/delete help comments | public.help_request_comments | Help detail | Legacy handlers remain | V2 comments if supported by policy | Unknown | P2 |
| same | report community item | public.reports | Report UI | Target contract unverified | V2 submit_report if target supported | Unknown | P2 |
| src/services/problemInteractionService.ts | toggleVote/toggleSaved | public.problem_votes/problem_saves | Community problem detail/Profile | V2 mapping and caller migration incomplete | set_reaction/set_bookmark | Unknown | P1 |
| same | addSuggestion/deleteSuggestion | public.problem_suggestions | Community problem detail | Dedicated V2 solution contract unverified | submit/accept problem solution RPCs | Unknown | P1 |
| src/services/studentServicesService.ts | toggleSaved | public.service_saves | Connect, Profile, service detail | V2 service target mapping unverified | set_bookmark if services are canonical V2 content | Unknown | P2 |
| same | create/update/remove | public.services | Service form/detail/Profile | No verified V2 service repository | content subtype lifecycle if supported | Unknown | P1 |
| src/services/sharedContentService.ts | generic create/toggle | entity-specific public relations | AppContext/shared routes | Mixed module with retained infra | V2 per-domain repository; preserve shared methods | Unknown | P1 |
| same | reportIdea | public.reports | Idea detail | Shared legacy operation | V2 moderation report if target contract matches | Unknown | P2 |
| same | applyToPost/respondToTeamApplication | public.post_collaborations/team_applications and public RPC | Connect/team routes | Legacy and V2 requests coexist | V2 collaboration RPC; public teams remain where canonical | Unknown | P1 |
| same | joinChatRoom/sendRoomMessage | public.chat_room_members/chat_room_messages | Chat room routes | Intentionally shared messaging | KEEP_SHARED; verify auth policies | Not presumed | Shared |
| same | toggleSavedOpportunity | public.saved_opportunities | Explore | Intentionally shared opportunities | KEEP_SHARED | Not presumed | Shared |
| src/services/resourceApi.ts | create/update/removeStudyResource | public.study_resources | Share-resource, reader/manage routes | V2 write lifecycle and phase 3 reads unverified | V2 resource content/details/attachments | Unknown | P1 |
| same | saveResource | public.saved_resources | Study Hub/Profile | V2 bookmark mapping unverified | set_bookmark on canonical resource content ID | Unknown | P1 |
| same | reportBrokenResource | public.resource_reports | Study Hub | V2 target contract unverified | V2 report operation if supported | Unknown | P2 |
| src/services/issueReportService.ts | submitIssueReport | public.app_issue_reports | ReportIssueModal | Bug reports may intentionally be separate | KEEP_SHARED or dedicated bug-report V2 contract after product decision | Unknown | P2 |
| Profile add-work path | create/update/delete work | public profile/work contract or local legacy service | src/app/profile/add-work.tsx | V2 structured experience contract unverified | V2 profile experience RPC/table if deployed | Unknown | P1 |
| shared profile/media services | profile and avatar updates | retained public profiles/Storage | Auth/Profile flows | Shared identity/media infrastructure | KEEP_SHARED; no V2 rewrite presumed | Not presumed | Shared |

### Gate-blocked V2 mutations (not V1 writes)

The following are implemented as V2 call sites but remain blocked by frontend authority controls: content lifecycle, interactions, collaboration, and all Toolkit mutations. This list is not evidence that deployed grants are present. Do not route legacy callers to them until exact RPC definitions, grants, RLS and source identifiers are verified.

### How to clear an entry

For each row, require: exact deployed contract; verified read path and canonical identifier; authenticated owner/permission tests; error and retry behavior; UI caller replacement; no V1 fallback for that operation; and persistence verification in a nonproduction environment.

## Catalog reconciliation update

The deployed catalog export is present at docs/audits/V2_LATEST_DATABASE_CATALOG.txt (PostgreSQL 17.11, captured 2026-12-12). It reconciles the earlier “catalog unavailable” rows: the snapshot lists 35 studos_v2 routines; 34 have effective authenticated EXECUTE and zero have anon EXECUTE. Core content, interaction, problem-solution, collaboration, and Toolkit RPC signatures are present. The only V2 routine without authenticated EXECUTE is check_collaboration_open(uuid), an internal helper in the catalog.

Accordingly, “database change required” remains Unknown, not required. For rows with catalog-listed RPCs, signature/existence/grant evidence is now available from the snapshot; policy enforcement and runtime behavior still need tests. The generated V2 TypeScript contract and both Phase 3 reports remain absent, so the implementation gate is not cleared.

## Generated-type clarification

docs/audits/database.generated.ts exists, but the file header identifies it as a reconstructed schema contract, not Supabase CLI output. It explicitly approximates nullability and insert/update requirements. V2 source imports report/database.generated.ts instead. This file is evidence for review, not a verified generated type contract; the Phase 4 generated-type prerequisite remains blocked.

## Current-state addendum — 2026-12-13

The preceding text records the earlier checkout and is superseded for catalog/type availability: official CLI-generated types now exist at `report/database.generated.ts`; a read-only live query reports 43 V2 tables, 37 functions, 36 authenticated EXECUTE grants and zero anonymous grants. See `PHASE_4_WRITE_MIGRATION_REPORT.md` for the delta.

The remaining V1 write inventory above is still reachable. No V1 service file was deleted. A central hard-off `V2_MUTATION_RUNTIME_APPROVED = false` prevents content, interaction and collaboration RPC mutations from being enabled by development feature flags. Toolkit mutations remain hard-disabled. The shared gate stays false until authenticated nonproduction persistence and authorization tests are approved and passed.

High-priority active callers include `src/context/AppContext.tsx` (legacy content CRUD/reactions/comments), `src/app/community/[kind]/[id].tsx` (problem/help CRUD, saves, comments and solutions), `src/app/poll/create.tsx` / `src/components/home/CommunityPollCard.tsx` (legacy poll paths when V2 Home is off), `src/app/(tabs)/profile.tsx` (legacy saved items/profile feed), `src/components/connect/ConnectExperience.tsx` (legacy services/openings), and `src/services/resourceApi.ts` (legacy resource mutation paths). Replacement readiness remains static only until each screen is switched, runtime-tested and shown to persist through V2.
