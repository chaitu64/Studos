# StudOS V2 Replacement Verification

Audit date: 2026-12-13
Scope: Phase 2 verification and planning only. Application source, flags, database, dependencies and existing user changes were not modified.

## Executive summary

V2 repositories exist for content, academic resources, discovery, interactions, collaboration, teams, profile and Toolkit. They do not yet establish a complete, compatible and production-verified replacement for every reachable V1 operation.

Evidence gaps are decisive:

- Phase 1 report and source inventory exist and were reviewed.
- backend/migrations contains historical public-schema migrations 001–034, not the V2 schema implementation.
- report/database.generated.ts, report/V2_LATEST_DATABASE_CATALOG.txt, V2 schema SQL and prior V2 reports are absent.
- src/types/database.ts defines public relations with broad Record<string, any> shapes and has no studos_v2 contract.
- V2 repositories import the missing report/database.generated.ts.
- No authorized live catalog result, authenticated API test or Storage test is available.

No operation qualifies READY_VERIFIED. Guarded writes are WRITE_GATE_BLOCKED. Several source pathways are READY_STATIC_ONLY only as repository implementations, not as proven deployed operations.

## Database contract evidence by layer

| Layer | Evidence | Result |
|---|---|---|
| Local SQL | backend/migrations/*.sql | Historical public-schema migrations; no V2 definitions found |
| Deployed DB | No catalog export or authorized live result in workspace | UNVERIFIED |
| Generated types | report/database.generated.ts absent; src/types/database.ts is public-only | V2 generated contract unavailable |
| Frontend expectations | src/services/v2/** | Table/RPC names and arguments are source-visible; cannot compare with live deployment |

A read-only catalog query is provided at docs/audits/V2_DATABASE_CONTRACT_CHECK.sql. It has not been run.

## V2 repository function verification

| File / exported API | Source behavior and parameters | DB / caller / gate | Readiness and gap |
|---|---|---|---|
| core/v2ReadRepository: schema(), probeContents() | Schema accessor; authenticated contents count probe | Shared authenticated client → studos_v2; all V2 repositories | Central client boundary; type import missing |
| content/v2FeedRepository: page({cursor,kind,limit}), detail(id) | Reads paginated contents/subtypes and one detail | Home and v2-content route; V2_HOME_FEED/other content flags | Static V2 read; columns/RLS unverified |
| content/v2FeedAdapter | Maps feed/detail rows to UI model | Home/detail | Mapping exists; generated type inference errors |
| content/v2ContentWriteRepository: createContent, setContentMetadata, addExternalAttachment, externalAttachmentUrls, publishContent, editContent, removeContent | Auth check; create RPC then metadata/attachment RPCs as requested; publish confirms returned ID; edit/remove RPCs; UUID and basic input validation | studos_v2 RPCs; central V2_CONTENT_DATABASE_WRITES_APPROVED | WRITE_GATE_BLOCKED in production; exact RPC contracts unverified |
| V2ContentDraft.submit/reset | Deduplicates in-flight call, reuses same draft for same account/input, performs create → metadata/attachments → publish; preserves draft on failure | Content forms | Useful retry protection; multi-step atomicity is not guaranteed from client; must inspect RPC transactions |
| academic/v2AcademicResourceRepository: page(filters), get(id) | Authenticated reads; bounded page; filters; batch attachment/bookmark/institution reads | studos_v2 contents/resource_details/attachments/bookmarks + public institutions; Study Hub | Static read only; write/storage contracts unknown |
| academic/v2AcademicResourceAdapter.toV2AcademicResource | Converts V2 row to StudyResource | Study Hub | Adapter exists; schema parity unverified |
| discovery/v2IdeaHubRepository: savedIds, savedRows, page(filters/cursor), detail, isV2Id | Idea reads, filters, cursor and saved state | Idea Hub/Profile under flags | V2 source exists, ideasService callers remain |
| discovery/v2SwipeRepository.teamOpenings | V2 team opening discovery | Connect when V2_SWIPE | Only opening discovery; student/service discovery remains elsewhere |
| interactions/v2InteractionRepository: engagement, setReaction, setBookmark, reactionState, bookmarkState, savedContent, comments, comment, currentCommentReactions, createComment, editComment, removeComment, setCommentReaction, pollOptions, currentPollVote, castPollVote | Reads V2 tables; calls get_content_engagement, set_reaction, set_bookmark, comment RPCs, cast_poll_vote, get_poll_results | useV2Interactions, V2 comment/UI; write authority requires dev interaction flag | READ/WRITE contract unverified; no full solution API established in this central repository |
| interactions/v2InteractionAdapter: interactionKey, setReaction, setBookmark | Source-aware interaction delegation | V2 content components | Static implementation; cross-screen state requires runtime tests |
| hooks/v2/useV2Interactions | Account/source/ID keyed local state; optimistic reaction/bookmark; rollback on RPC failure; refresh engagement; invalidation | Home/detail and V2 surfaces | Source verifies rollback logic; reload/persistence and all screens not runtime-tested |
| collaboration/v2CollaborationRepository: currentUserId, availability, status, incoming, outgoing, applicantProfiles, acceptedCollaborators, profileCollaborations, confirmedCollaborators, submit, review, withdraw; invalidation subscription | Reads V2 content/detail/skills/requests/collaborators plus public profiles; calls three collaboration RPCs | Detail/Connect/Team/Profile; collaboration write gate | Mutations blocked by gate; transactional capacity and policy unverified |
| collaboration adapter and useV2Collaboration | Maps targets/status and coordinates reads/actions | Collaboration panel | Static only; UI integration incomplete |
| teams/v2TeamRepository and useV2Team | Owned teams, memberships, openings and member read interfaces | Team summary/screens behind collaboration preview | Read functions exist; full team administration operations not established |
| profile/v2ProfileRepository: authored content pages, problemSolutionsPage, load | Reads authored V2 content, solutions, profile skill/link/featured/follow relations | Profile/public portfolio under V2_PROFILE | Read preview; privacy and work experience CRUD unverified |
| toolkit/v2ToolkitRepository and adapter | Tool/category/offer/review/bookmark reads; calls submit_tool, submit_tool_review, set_tool_bookmark, submit_report | Toolkit hooks/routes; V2_TOOLKIT; hard-coded write false | WRITE_GATE_BLOCKED; contracts and moderation unverified |
| core/v2Diagnostics.runV2Diagnostics | Dev read probes for connectivity/feed pagination/poll results | V2_DIAGNOSTICS | Does not test writes, two-user privacy or Storage |

Full file exports and actual call sites were scanned under src/services/v2, src/hooks/v2, src/app and src/components. No API signature is marked database-verified without deployed definitions.

## Function-level V1-to-V2 mapping

| V1 operation(s) | Current callers | V2 replacement | UI / authority | Readiness and missing work |
|---|---|---|---|---|
| postService.feed, getById, byIds | AppContext, Home, post detail, Profile, Search/directory | v2FeedRepository.page/detail | Home V2 flag; old post route remains | UI_INTEGRATION_REQUIRED |
| postService.create/update/remove | Composer, post detail, AppContext | content write repository lifecycle | V2 content gate; legacy routes still available | WRITE_GATE_BLOCKED / partial subtype wiring |
| postService.toggleLike/toggleSave | HomeFeedItem, Profile, post detail | setReaction/setBookmark | V2 hooks plus legacy action callbacks | UI_INTEGRATION_REQUIRED |
| postService.comments/addComment/updateComment/deleteComment/saved | post detail/Profile | V2 comments and savedContent | Mixed V1/V2 route state | UI_INTEGRATION_REQUIRED |
| ideasService.toAppIdea | Idea UI | V2 feed/Idea adapter | Mapping layer | ADAPTER_REQUIRED until full parity checked |
| ideasService.getSavedIdeaIds/getIdeas/getIdeaById | AppContext, Idea Hub/detail, directory | v2IdeaHubRepository.savedIds/page/detail | Conditional flag | UI_INTEGRATION_REQUIRED |
| ideasService.createStudentIdea/updateStudentIdea | Idea submit/detail | content create/edit/metadata/publish | Write gate | WRITE_GATE_BLOCKED; exact subtype JSON unavailable |
| ideasService.toggleIdeaSpark/toggleIdeaSave | Idea card/detail/Profile | setReaction/setBookmark | Mixed callers | UI_INTEGRATION_REQUIRED |
| ideasService.getIdeaComments/addIdeaComment/deleteIdeaComment | Idea detail | V2 comment APIs | V2 panel plus legacy comments | UI_INTEGRATION_REQUIRED |
| ideasService.requestIdeaCollaboration/getIdeaCollaborators | Idea detail | V2 collaboration methods | collaboration gate | WRITE_GATE_BLOCKED |
| pollService.get/create/vote | poll/create, CommunityPollCard, AppContext | feed/pollOptions/castPollVote/get_poll_results + createContent | Poll route conditionally V2; write gates | WRITE_GATE_BLOCKED; poll option/detail contract unverified |
| studentCommunityService.problem/helpRequest/list/byAuthor/byIds | Community detail, Profile, Connect, directory | feed/discovery/profile repositories | Mixed source | UI_INTEGRATION_REQUIRED |
| studentCommunityService comments/saves/reports/create/update/delete problem/help/opening | Community routes and actions | V2 interactions/content/collaboration/report if supported | Legacy service callable | UNVERIFIED; match every method to V2 contract |
| problemInteractionService engagement/toggleVote/toggleSaved/savedRows/suggestions/addSuggestion/deleteSuggestion | Community detail, Profile and problem components | engagement/reaction/bookmark/problem solution APIs | V2 ProblemSolutions component exists; old service remains | UI_INTEGRATION_REQUIRED; solution contract unverified |
| studentIdeaBookmarksService isSaved/savedIds/allSavedIds/savedRows/toggle | Profile and Idea Hub | V2 saved rows/bookmarks | Profile flag selects legacy when disabled | CONDITIONAL_V1 |
| studentServicesService savedRows/savedState/toggleSaved/getById/create/update/remove/listHomeServices/listDiscoverable | Connect, service detail, Profile, directory | No dedicated V2 service repository confirmed; possible unified service content subtype | Legacy only in observed paths | UNVERIFIED, not database-missing absent catalog |
| sharedContentService generic list/create/toggle/savedEntityIds | AppContext and shared feature routes | V2 domain repositories per migrated entity | Mixed | UI_INTEGRATION_REQUIRED; method-level separation |
| sharedContentService savedOpportunityIds/toggleSavedOpportunity | Explore | Retained opportunity infrastructure | Shared path | KEEP_SHARED |
| sharedContentService ideaComments/ideaEngagement/addIdeaComment/removeIdeaComment/reportIdea/applyToPost | Idea/content routes | V2 interactions/collaboration/report where canonical ID supported | Legacy methods remain | UI_INTEGRATION_REQUIRED |
| sharedContentService applyToTeam/respondToTeamApplication | Connect/team routes | V2 collaboration/team opening methods | Legacy public team_applications overlap | UNVERIFIED; canonical IDs/capacity contract required |
| sharedContentService students | Search/Connect | public profiles/V2 profile | Shared identity | KEEP_SHARED with privacy verification |
| sharedContentService conversations/chatRooms/messages/sendMessage/joinChatRoom/roomMessages/sendRoomMessage | Chat routes | shared messaging service | Retained public/shared infrastructure | KEEP_SHARED |
| resourceApi create/list/page/listAll/saved/fetch/update/remove/save/report | Study Hub, share-resource, reader, Profile | v2AcademicResourceRepository for reads; write contracts not established | Flag-based read, legacy write paths remain | UI_INTEGRATION_REQUIRED |
| resourceApi duplicate-drive lookup and safe external openers | Study Hub and resource forms | V2 academic read adapter/external URL helper | Utility path | ADAPTER_REQUIRED / shared helper |
| studentDirectoryService.list/portfolio | Search and student portfolio | V2 profile/content/discovery pages | Aggregates still call legacy services | UI_INTEGRATION_REQUIRED |
| studentDirectoryService.v2ProfileContentPage/v2ProfileSolutionPage/v2CollaborationPage | Student public profile | v2ProfileRepository/v2CollaborationRepository | V2_PROFILE | READY_STATIC_ONLY; privacy unverified |
| issueReportService.submitIssueReport | ReportIssueModal | V2 submit_report only if contract covers app bug reports | Current public app_issue_reports | UNVERIFIED; separate bug vs moderation reports |
| studyHubPdf dedupeStudyPdfs/toStudyHubPdfResource/buildStudyHubPdfQuery | Study Hub | V2 academic adapter/page | Mixed legacy/V2 input | ADAPTER_REQUIRED |
| shared dataService opportunity and conversation methods | Explore/AppContext/chat | Retained shared sources | Shared | KEEP_SHARED |
| academicPdfService exports | Academic reader/library | V2 academic repository for metadata; shared storage/open action | Call-through to resource API/storage | KEEP_SHARED/MIXED by method; deployed storage contract unknown |

The row groupings are per operation semantics; no method is declared obsolete. Exact individual exported symbols can be refined against catalog-backed UI migration, but the findings already establish reachable V1 pathways.

## Content lifecycle and subtype compatibility

Source maps story, achievement, project, poll, idea, help_request, problem, service and team_opening kinds in feed adapters; academic resource uses resource_details. These are source assumptions, not verified enum values.

V2ContentDraft provides create → optional metadata → optional external attachments → publish and protects duplicate in-flight submit/retry with same account and input. If a later step fails, a draft ID is retained for retry. The workflow consists of separate RPCs, so atomicity is not proven. Exact details JSON keys, options handling, attachment constraints, ownership enforcement and transaction semantics require catalog/function source. The adapter maps help_request and team_opening into legacy event_collab presentation semantics, an explicit compatibility risk. Poll form chooses V2 under V2_HOME_FEED; otherwise legacy pollService. Student-service creation remains on studentServicesService in observed paths.

## Other module findings

- Interactions: V2 methods cover reactions, bookmarks, comments, comment reactions and polls; problem solution acceptance/submission is not established in the central repository. Hook optimistic state has rollback for reaction/bookmark, but cross-screen persistence is untested.
- Idea Hub/Swipe: V2 paginated idea reads and team-opening discovery exist. Legacy service imports remain. Swipe pass gestures do not establish persistence.
- Collaboration/Teams: three V2 request RPC callers exist; all are gated. Team creation/edit/leave/removal/ownership transfer and concurrent capacity cannot be verified.
- Academic: V2 resource reads exist; resource mutations, private PDF access, upload signing and Storage policies are unverified.
- Profile: V2 authored content/relationship reads exist; structured experience CRUD and public privacy are not verified.
- Toolkit: read repository and mutation call sites exist; hard false write gate prevents all mutation calls.
- Search/report/notification/blocking: directory aggregation is mixed; app issue report is legacy; V2 notifications and blocking contract are unverified.
- Identity: source maps content/profile authors through Auth UUID and retained profile auth_user_id; team and team-opening IDs are distinct. No migration mapping export is present to validate orphan/duplicate links or bookmarks.

## Flags and future production configuration

v2FeatureFlags.ts sets each feature to __DEV__ && process.env.EXPO_PUBLIC_V2_* === 'true'; production evaluates false. Collaboration flag is also __DEV__ guarded. Interaction/content/collaboration write gates require development and feature flags; Toolkit gate is constant false.

| Gate | Dev behavior | Production behavior | Effect | Future action |
|---|---|---|---|---|
| Home/Academic/Idea/Swipe/Interactions/Profile/Toolkit/Diagnostics | Opt-in | Off | V2 routes/data gated; some off branches choose V1 | Replace migration switches with reviewed canonical V2 production configuration |
| Collaboration | Opt-in | Off | Collaboration preview and writes gated | Verify DB contracts and grants before production path |
| Interaction writes | Dev + interaction flag | Off | Mutations blocked outside dev | Keep until authenticated DB tests pass |
| Content writes | Dev + Home or Idea flag | Off | Content mutation guard | Verify subtype and lifecycle contracts |
| Collaboration writes | Dev + collaboration env | Off | Request mutations blocked | Verify atomic acceptance/capacity |
| Toolkit writes | Hard false | Hard false | All toolkit mutations blocked | Verify moderation/RPC grants before any gate change |

Do not treat client flags as DB authorization.

## Test results

| Check | Result | Detail |
|---|---|---|
| Source inventory / static caller inspection | PASS, static only | Reviewed Phase 1 report and current source |
| TypeScript: npx.cmd tsc --noEmit -p tsconfig.json | FAIL | Missing report/database.generated.ts (TS2307 across V2 repositories) and TS7053 in V2CollaborationPanel.tsx and v2FeedAdapter.ts |
| Unit/static analysis tests | NOT RUN | No confirmed non-mutating test suite selected |
| Database contract / RLS / grants / Storage | BLOCKED | Catalog evidence absent; no authorized live connection inspected |
| Authenticated API/two-account tests | NOT RUN | No synthetic nonproduction session supplied |
| persistence/restart | NOT RUN | Requires authenticated runtime |
| concurrency | NOT RUN | Requires controlled concurrent sessions and fixtures |

## Final verdict

No READY_VERIFIED operation. V2 source replacements exist, but legacy calls remain, database contracts cannot be matched, and compilation currently fails due to the missing generated V2 type file and type inference errors. Phase 3 migration is not ready. Restore/read-only verify the deployed catalog and generated type contract first; then resolve type correctness in an authorized implementation task and test with synthetic accounts. No source fixes were made here.


## Final readiness questions

1. **How many V1 functions require replacements?** Exact distinct symbol count is not safely asserted: the legacy APIs include object methods, helper exports and wrappers across shared/mixed modules. The matrix above contains 31 operation groups covering the requested service surfaces; a complete one-symbol-per-row call graph requires generated type/catalog restoration and a dedicated AST inventory.
2. **How many have fully verified V2 replacements?** 0 READY_VERIFIED; no deployed catalog or authenticated runtime evidence.
3. **How many have source-level replacements only?** Multiple repository APIs exist, but an exact count would overstate completion because some are partial or not wired. The repository inventory above enumerates the exported V2 operations inspected.
4. **How many require UI integration?** At least the operation groups marked UI_INTEGRATION_REQUIRED in the matrix; exact distinct symbol count is not claimed.
5. **How many require new repository functions?** Unknown from source alone; no operation is declared repository-required until the deployed database contract is restored.
6. **How many are blocked by write gates?** Four gate classes: central content, interaction, collaboration, and Toolkit hard-off. This is gate categories, not a count of individual RPCs.
7. **How many genuinely require database changes?** 0 proven. Database capability is unverified, not confirmed missing.
8. **How many remain unverified?** All deployed V2 signatures, RLS/grants, storage policies and persistence behavior; no reliable total of function symbols is claimed.
9. **Which features can safely migrate now?** Source-level V2 read surfaces (Home feed, Idea Hub, Study Hub reads, Profile portfolio reads, Toolkit directory reads) can be exercised in a controlled nonproduction test after contract/type evidence is restored. They are not cleared for production.
10. **Which cannot migrate yet?** Content and poll writes, help/services, complete problem solutions, team administration/capacity, academic uploads, work experience, Toolkit mutations, reporting/notifications and mixed search/saved-content flows.
11. **Can StudOS run exclusively on V2 in production?** No; flags disable V2 in production and legacy paths remain.
12. **Is the existing database sufficient?** Unknown until authoritative catalog/function/policy definitions are inspected.
13. **Minimum work before V1 retirement?** Recover catalog/types; pass compilation; map and connect each reachable operation; verify policies/grants and ID mapping; pass authenticated two-account, persistence, concurrency and Storage tests.
14. **Is Phase 3 ready?** No. Contract recovery and type compilation are prerequisites; do not start a broad migration yet.

## Catalog reconciliation update — 2026-12-13

The Phase 1-era statement that the catalog was unavailable is superseded. docs/audits/V2_LATEST_DATABASE_CATALOG.txt is a complete exported snapshot captured 2026-12-12, PostgreSQL 17.11. Its 99_end counts match: 42 V2 base tables and 35 V2 routines; 34 effective authenticated EXECUTE grants and zero anonymous V2 EXECUTE grants. The 35 V2 routines are SECURITY DEFINER with explicit empty search_path settings. check_collaboration_open(uuid) is the one routine without authenticated EXECUTE and should be treated as internal.

The catalog establishes deployed-at-capture signatures, relations, constraints, policies, indexes, triggers, enums, ACL metadata and Storage bucket/policy entries. It does not establish state after capture, user-role end-to-end behavior, Storage API behavior, or mutation persistence.

The source/generated/runtime layer remains mismatched: report/database.generated.ts and both Phase 3 read reports are still absent, src/types/database.ts does not represent V2, and TypeScript fails. Thus READY_VERIFIED remains 0, and Phase 3/4 migration remains blocked even though catalog evidence is now available.

## Type artifact clarification — 2026-12-13

docs/audits/database.generated.ts is present but explicitly states it is reconstructed from catalog information and is not generated by Supabase CLI; nullability and required Insert/Update fields are approximated. V2 source imports report/database.generated.ts, which is absent. This is not a verified generated TypeScript contract. The prior TypeScript errors therefore remain relevant and READY_VERIFIED remains zero.
