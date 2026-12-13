# StudOS V2 Content Posting and Write Source Report

**Scope:** Static inspection of the current Expo source and local environment flag names/values. No authenticated runtime or database mutation tests were run.

## Executive answer

**New content posting is routed to `studos_v2` for the supported content types. The application as a whole is not exclusively V2, and not every write is currently available in every build.** Shared infrastructure still uses `public` where retained. Generic content writes are guarded to development builds; Toolkit writes are blocked. Service and academic-resource write approvals are currently `true` in the checkout, but successful database persistence and authorization have not been verified here.

The V2 content lifecycle uses the authenticated V2 repository and RPCs: `create_content`, optional `edit_content` for category assignment, metadata/attachment RPCs when supplied, then `publish_content`. It reloads V2 content after publishing. The active compatibility service `postService` is a V2 wrapper and rejects unsupported generic types; it does not write to V1 posts.

## Content creation routes

| User action | Current route | Database destination | Gate / caveat |
|---|---|---|---|
| Story, achievement, project | Home composer → `AppContext.addCommunityPost` / Home V2 branch → `V2ContentDraft` or `postService` → `studos_v2.create_content` and `publish_content` | V2 `contents` plus subtype details | Generic content gate requires `__DEV__` and at least one eligible V2 read flag. It is off in production builds; no V1 fallback is taken. Uploaded media is rejected without an approved V2 storage workflow. |
| Idea | Idea Hub submit or Home → `createStudentIdea` → `V2ContentDraft` | V2 `contents` + `idea_details` and related V2 metadata | Uses generic content gate. Roles/metadata have some unsupported edit paths; this is not evidence of full lifecycle support. |
| Poll | `/poll/create` → `V2ContentDraft` | V2 `contents` + `poll_details` + `poll_options` | Uses generic content gate. Poll creation is V2-only in the inspected route. |
| Problem / help request | Home community composer → V2 draft or `studentCommunityService` V2 adapter | V2 `contents` + subtype details | Uses generic content gate. No legacy fallback in the current adapter. |
| Team opening | Connect → `studentCommunityService.createTeamOpening` → V2 draft | V2 `contents` + `team_opening_details` | Uses generic content gate. This creates a V2 opening, not necessarily a formal `public.teams` team. |
| Student service | Connect Add Service → V2 service repository; Home service composer → V2 content draft | V2 `contents` + `service_details` | Dedicated service gate is currently `true`. Connect uses canonical category ID. The generic Home composer currently does not pass `categoryId` in its V2 branch; it places category text in tags, so that path can create V2 content without the expected category relationship. Service taxonomy availability is not runtime-verified. |
| Academic resource / PDF metadata | New submission at `/share-resource` → `v2AcademicResourceWriteRepository` | V2 `contents` + `resource_details`; external link metadata | Resource gate currently `true`. Direct student PDF upload is unavailable; the current form uses supported external links. Existing legacy-source edit routes do not write V2: legacy edit is blocked with an unavailable error. |
| Toolkit tool / review | Toolkit repository RPCs | Intended V2 `tools`, reviews, bookmarks | **Disabled:** `V2_TOOLKIT_DATABASE_WRITES_APPROVED=false`. |

## Current write authority

Source inspection found:

- Generic content writes (`story`, `achievement`, `project`, `idea`, `poll`, `problem`, `help_request`, `team_opening`) require `V2_MUTATION_RUNTIME_APPROVED`, `__DEV__`, and at least one of Home, Idea Hub, Swipe, or Academic Resources read flags. Therefore these writes are blocked in production builds even if the environment flags are set.
- The current `.env` has `EXPO_PUBLIC_V2_HOME_FEED=true`, `EXPO_PUBLIC_V2_ACADEMIC_RESOURCES=true`, `EXPO_PUBLIC_V2_PROFILE=true`, `EXPO_PUBLIC_V2_COLLABORATION=true`, `EXPO_PUBLIC_V2_INTERACTIONS=true`, and `EXPO_PUBLIC_V2_TOOLKIT=true`. `V2_IDEA_HUB` and `V2_SWIPE` were not present in the inspected environment and default false. This does not make the Toolkit write gate true.
- In the current source, `V2_MUTATION_RUNTIME_APPROVED`, `V2_SERVICE_DATABASE_WRITES_APPROVED`, `V2_ACADEMIC_RESOURCE_DATABASE_WRITES_APPROVED`, `V2_PROFILE_DATABASE_WRITES_APPROVED`, and `V2_NOTIFICATION_DATABASE_WRITES_APPROVED` are `true`.
- Interaction and collaboration writes also require development mode and their flags. They do not become production-enabled merely because environment values are true.
- No write gate was changed for this report.

These frontend gates do not establish live database permissions or RLS correctness.

## V1 and shared-public findings

- New generic post creation uses the V2 adapter. `postService.ts` re-exports `v2PostService`; supported creates use `V2ContentDraft`, and it contains no legacy `public.posts` insert.
- New service creation uses V2 only. The old service API is no longer an active create path in the current source.
- New academic resource submissions use V2 only. `createStudyResource()` now throws that V1 creation is disabled. Legacy V1 resource editing is also blocked; V2 subtype editing is currently unavailable.
- Formal teams still use retained shared/public team infrastructure where the app requires it. This is separate from V2 content posts and V2 team-opening content.
- Authentication, shared profile infrastructure, opportunities, messaging, and other retained public services may still use `public`; this report does not classify those as posts.
- Existing historical V1 records are not rewritten by these routes. A V2 read failure does not invoke an automatic V1 write fallback in the inspected content services.
- Formal team creation and applications are still active shared/public writes: `AppContext.createTeam` calls `sharedContentService.create('teams', ...)`, which inserts into the retained `public.teams` entity; team applications insert into `public.team_applications` and decisions call the public `respond_to_team_application_021` RPC. The V2 team repository is read-only and explicitly reports formal V2 team mutations as unavailable. Thus not every user-generated record is in `studos_v2`.

## Important limitations

1. The Connect category picker reads V2 service categories from the `student-services` root or the explicit `service-` namespace. The reviewed category seed is still a proposal; no authenticated category rows were available in the prior inspection. If the V2 directory has no matching rows, Connect service creation stops before calling `create_content`.
2. The Home service composer’s V2 branch omits `categoryId`, unlike Connect Add Service. It still targets V2, but category association is incomplete on that entry path.
3. V2 generic content writes are development-only. Production generic content creation is guarded and does not automatically use V1.
4. Toolkit submissions are hard-blocked.
5. Code inspection cannot prove that any write persisted, that another account is denied, or that database grants and RLS match the local export.

## Verification status

- Static source tracing: **completed for the creation routes listed above**.
- Authenticated content creation/persistence: **not run**.
- Database/RLS/authorization tests: **not run**.
- V1 duplicate-write check: source inspection found no active V1 insert for the new generic post path; legacy resource operations remain explicitly blocked or source-aware.
- Service category live-data check: unavailable from the unauthenticated REST request; it returned `401 / 42501 permission denied for schema studos_v2`.

## Verdict

If by “posts” you mean the supported feed content types, the inspected creation flows target V2 and have no automatic V1 write fallback. However, it is inaccurate to say “everything in StudOS writes to V2”: formal teams and team applications still write through retained public infrastructure; Toolkit writes are disabled; generic content writes are disabled in production builds; service category setup is unverified; and the Home service composer omits the category relationship. Actual V2 persistence has not been verified in this report.
