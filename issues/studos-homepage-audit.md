# STUDOS homepage and community content audit

**Status:** Audit only. No application code, database schema, policies, or records were changed for this audit.  
**Evidence:** Current working-tree source on 2026-12-08. The working tree already contains many unrelated uncommitted changes, so this report describes the files as inspected, not a deployed release.  
**Limits:** The seven referenced homepage screenshots were not attached to this conversation and are not present in the repository (`docs/screenshots` contains only welcome, signup and login images). Supabase MCP tools were not exposed in this session. A read-only PostgREST OpenAPI request to the configured project returned HTTP 401. Consequently, deployed columns, constraints, RLS policies, grants, triggers, row contents, rendering on devices, and persistence were **not** verified. Migration descriptions below are repository evidence only. The screenshot symptoms in the request are labelled *reported*, not independently observed.

## Architecture and content lifecycle

| User flow | Current source path | Persistence path | Detail / related surface |
| --- | --- | --- | --- |
| Home feed and category bar | `src/app/(tabs)/index.tsx` → `src/components/home/HomeFeedItem.tsx` | Parallel reads from `getIdeas`, `studentCommunityService.problems/helpRequests`, `postService.feed`, `studentServicesService.list` | Category filters are client-side over loaded pages. |
| Header | `src/components/navigation/Header.tsx` | `AppContext` unread counts | Search, Messages, Notifications routes. |
| Create menu | `src/app/(tabs)/index.tsx` | Routes to forms below | Seven options: Post, Idea, Problem, Build, Help Request, Service, Poll. PDF remains in Study Hub. |
| Post and Build | `src/components/modals/PostComposerModal.tsx` → `AppContext.addCommunityPost` | `postService.create` → `posts`; image upload through `postMediaService` | `src/app/post/[id].tsx`; Builds are `posts.post_type = project`. |
| Idea | `src/app/ideahub/submit.tsx` | `ideasService.createStudentIdea` → `ideas` | `src/app/ideahub/[id].tsx`, Idea Hub. The generic composer has an Idea branch but Home routes to the dedicated form. |
| Problem and Help Needed | `src/components/home/CommunityRecordComposer.tsx` | `studentCommunityService.createProblem/createHelpRequest` → `problems` / `help_requests` | `src/app/community/[kind]/[id].tsx`. |
| Service | `PostComposerModal` (Home); `ConnectExperience.tsx` (Connect) | `studentServicesService.create` → `services` | `src/app/service/[id].tsx`; two distinct creation UIs. |
| Poll | `src/app/poll/create.tsx` → `pollService.create` | `create_community_poll` RPC → `polls` and `poll_options`, then `postService.create` → `posts` with `metadata.pollId` | `CommunityPollCard.tsx` uses `get_community_poll`; votes in `poll_votes`; detail is `/post/[id]`. |
| Saved and profile | `src/app/saved.tsx`; `src/app/(tabs)/profile.tsx`; `studentDirectoryService.ts` | Separate save tables and author-scoped reads | Saved and Contributions are distinct. |
| Global search | `src/app/search/index.tsx` | Mix of `AppContext` cached content and independent community reads | Local filtering of loaded rows. |
| Notifications | `Header.tsx`, `notificationService.ts` | `notifications` | Generic notification type mapping and `target_path`; content-specific event generation needs live verification. |

`posts.author_id`, `posts.user_id`, `ideas.author_id`, `problems.author_id`, `help_requests.author_id`, `services.provider_id` and `polls.author_id` are treated by current services as **Auth UUIDs**. Public names and avatars are joined through `profiles.auth_user_id`; `profiles.id` remains independent. This is source-confirmed; foreign keys must be checked against the deployed schema before changing mappings.

## Findings and recommendations

Priority: **P0** blocks a core action or can misreport persisted data; **P1** materially affects use or correctness; **P2** visual/consistency; **P3** optional. “Confirmed” means confirmed in source, not on a device or live database.

| ID | Priority | Area | Finding and evidence | Why it matters / recommendation | Verification |
| --- | --- | --- | --- | --- | --- |
| H01 | P0 | Build/Post description | `Input.tsx` sets default `TextInput` color and `flex: 1` in `style`, then spreads `...rest` **after** it. `PostComposerModal.tsx` supplies `style={{ minHeight: 90, textAlignVertical: 'top' }}`, replacing those defaults. | This explains the reported dark/invisible text and narrow inner field across all composer types using this description input; caller styles should merge with base input styles. Check web focus outline and autofill separately on a rendered build. | Source-confirmed root cause; screenshot symptom user-reported. |
| H02 | P0 | Post delete | `post/[id].tsx` calls `postService.remove(post.id)` then `deleteCommunityPost(post.id)`; `AppContext.deleteCommunityPost` calls `postService.remove` again. | The first deletion can succeed while the second reports failure. Remove the duplicate service call in an approved fix and verify downstream feed/profile invalidation. | Source-confirmed. |
| H03 | P0 | Poll publish | `pollService.create` creates a poll/options through an RPC, then creates a separate post. On post failure it attempts to delete the poll. A post insert may have succeeded while post mapping failed, so cleanup could leave a post pointing to a deleted poll. | Treat poll and feed-post creation atomically in a reviewed server transaction or prove idempotent reconciliation. Do not apply a migration without live schema review. | Source-confirmed transaction boundary; failure outcome untested. |
| H04 | P1 | Post publish feedback | `postService.create` inserts a row, then `mapRows` fetches profiles, engagement and signed media. A mapping error rejects the entire creation promise after the insert. | User may see “Unable to publish” for content that exists, then retry. Separate committed-write confirmation from secondary decoration and reconcile by saved ID. | Source-confirmed path; live frequency unknown. |
| H05 | P1 | Feed visibility | `studentCommunityService.problems/helpRequests` reads rows with `status` but does not filter it; `postService.feed` reads posts without a status/visibility filter. | Feed eligibility currently depends on deployed RLS and table defaults. Verify actual policies and values so drafts, removed, or private rows cannot leak. | Source-confirmed query; live security effect unverified. |
| H06 | P1 | Feed pagination | `index.tsx` loads 20 rows from **each** of five sources on every page and filters categories afterward. Changing to Polls still loads ideas, problems, help and services. | Extra queries and rows slow initial and category loads; global chronological pagination is only approximate across per-table pages. Use source-aware loading and a stable cursor/unified read layer after schema review. | Source-confirmed. |
| H07 | P1 | Feed error state | When a source fails after a previous successful load, `loadPage` leaves its older rows in state. The partial error appears in the footer, while visible content can be stale. | Show which source failed and distinguish retained content from fresh results; make Retry source-specific. | Source-confirmed. |
| H08 | P1 | Engagement counts | `postService.mapRows` fetches all matching likes/comments for a post page and counts in JS, without explicit pagination or server aggregates. | PostgREST row limits can undercount popular posts and make feed reads expensive. Verify live limits and use count aggregation/RPC if needed. | Source-confirmed query; actual truncation unverified. |
| H09 | P1 | Service data | Home service submission converts free-text pricing to the first number, then appends availability, skills, links and pricing text to `description`. `studentServicesService` reads only `title`, `description`, `category`, `price_from`, `is_active` and returns empty `skills`/`availability`. | Structured values cannot be edited or filtered reliably; a phrase containing a number may become a misleading price. Align form with the actual live service schema before altering storage. | Source-confirmed mapping. |
| H10 | P1 | Build actions | `HomeFeedItem` labels the Build action “View project” but routes it through `onOpen` to the post detail, even when a live demo link exists. | Label implies direct project link. Either say “Details” or link to a validated project URL, retaining detail access. | Source-confirmed. |
| H11 | P1 | Help action | Home “Offer help” always calls `chatService.createRequest`. For an existing conversation or pending request, contact status may reject the duplicate rather than opening the existing flow. | Resolve contact status first, then open the conversation or pending-request state. | Source-confirmed flow; live RPC behavior requires test. |
| H12 | P1 | Saved categories | `saved.tsx` has no Polls filter. Saved poll posts fall into “Posts”; separately saved problems and help requests are not loaded from their save tables, while the card actions allow saving them. | A successful Save can fail to appear under Saved. Add the existing bookmark sources and align category mapping after live policy verification. | Source-confirmed. |
| H13 | P1 | Cross-screen search | `search/index.tsx` filters cached `AppContext` posts and loaded category records locally. Its initial loaded ranges may not include a newly published or older item; service results route to Connect search rather than service detail. | Search can disagree with Home and details. Use bounded server search and direct content routes. | Source-confirmed. |
| H14 | P1 | Profile contributions | `studentDirectoryService` requests the first 100 authored posts and first 100 services; problems/help author reads also cap at 100. | Older contributions can disappear from profile even while their details exist. Add pagination with clear loading states. | Source-confirmed. |
| H15 | P1 | Form keyboard/layout | `PostComposerModal` and `CommunityRecordComposer` are long modal sheets. The former uses `KeyboardAvoidingView` only on iOS; the latter has no keyboard avoidance. Submit sits at the end of a scroll view. | Android keyboard may obscure input or submit on small phones. Verify on a development build, then use safe-area-aware keyboard behavior and an accessible submit footer or dedicated screen for long forms. | Source-confirmed structure; device effect unverified. |
| H16 | P1 | Form validation | Generic composer validates title/content and service category, but Build GitHub/demo URL fields are not validated there. Service price is parsed leniently. Roles and tags are free-text with no duplicate normalization. | Invalid links and ambiguous price can persist in `posts.metadata` or service text. Validate category-specific fields before writes. | Source-confirmed. |
| H17 | P1 | Edit coverage | `post/[id].tsx` owner editor updates only title/content; Build metadata (GitHub/demo/technologies/roles), tags, links and images entered at create time are not editable there. Poll options also lack an edit path in the inspected poll route. | Users cannot correct important saved fields. Use category-specific owner editors consistent with the create forms. | Source-confirmed. |
| H18 | P1 | Idea create paths | Home Create → Idea opens dedicated `ideahub/submit.tsx`, while `PostComposerModal` still contains an Idea mode with different fields/default roles. | Two code paths invite inconsistent validation and mapping if reused elsewhere. Keep one canonical idea form; verify all callers before removal. | Source-confirmed. |
| H19 | P1 | Poll card loading | Every poll card invokes `get_community_poll` individually; until loaded, `CommunityPollCard` returns `null`, and an error is just text. | Multiple polls create N+1 requests and a visually blank voting area. Batch poll summary reads or show a compact per-card loading/retry state. | Source-confirmed. |
| H20 | P2 | Action rows | `HomeFeedItem` puts all actions in one left-aligned wrapping row (`justifyContent` absent), with category-specific primary actions mixed in. | The row has an uneven right edge and can wrap unpredictably. Use one configurable action-row component with an engagement group and optional right-side primary action, while retaining valid category actions. | Source-confirmed; screenshot layout not independently seen. |
| H21 | P2 | Author metadata | Card author line combines college, branch and relative timestamp in one truncated line. Services also use a prejoined `branchYear` string. Avatar has an extra outlined wrapper around the avatar. | Long academic text can hide time and create inconsistent density. Use a short institution name, keep time visible, and avoid duplicate avatar borders. | Source-confirmed styles; exact visual effect unverified. |
| H22 | P2 | Names and fallbacks | Profile joins use names from `profiles`, but missing/failed joins can produce “STUDOS member” or generic role “Student”; `postService` falls back to an empty profile map. | Show a neutral missing-name state and a retry/error for join failures; never present a fabricated personal name. | Source-confirmed fallback behavior. |
| H23 | P2 | Create terminology | Home menu says Build and Poll; persisted post types remain `project` and `poll`; poll screen says “survey or poll” and “Publish survey”; generic composer says “Create Community Post”. | Keep persisted values, but use one set of user-facing labels: Post, Idea, Problem, Build, Help Needed, Service, Poll. Current category selection could preselect the corresponding form. | Source-confirmed. |
| H24 | P2 | Form density | Generic composer always shows generic Skills, Links, Tags, and image picker, including categories where the backend rejects or embeds those values differently. Two-column Build URLs remain side by side at phone widths. | Show only relevant fields, stack URLs on narrow screens, and keep required labels short. | Source-confirmed layout. |
| H25 | P2 | Loading screen | Home uses a centered spinner and text on an otherwise empty list during first load. Detail routes have separate loading designs. | Keep a small stable feed skeleton/header or informative state and ensure errors are not mistaken for no content. The “nearly blank” screenshot remains unverified. | Source-confirmed initial state; screenshot user-reported. |
| H26 | P2 | Category semantics | `postFilter` classifies `question` posts as Help Needed when skills/roles/tags contain certain strings, otherwise Problems. | Identical stored post types can land in different tabs based on mutable metadata. Audit legacy rows and define an explicit classification rule. Do not rename DB values in this audit. | Source-confirmed. |
| H27 | P2 | Share action | Post Share sends title and body via OS share sheet, with no stable STUDOS detail link. Build lacks the same Share action. | Recipients cannot reliably return to the exact post. Use a validated deep link when share behavior is approved. | Source-confirmed. |
| H28 | P2 | Touch targets | Feed action buttons have `minHeight: 40` and horizontal padding 8; labels can wrap or become crowded with four actions. | Target roughly 44–48 logical pixels and allow responsive two-row behavior on narrow devices. | Source-confirmed style; runtime measurement needed. |
| H29 | P3 | Visual consistency | `HomeFeedItem` uses theme tokens, while `saved.tsx` still hardcodes many colors. `CommunityPollCard` has its own action and card styles. | Consolidate shared tokens and spacing after functional fixes. | Source-confirmed. |

## Action inventory and recommended text wireframes

All listed actions are present only when the associated callback/availability gate is provided. Counts are from service queries or RPCs; no live count accuracy was verified.

| Type | Current handlers and persistence | Recommended compact row |
| --- | --- | --- |
| Post | Like → `post_likes`; Comment → `/post/[id]` and `post_comments`; Save → `saved_posts`; Share → native share sheet (no DB write). Like/Save reflect active state and busy key. | `[Like] [Comment] [Save] [Share]` distributed if space permits. |
| Idea | Spark → `idea_sparks`; Discuss → idea detail/`idea_comments`; Save → `idea_saves` when available; Collaborate → detail/`idea_requests`. | `[Spark] [Discuss] [Save]      [Collaborate]` |
| Problem | Upvote → `problem_votes`; Discuss/Suggest → problem detail with suggestion composer/`problem_suggestions`; Save → `problem_saves`. | `[Upvote] [Discuss] [Save]     [Suggest]` |
| Build (`posts.project`) | Like/Discuss/Save use post interactions; View project currently opens post detail. | `[Like] [Discuss] [Save]      [Details or verified project link]` |
| Help Needed | Discuss opens detail; Save → `help_request_saves`; Offer help → direct chat request RPC. | `[Discuss] [Save]            [Offer help]` |
| Service | Save → `service_saves`; Contact → Messages route; Details → service route; owner sees Manage → edit/delete. | Visitor: `[Save] [Details]       [Contact]`; owner: `[Save] [Details]       [Manage]` |
| Poll (`posts.poll`) | Like/Comment/Save use post interactions; `CommunityPollCard` reads `get_community_poll` and inserts into `poll_votes`. | `[Like] [Comment] [Save]`; options stay in the poll body. |

**Layout comparison:** A (all left) is simple but leaves uneven whitespace; B (equal distribution) suits Post/Poll but can crowd labels on small phones; C (engagement left, one primary action right) best distinguishes Collaborate, Suggest, Offer help, Contact and Build destination. Use C where a real primary action exists, B for Post/Poll, and permit wrapping rather than shrinking touch targets. Do not add buttons for symmetry.

## Frontend-to-database field mapping (source evidence only)

Types and constraints marked `?` need a complete live catalog export. `C/E/R/F/D` mean create, edit, read, feed and detail support in the inspected source. “R/F/D” is about code paths, not verified live rows.

| Content | Frontend field | Table.column / storage | Type from source or migration | Required | C/E/R/F/D | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Post/Build | Type | `posts.post_type` (`story`, `project`, `poll` etc.) | text or constrained text? | system | ✓/partial/✓/✓/✓ | Correct storage; user-facing labels differ. |
| Post/Build | Title | `posts.title` | text | post create yes | ✓/✓/✓/✓/✓ | Story title auto-derived from body when omitted. |
| Post/Build | Description | `posts.content` | text | yes | ✓/✓/✓/✓/✓ | Shared input styling defect H01. |
| Post/Build | Tags | `posts.tags` | text[] | no | ✓/—/✓/✓/partial | Create-only in owner detail editor. |
| Post/Build | Images | `posts.image_urls`; Storage | text[] + object paths | no | ✓/—/✓/✓/✓ | Upload precedes insert; cleanup on insert failure needs audit. |
| Post/Build | General links | `posts.links` | text[] | no | ✓/—/✓/✓/✓ | URL validation only for generic links; edit unavailable. |
| Build | GitHub / demo | `posts.metadata.githubUrl/demoUrl` | jsonb keys | no | ✓/—/✓/✓/✓ | Links displayed; “View project” points to detail. |
| Build | Technologies / roles | `posts.metadata.technologies/rolesNeeded` | jsonb arrays | no | ✓/—/✓/partial/partial | Edit and full display incomplete. |
| Post/Build | Author and timestamps | `posts.author_id`, `user_id`, `created_at`, `updated_at` | Auth UUID, timestamptz? | system | ✓/system/✓/✓/✓ | Name resolved via `profiles.auth_user_id`; live FK/default unverified. |
| Idea | Title/description | `ideas.title/description` | text | yes | ✓/✓/✓/✓/✓ | Dedicated form is canonical Home route. |
| Idea | Problem / solution / audience | `ideas.problem_statement/proposed_solution/target_audience` | text | no | ✓/✓/✓/partial/✓ | Generic composer omits audience. |
| Idea | Category/type/stage | `ideas.category/idea_type/stage` | text / enum? | varies | ✓/✓/✓/partial/✓ | Defaults used in service; verify actual checks. |
| Idea | Tags/skills/roles | `ideas.tags/skills_needed/roles_needed` | text[] | no | ✓/✓/✓/partial/✓ | Two forms expose different subsets/defaults. |
| Idea | GitHub/YouTube/links | `ideas.github_url/youtube_url/links` | text, text, text[] | no | ✓/✓/✓/partial/✓ | Validate cross-form consistency. |
| Idea | Collaboration | `ideas.collaboration_open`; `idea_requests` | boolean; request rows | no | ✓/✓/✓/✓/✓ | Request action gated by state. |
| Problem | Title/description/category | `problems.title/description/category` | text | yes | ✓/✓/✓/✓/✓ | Form length checks; live check constraints unverified. |
| Problem | Context/expected solution | `problems.context/expected_solution` | text | no | ✓/✓/✓/partial/✓ | Optional. |
| Problem | Tags/attachments | `problems.tags/attachments` | text[] | no | ✓/✓/✓/✓/✓ | HTTPS link validation in form. |
| Problem | Status/author/timestamps | `problems.status/author_id/created_at/updated_at` | text?, Auth UUID, timestamptz? | system | ✓/system/✓/partial/✓ | Home does not explicitly filter status. |
| Help Needed | Title/description/category | `help_requests.title/description/category` | text | yes | ✓/✓/✓/✓/✓ | Separate table, not a post. |
| Help Needed | Skills/help type/attachments | `help_requests.skills_needed/help_type/attachments` | text[], text, text[] | help type yes | ✓/✓/✓/partial/✓ | Free-text skills; required type chips. |
| Help Needed | Status/author/timestamps | `help_requests.status/author_id/created_at/updated_at` | text?, Auth UUID, timestamptz? | system | ✓/system/✓/partial/✓ | Home does not explicitly filter status. |
| Service | Title/description/category | `services.title/description/category` | text | yes | ✓/✓/✓/✓/✓ | Home and Connect forms differ. |
| Service | Starting price | `services.price_from` | numeric? | no | ✓/✓/✓/✓/✓ | Home parses arbitrary pricing text into a number. |
| Service | Availability/skills/links | Currently concatenated into `services.description` by Home | text blob | no | ✓/partial/✓ as prose/partial/✓ | No dedicated structured persistence in inspected service query. |
| Service | Provider/active/time | `services.provider_id/is_active/created_at` | Auth UUID, boolean, timestamptz? | system | ✓/✓/✓/✓/✓ | Feed queries `is_active=true`. |
| Poll | Question/description/link/close | `polls.title/description/external_url/closes_at` | text, text, text, timestamptz | title yes | RPC/—/✓/via post/✓ | Poll form uses “survey” wording. |
| Poll | Options/ordering | `poll_options.option_text/position` | text/smallint | 2–8 for native poll | RPC/—/✓/✓/✓ | Generated option IDs; no owner edit UI. |
| Poll | Feed representation | `posts.post_type='poll'`, `posts.metadata.pollId` | text/jsonb | system | ✓/post title-body only/✓/✓/✓ | Separate transaction from poll RPC. |
| Poll | Vote | `poll_votes.poll_id/option_id/user_id` | UUID | user action | ✓/—/✓/✓/✓ | One vote/user by repository migration PK; live constraint unverified. |
| All | Likes/sparks/upvotes | `post_likes`, `idea_sparks`, `problem_votes` | Auth-owned join rows | user action | ✓/toggle/✓/✓/✓ | Counts from reads/RPC, not hardcoded. |
| All | Comments/suggestions | `post_comments`, `idea_comments`, `problem_suggestions` | Auth-owned rows | user action | ✓/varies/✓/counts/✓ | Problem Discuss and Suggest share detail discussion. |
| All | Bookmarks | `saved_posts`, `idea_saves`, `problem_saves`, `help_request_saves`, `service_saves` | Auth-owned join rows | user action | ✓/toggle/✓/partial/partial | Saved screen omits problem/help save tables. |

PDF sharing uses `study_resources` in Study Hub and is intentionally absent from the Home Create menu and Home feed. It should remain a separate audit item if PDF functionality is reviewed. Database-generated IDs, timestamps, search documents and ownership columns should stay out of editable forms.

## Database inventory still required

The repository references `posts`, `ideas`, `problems`, `help_requests`, `services`, `polls`, `poll_options`, `poll_votes`, `post_likes`, `post_comments`, `saved_posts`, `idea_sparks`, `idea_comments`, `idea_saves`, `idea_requests`, `idea_collaborators`, `problem_votes`, `problem_saves`, `problem_suggestions`, `help_request_saves`, `service_saves`, `profiles`, `notifications`, and Storage bucket `studos-media`. Migration `017_community_publishing.sql` describes poll tables/RPCs, added content columns, RLS and grants; migrations `008`, `025`, and `027` describe engagement/bookmark additions. Earlier migrations contain legacy/demo relations, but their current live existence is **not** established.

Before approving database-dependent fixes, export the live catalog for those relations: columns with types/nullability/defaults; PK/FK/unique/check constraints; RLS enabled/forced flags; all applicable policies and grants; functions/triggers; storage policies; and row counts by `post_type`/status. Compare it with the repository migrations and `src/types/database.ts`, whose `RelationShape` is currently `any` and does not enforce column mappings. No schema or security conclusion should be drawn from migrations alone.

## Design direction and implementation order for review

1. **Correctness first:** H01–H04. Confirm actual text rendering, eliminate duplicate delete, make poll publication/reconciliation safe, and separate confirmed inserts from follow-up mapping errors.
2. **Data rules:** live schema/policy audit, then H05–H09 and H12–H14. Verify content visibility, ownership, bookmarks, counts and cross-screen consistency with two authorized accounts.
3. **Forms:** H15–H18 and H24. Keep fields relevant to each category and preserve drafts on failure.
4. **Feed UX:** H10–H11, H19–H29. Use theme tokens, compact card anatomy, visible time, responsive category bar and action rows.
5. **Verification:** Android small/large screens, web, keyboard, screen readers, create/edit/delete, all eight filters, feed/profile/search/saved synchronization, poll voting, RLS denial, and app restart. No such device or live two-account tests were run during this read-only audit.

**No implementation is approved by this document.**
