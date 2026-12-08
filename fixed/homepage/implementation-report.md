# STUDOS homepage: implementation record

This folder records the homepage changes made for H01–H29. The original read-only audit remains in [issues/studos-homepage-audit.md](../../issues/studos-homepage-audit.md). This report describes source changes and local checks. It does **not** claim live Supabase persistence, a rendered screenshot review, or Android device verification.

## Changes completed

| Issue | Status | Before → after | Files |
|---|---|---|---|
| H01 | Requires device testing | Shared `Input` caller styles replaced base text styles → styles merge; multiline text fills the input and the wrapper retains the focus border. | `src/components/ui/Input.tsx` |
| H02 | Fixed | Post detail deleted through the service and context twice → one context deletion call. | `src/app/post/[id].tsx` |
| H03 | Requires separate database approval | Poll and feed post remain two writes. Removed unsafe automatic poll deletion, added lookup by the returned poll ID after a post error, and allow an empty optional description by using the question as feed content. A truly atomic server operation still needs reviewed SQL. | `src/services/pollService.ts` |
| H04 | Requires device testing | A successful post/service insert followed by a profile lookup error was reported as a failed publish → confirmed inserted row is returned using its database ID when enrichment fails. | `src/services/postService.ts`, `src/services/studentServicesService.ts` |
| H05 | Blocked by database access | Live status values, visibility and RLS were not accessible in this session. No policy or query eligibility claims are made. | None |
| H06 | Requires device testing | Category loads requested all five feed sources → category loads request only their relevant source; All still combines them. Global cross-table cursor pagination remains unverified. | `src/app/(tabs)/index.tsx` |
| H07 | Requires device testing | Partial source errors now name the failed source and identify previously loaded items; Retry remains available. | `src/app/(tabs)/index.tsx` |
| H08 | Blocked by database access | Post engagement counts are still assembled from rows; live row limits and aggregate functions need verification. | None |
| H09 | Requires device testing | A number embedded in free-text pricing could become a price → only a numeric price or Free is accepted; unsupported service details still live in description text. | `src/components/modals/PostComposerModal.tsx`, `src/app/(tabs)/index.tsx` |
| H10 | Fixed | Build “View project” opened STUDOS detail → action now says “Details.” | `src/components/home/HomeFeedItem.tsx` |
| H11 | Requires device testing | Offer help always attempted a fresh request → uses existing chat status, opens an existing conversation, or reports pending. | `src/app/(tabs)/index.tsx` |
| H12 | Requires device testing | Saved omitted polls, independently saved problems and help requests → all three load from existing bookmark sources and have matching filters/routes. | `src/app/saved.tsx` |
| H13 | Deferred with reason | Service search now opens its exact detail; global search still searches cached/limited rows rather than a verified server search. | `src/app/search/index.tsx` |
| H14 | Deferred with reason | Profile contribution reads still have bounded first pages; full pagination needs dedicated profile work. | None |
| H15 | Requires device testing | Composer scroll view now keeps taps while keyboard is open and Build links stack vertically; Android keyboard clearance remains unverified on a development build. | `src/components/modals/PostComposerModal.tsx`, `src/app/post/[id].tsx` |
| H16 | Requires device testing | Build URLs now validate HTTP(S), service price is strict, and submitted tags deduplicate case-insensitively. | `src/components/modals/PostComposerModal.tsx` |
| H17 | Requires device testing | Post owner editor now includes tags, links and Build GitHub/demo/technologies/roles, preserving unrelated metadata. Image editing and poll option edits remain unavailable. | `src/app/post/[id].tsx` |
| H18 | Verified existing behavior | Home Create → Idea already uses the dedicated Idea route. The generic composer still has a legacy Idea mode; removing it needs caller review. | None |
| H19 | Requires device testing | Poll fetch errors now offer Retry; duplicate poll description text is suppressed. Per-card requests remain. | `src/components/home/CommunityPollCard.tsx`, `src/components/home/HomeFeedItem.tsx` |
| H20 | Requires device testing | Feed actions now use a shared row wrapper with distributed Post/Poll actions and emphasized category primary actions. Narrow-screen wrapping still needs visual review. | `src/components/home/HomeFeedItem.tsx` |
| H21 | Requires device testing | Removed the extra avatar border; timestamp has a dedicated line; service author line uses actual college and branch instead of a prejoined academic string. | `src/components/home/HomeFeedItem.tsx` |
| H22 | Deferred with reason | Existing generic fallback names remain when profile enrichment is unavailable. Live profile joins need verification before changing fallback behavior. | None |
| H23 | Requires device testing | Feed says Post, Build and Poll; Create says Help Needed; composer has category-specific titles; post detail badge and poll creation use matching labels. | `src/components/home/HomeFeedItem.tsx`, `src/app/(tabs)/index.tsx`, `src/components/modals/PostComposerModal.tsx`, `src/app/post/[id].tsx`, `src/app/poll/create.tsx` |
| H24 | Requires device testing | Build links are now stacked and category-specific headings/buttons are shorter. Generic skills/links/tags remain because their storage semantics differ by type. | `src/components/modals/PostComposerModal.tsx` |
| H25 | Requires device testing | Home now keeps the header and filters visible above compact loading placeholders. The reported nearly blank route has not been reproduced on a device or browser. | `src/app/(tabs)/index.tsx` |
| H26 | Fixed | Legacy `question` posts no longer move between Problem and Help Needed based on tags/skills; they consistently appear as Problems. Stored post types are unchanged. | `src/app/(tabs)/index.tsx` |
| H27 | Deferred with reason | Share still sends post text; a stable public detail-link contract needs verification before adding URLs. | None |
| H28 | Requires device testing | Feed action touch height increased from 40 to 44 logical pixels and actions can wrap. | `src/components/home/HomeFeedItem.tsx` |
| H29 | Deferred with reason | Saved loading/bookmark accents use theme tokens; the rest of Saved still has hardcoded colors. | `src/app/saved.tsx` |

## Final layouts in source

- Feed filters: All, Posts, Ideas, Problems, Builds, Help Needed, Services, Polls. Create remains beside the horizontally scrollable filters.
- Create: Post, Idea, Problem, Build, Help Needed, Service, Poll. PDF sharing remains in Study Hub.
- Actions: Post and Poll use distributed utility actions; Idea/Problem/Build/Help/Service use a primary action at the row edge. Build opens Details. Poll voting remains inside the poll card.
- Forms: Build uses title, multiline description, stacked project links, technologies/collaboration and existing tags/images. Service uses title, description, category and validated starting price.

## Verification

- `npx tsc --noEmit`: passed.
- `npx expo lint`: passed.
- `npm test`: 145 tests; 140 passed, 5 skipped, 0 failed. Existing source assertions were updated for the approved Help Needed/Post labels and category-specific source loading.
- No physical Android device, iOS device, web screenshot comparison, or two-account Supabase write test was performed. The five skipped tests include authenticated scenarios.
- No SQL migration, policy, authentication, SMTP or Expo native configuration change was made. A new development build is not required by the source changes alone.

## Live verification and approval still needed

The configured Supabase MCP tools were unavailable to this session; the previous read-only PostgREST schema request returned HTTP 401. A new read-only `posts?select=id&limit=1` request failed before an HTTP response with a PowerShell `NullReferenceException`. Deployed columns, grants, RLS, triggers, storage and engagement row limits were therefore not independently verified. An atomic poll plus post publish transaction would require a separately reviewed database change. Confirm it against the live schema before preparing or applying SQL.

The local tests inspect source behavior and contracts. Verify every creation, edit, save, vote, contact and delete path with authorized accounts on Android and web before describing the homepage as fully functional.
