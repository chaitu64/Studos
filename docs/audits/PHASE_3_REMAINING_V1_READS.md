# Phase 3 — Remaining V1 Read Dependencies

Fresh inventory as of 2026-12-13. This report replaces no missing historical result; the prior Phase 3 report files were not present in the repository or Git history. “V1” here means legacy application tables/services, not all public-schema infrastructure.

| Reachable call site | Read operation/source | V2 alternative | Current status and safety notes |
|---|---|---|---|
| `src/context/AppContext.tsx` (feed/category loaders) | `postService.feed`, `studentCommunityService.problems/helpRequests`, `studentServicesService.list` | `v2FeedRepository.page`, V2 content adapters | Mixed. Some Home content is V2 only under Home flag; community/service reads remain legacy. |
| `src/app/(tabs)/index.tsx` | V2 feed branch; legacy posts/problems/help/services branch; legacy service/problem/help saved status | V2 feed, interactions and discovery repositories | Home flag does not switch all categories to V2. Avoid claiming complete Home source migration. |
| `src/app/post/[id].tsx` | `postService.getById/comments` | `/v2-content/[id]`, V2 feed detail and comment repository | Legacy route remains reachable. V2 IDs must not route here. |
| `src/app/community/[kind]/[id].tsx` | `studentCommunityService.problem/helpRequest/helpRequestComments`; `problemInteractionService.suggestions` | V2 content detail/problem-solution reads | Legacy detail is still active. Dedicated solution semantics must remain distinct from comments. |
| `src/app/poll/create.tsx`, `CommunityPollCard.tsx` | Legacy poll data and votes whenever V2 Home selection is off; the card directly loads `pollService.get` | V2 feed subtype/options and `v2InteractionRepository` | Mixed. A V2 path exists in creator, but the legacy card is still called and needs source-aware routing. |
| `src/app/(tabs)/profile.tsx` | `postService.feed`; `studentServicesService.savedRows/list`; problem/help save tables; `resourceApi` saved resources; Idea bookmarks when flag off | `v2ProfileRepository`, `v2InteractionRepository.savedContent`, V2 academic/toolkit bookmark reads | Mixed saved-content view can mix identifiers. Separate per-domain source and keep owner-only results private. |
| `src/app/student/[type]/[id].tsx` | `studentDirectoryService` aggregated profile items and legacy service methods | `v2ProfileRepository` plus V2 content/detail repositories | Mixed. Public profile identity remains shared; content source needs per-item origin. |
| `src/app/search/index.tsx` | `studentCommunityService.problems/helpRequests/teamOpenings`, `studentServicesService.listDiscoverable`, `listStudyResources` | V2 discovery/content/academic repositories | Legacy aggregation is reachable; preserve shared institution/profile/opportunity sources. |
| `src/components/connect/ConnectExperience.tsx` | services from `studentServicesService`; team openings from V2 only when Swipe flag, else legacy community source | V2 Swipe only for eligible V2 ideas/projects/openings | Mixed by design today; student and service discovery are not yet V2. |
| `src/app/service/[id].tsx` | `studentServicesService.getById/savedState` | No complete verified V2 service adapter observed | Legacy service detail remains active. |
| `src/services/studentDirectoryService.ts` | Aggregates community, idea, service, academic-resource and public profile services | Per-domain V2 repos plus retained public profile | Highest fan-out source for legacy reads; migration must preserve per-result route identity. |
| `src/services/resourceApi.ts`, `src/services/studyHubPdf.ts`, `src/services/shared/academic/academicPdfService.ts` | Conditional V2 metadata reads and legacy `study_resources` branches; file delivery may use shared external/Storage paths | `v2AcademicResourceRepository` for V2 metadata | V2 metadata read exists; upload, download, signed URL and legacy rows require separate verification. |
| `src/services/ideasService.ts`, `studentIdeaBookmarksService.ts` | Legacy idea discovery and saved rows when Idea flag disabled; still used by directory/Profile | `v2IdeaHubRepository` | V2 read capability exists, legacy callers remain. |
| `src/services/postService.ts` | Legacy feed/detail and relation reads | `v2FeedRepository`, `v2InteractionRepository` | V2 supports canonical content feed/detail and some interaction reads; UI paths remain mixed. |
| `src/services/studentCommunityService.ts`, `studentServicesService.ts` | Legacy CRUD-domain listing/detail/search reads | Candidate unified V2 content subtypes | No complete adapter/caller migration observed for the whole domain. Do not infer absent DB support from missing adapter. |
| `src/services/sharedContentService.ts` | Mixed legacy content plus retained public teams, chat-room and opportunity data | V2 collaboration/content repositories for app content | Split per method; preserve shared infrastructure and do not retire this file wholesale. |
| `src/services/notificationService.ts` or retained equivalent | Shared notification reads and navigation | V2 event notifications not established by frontend source | Keep shared notification contract; no verified V2 notification read replacement proven here. |

## V2 paths already available (static only)

- Home: `src/services/v2/content/v2FeedRepository.ts` provides paged feed/detail reads.
- Ideas: `src/services/v2/discovery/v2IdeaHubRepository.ts` provides idea discovery/detail and saved rows.
- Swipe: `src/services/v2/discovery/v2SwipeRepository.ts` reads V2 team-opening, idea and project opportunities; it is not a replacement for all student/service discovery.
- Academic: `src/services/v2/academic/v2AcademicResourceRepository.ts` pages and loads V2 resource metadata.
- Profile: `src/services/v2/profile/v2ProfileRepository.ts` has paged authored-content and solution reads plus owner-scoped extension reads.
- Interactions: `src/services/v2/interactions/v2InteractionRepository.ts` reads engagement, comments, poll options/results, bookmarks and solutions.
- Toolkit: `src/services/v2/toolkit/v2ToolkitRepository.ts` reads its independent tool domain.

Repository presence is not runtime verification. V2 feature flags are `__DEV__`-only; flag-off branches still select legacy paths in several screens. The V2 repository’s failed request is not automatically equivalent to a V1 fallback, but independent legacy callers remain reachable.

## Canonical identifiers

| Entity | Canonical identity | Required routing/source guard |
|---|---|---|
| V2 content, idea, project, problem, resource, opening | `studos_v2.contents.id` UUID | V2 content UUID to V2 detail; resource through academic V2 route |
| Authenticated student | `auth.users.id` | Compare to `public.profiles.auth_user_id` |
| Public profile row | profile table row ID, if distinct | Never assume it equals auth UUID |
| Retained team | `public.teams.id` | Not interchangeable with team-opening content UUID |
| Toolkit tool/offer/review | respective Toolkit table UUID | Never call generic content interaction functions with these IDs |
| Legacy content IDs | originating legacy table ID | No automatic V2 mapping; source metadata must be preserved |

## Safe read migration order

1. Confirm V2 route and adapter for every type already in Home feed; preserve errors without source fallback.
2. Move Idea Hub reads and saved rows with explicit source-aware navigation.
3. Move Profile authored content section-by-section using cursor pages; keep shared identity and private extensions under current RLS.
4. Move academic metadata reads after verifying institution filters and file access separately.
5. Migrate search, service, problem/help, and saved-content aggregation only after per-kind source adapters and cross-account tests exist.

Runtime tests for all listed flows remain NOT RUN in this audit.
