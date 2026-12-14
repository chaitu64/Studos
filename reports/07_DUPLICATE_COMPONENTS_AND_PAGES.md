# Duplicate components, pages and data-access audit

## Architecture move update — 2026-12-14

Files moved into feature ownership are path migrations, not duplicate removal. **0 duplicate implementations and 0 of the earlier 53 Fallow clone groups are claimed as resolved.** The shared SwipeCardDeck remains a single implementation under `src/components/discovery/`.

| ID | Candidate overlap | Evidence and current ownership | Classification / disposition |
|---|---|---|---|
| AUD-0040 | `/teams/create` and `/teams/create-v2` | Current `teams/create.tsx` composes `V2TeammatesExperience`; `teams/create-v2.tsx` renders `<Redirect href="/teams/create" />`; Stack registers both routes. | Compatibility alias, not duplicate form. KEEP both paths for old deep links. |
| AUD-0041 | Legacy `src/app/explore` vs `/swipe` | `/explore` is a separate opportunity browser and `/swipe` is Connect discovery. Responsibilities differ, but Opportunities is intended to retire. | OBSOLETE FEATURE, active code; remove only via approved retirement sequence. |
| AUD-0042 | `src/services/shared/supabase.ts` and V2 read/repository wrappers | One apparent Supabase client is found; V2 read repository wraps `.schema('studos_v2')`; feature repositories provide separate domain methods. | KEEP; no duplicate client proven. |
| AUD-0043 | `ideasService` vs `v2IdeaHubRepository` | Both are imported by active context/profile/detail routes; V2 discovery and legacy idea detail/source dispatch coexist. | LEGACY V1 / MIXED; consolidate only after all content detail, comments, bookmarks and creation paths verified. |
| AUD-0044 | `studentServicesService` vs `v2StudentServicesRepository` | Top-level service is facade/source adapter and V2 implementation is repository. | Layered facade/repository, not proven duplicate; keep until legacy historical records are retired. |
| AUD-0045 | `studentDirectoryService`, `sharedContentService`, V2 profile directory | Multiple profile/search abstractions serve search, chat, and V2 talent contexts; different shapes/privacy/contracts. | MANUAL REVIEW; compare exact queries and consumer semantics before consolidation. |
| AUD-0046 | `postService`, `sharedContentService`, V2 feed/content repositories | Active home/post/profile/context paths use mixed APIs and source adapters. | MIXED duplicate-like access; migration blocked by feature parity and historical data. |
| AUD-0047 | `src/components/cards/SwipeCardDeck.tsx` plus feature card renderers | One reusable deck imported by Ideas/Services/Talent/Team discovery; feature-specific card renderers are expected. | KEEP; no second engine proven from current active graph. |
| AUD-0048 | Root and feature Toolkit screens/routes | `src/app/toolkit/*` route modules compose `src/features/toolkit/screens/*`; that is route-to-screen layering rather than duplicate UI. | KEEP. |
| AUD-0049 | `src/services/shared/storage/driveUrl.ts` and `driveUrl.mjs` + declaration | TS/MJS pairs coexist for shared/test compatibility; consumer and test imports must be checked before deleting either. | NEEDS MANUAL REVIEW; generated declarations/runtime imports matter. |
| AUD-0050 | `src/services/v2/services/*.mjs` + `.d.mts` pairs | Runtime validation/error/guard modules use JS runtime plus TypeScript declaration surface. | KEEP unless bundler/test resolution proves the pair redundant. |

No duplicate is designated SAFE REMOVE. Several pairs are intentional facade, screen composition, platform, or declaration/runtime arrangements. The report avoids counting same-domain names as duplicates without proving shared behavior and consumer overlap.

## Current duplicate-code scan

The current Fallow 3.58.0 report lists 53 textual clone groups, 125 instances and 1,248 duplicated lines across 177 analyzed files (3.77%). These are candidate clones, not proven semantic duplication or removable code. Repeated JSX branches, platform variants, validation and migration logic may be intentionally parallel.

| ID | Clone fingerprint | Locations |
|---|---|---|| AUD-0190 | `dup:781c45e6` | src/components/home/HomeFeedItem.tsx:176-180; src/components/home/HomeFeedItem.tsx:183-187; src/components/home/HomeFeedItem.tsx:191-195; src/components/home/HomeFeedItem.tsx:199-202 |
| AUD-0191 | `dup:cca821b9` | src/components/home/HomeFeedItem.tsx:183-188; src/components/home/HomeFeedItem.tsx:191-196; src/components/home/HomeFeedItem.tsx:199-203 |
| AUD-0192 | `dup:cb23335c` | src/types/v2Database.generated.ts:2399-2430; src/types/v2Database.generated.ts:2432-2463; src/types/v2Database.generated.ts:2464-2495 |
| AUD-0193 | `dup:f2ca159c` | src/types/v2Database.generated.ts:1516-1546; src/types/v2Database.generated.ts:1548-1578; src/types/v2Database.generated.ts:1579-1609 |
| AUD-0194 | `dup:72585ad9` | src/components/home/HomeFeedItem.tsx:183-190; src/components/home/HomeFeedItem.tsx:191-198 |
| AUD-0195 | `dup:6c0bb70e` | src/types/v2Database.generated.ts:1814-1837; src/types/v2Database.generated.ts:1839-1862; src/types/v2Database.generated.ts:1863-1886 |
| AUD-0196 | `dup:e4438dcd` | src/services/v2/collaboration/v2CollaborationRepository.ts:90-100; src/services/v2/collaboration/v2CollaborationRepository.ts:102-112 |
| AUD-0197 | `dup:e374e1fe` | src/types/v2Database.generated.ts:1635-1655; src/types/v2Database.generated.ts:1657-1677; src/types/v2Database.generated.ts:1678-1698 |
| AUD-0198 | `dup:517bda6f` | src/services/v2/toolkit/v2ToolkitRepository.ts:344-348; src/services/v2/toolkit/v2ToolkitRepository.ts:377-381 |
| AUD-0199 | `dup:ee28ef5a` | src/services/v2/collaboration/v2CollaborationRepository.ts:159-167; src/services/v2/collaboration/v2CollaborationRepository.ts:172-180 |
| AUD-0200 | `dup:1b3ffab5` | src/types/v2Database.generated.ts:1968-1985; src/types/v2Database.generated.ts:1987-2004; src/types/v2Database.generated.ts:2005-2022 |
| AUD-0201 | `dup:2783283d` | src/services/v2/profile/v2ProfileRepository.ts:37-42; src/services/v2/profile/v2ProfileRepository.ts:70-75; src/services/v2/toolkit/v2ToolkitRepository.ts:162-166 |
| AUD-0202 | `dup:1d9a139b` | src/types/v2Database.generated.ts:1145-1161; src/types/v2Database.generated.ts:1163-1179; src/types/v2Database.generated.ts:1180-1196 |
| AUD-0203 | `dup:d8256963` | src/context/AppContext.tsx:126-133; src/context/AppContext.tsx:140-147 |
| AUD-0204 | `dup:3303907c` | src/app/chat/[id].tsx:122-126; src/app/chat/[id].tsx:202-206 |
| AUD-0205 | `dup:09240799` | src/types/v2Database.generated.ts:1365-1381; src/types/v2Database.generated.ts:1383-1399; src/types/v2Database.generated.ts:1400-1416 |
| AUD-0206 | `dup:add91a96` | src/components/connect/V2TeammatesExperience.tsx:145-149; src/components/services/ServiceMarketplace.tsx:223-226 |
| AUD-0207 | `dup:cd0d2cbc` | src/types/v2Database.generated.ts:845-859; src/types/v2Database.generated.ts:861-875; src/types/v2Database.generated.ts:876-890 |
| AUD-0208 | `dup:7fa830b0` | src/types/v2Database.generated.ts:2076-2090; src/types/v2Database.generated.ts:2092-2106; src/types/v2Database.generated.ts:2107-2121 |
| AUD-0209 | `dup:415eee8c` | src/types/v2Database.generated.ts:474-488; src/types/v2Database.generated.ts:490-504; src/types/v2Database.generated.ts:505-519 |
| AUD-0210 | `dup:cc2f0f8d` | src/types/v2Database.generated.ts:2140-2154; src/types/v2Database.generated.ts:2156-2170; src/types/v2Database.generated.ts:2171-2185 |
| AUD-0211 | `dup:2ebb3ac0` | src/app/academic-library/index.tsx:160-165; src/app/academic-library/index.tsx:172-177 |
| AUD-0212 | `dup:88fce266` | src/services/v2/profile/v2ProfileRepository.ts:37-44; src/services/v2/toolkit/v2ToolkitRepository.ts:162-166 |
| AUD-0213 | `dup:9ce237e5` | src/services/v2/services/v2StudentServicesRepository.ts:397-403; src/services/v2/services/v2StudentServicesRepository.ts:419-425 |
| AUD-0214 | `dup:d40a8890` | src/app/(tabs)/index.tsx:355-361; src/app/community/[kind]/[id].tsx:207-213 |
| AUD-0215 | `dup:7871f0af` | src/app/(tabs)/profile.tsx:221-227; src/app/student/[type]/[id].tsx:72-75 |
| AUD-0216 | `dup:72744d8d` | src/services/v2/collaboration/v2CollaborationRepository.ts:296-302; src/services/v2/collaboration/v2CollaborationRepository.ts:306-312 |
| AUD-0217 | `dup:40a7bd31` | src/types/v2Database.generated.ts:295-309; src/types/v2Database.generated.ts:311-325; src/types/v2Database.generated.ts:326-340 |
| AUD-0218 | `dup:f550413f` | src/services/v2/content/v2ContentWriteRepository.ts:90-94; src/services/v2/content/v2ContentWriteRepository.ts:100-104; src/services/v2/content/v2ContentWriteRepository.ts:110-114 |
| AUD-0219 | `dup:269599f5` | src/types/v2Database.generated.ts:249-262; src/types/v2Database.generated.ts:264-277; src/types/v2Database.generated.ts:278-291 |
| AUD-0220 | `dup:d503c81c` | src/services/v2/services/v2StudentServicesRepository.ts:85-91; src/services/v2/services/v2StudentServicesRepository.ts:219-222 |
| AUD-0221 | `dup:0323fc4e` | src/app/opportunities/[id].tsx:62-66; src/app/opportunities/[id].tsx:74-78 |
| AUD-0222 | `dup:6cdc7aef` | src/features/toolkit/hooks/useV2Toolkit.ts:55-60; src/features/toolkit/hooks/useV2Toolkit.ts:137-142; src/features/toolkit/hooks/useV2Toolkit.ts:190-195 |
| AUD-0223 | `dup:0870cb9a` | src/app/ideahub/[id].tsx:367-369; src/app/ideahub/[id].tsx:382-387 |
| AUD-0224 | `dup:1b258b1b` | src/features/toolkit/screens/ToolkitDetailScreen.tsx:119-124; src/features/toolkit/screens/ToolkitDetailScreen.tsx:140-144 |
| AUD-0225 | `dup:b2361029` | src/services/studentDirectoryService.ts:151-155; src/services/studentDirectoryService.ts:198-199 |
| AUD-0226 | `dup:408f6bcc` | src/app/(tabs)/profile.tsx:350-355; src/app/academic-library/index.tsx:107-112 |
| AUD-0227 | `dup:5d1aa486` | src/services/v2/content/v2ContentWriteRepository.ts:90-94; src/services/v2/content/v2ContentWriteRepository.ts:110-114 |
| AUD-0228 | `dup:a28528d1` | src/services/v2/interactions/v2InteractionRepository.ts:143-147; src/services/v2/interactions/v2InteractionRepository.ts:151-155 |
| AUD-0229 | `dup:1a02633a` | src/app/poll/create.tsx:69-79; src/components/home/CommunityRecordComposer.tsx:105-115 |
| AUD-0230 | `dup:22d18400` | src/components/home/CommunityRecordComposer.tsx:300-307; src/components/home/CommunityRecordComposer.tsx:382-389 |
| AUD-0231 | `dup:9ec2ce2d` | src/services/v2/content/v2FeedRepository.ts:152-156; src/services/v2/content/v2FeedRepository.ts:162-166 |
| AUD-0232 | `dup:dd276f02` | src/services/v2/services/v2ServicePayload.d.mts:4-16; src/services/v2/services/v2StudentServicesRepository.ts:142-154 |
| AUD-0233 | `dup:66c9d7e1` | src/app/share-resource.tsx:174-178; src/app/share-resource.tsx:185-189 |
| AUD-0234 | `dup:1b3f87a0` | src/app/resource/[id].tsx:58-63; src/app/student/[type]/[id].tsx:66-71 |
| AUD-0235 | `dup:b17af9d4` | src/app/(tabs)/profile.tsx:410-417; src/app/(tabs)/profile.tsx:424-424 |
| AUD-0236 | `dup:15718d76` | src/app/search/index.tsx:112-118; src/app/search/index.tsx:248-254 |
| AUD-0237 | `dup:d20ecbd9` | src/components/academic/PdfViewer.native.tsx:5-11; src/components/academic/PdfViewer.web.tsx:5-11 |
| AUD-0238 | `dup:aae38b9c` | src/components/home/V2CommentThread.tsx:158-164; src/components/home/V2ProblemSolutions.tsx:51-57 |
| AUD-0239 | `dup:c86bb4cd` | src/app/(tabs)/profile.tsx:462-463; src/app/student/[type]/[id].tsx:245-249 |
| AUD-0240 | `dup:c23a9d78` | src/types/v2Database.generated.ts:2275-2293; src/types/v2Database.generated.ts:2294-2312 |
| AUD-0241 | `dup:18317da0` | src/features/toolkit/hooks/useV2Toolkit.ts:55-60; src/features/toolkit/hooks/useV2Toolkit.ts:190-195 |
| AUD-0242 | `dup:a4b38273` | src/components/connect/ConnectExperience.tsx:216-222; src/components/connect/ConnectExperience.tsx:225-228 |

## Cleanup execution update — 2026-12-14

No Fallow clone groups were refactored in this cleanup (**0 of 53 resolved**). The 53 groups / 1,248-line similarity estimate remains a manual review snapshot; no new Fallow count was generated. The retired Opportunities implementation was removed as a product feature, not counted as duplicate-code consolidation. The Open Roles handoff in `ConnectExperience` lost an unreachable legacy state branch while retaining the current V2 navigation. Intentional platform and repository boundaries remain untouched.
