# StudOS V2 Architecture

**Updated:** 2026-12-14

This document describes the implemented feature-first organization. It records boundaries that remain in transition; it does not imply that repositories, global state, the database, or backend deployment were redesigned.

## 1. Product feature map

| Product area | Ownership | Main route(s) |
|---|---|---|
| Connect | `src/features/connect/` | `/(tabs)/swipe` |
| Home | `src/features/home/` | `/(tabs)/index` |
| Ideas | `src/features/ideas/` | `/ideahub/:id`, `/ideahub/submit` |
| Teams and Open Roles | `src/features/teams/` for team detail; Connect owns discovery | `/teams/:id`, `/team-opening/:id`, `/(tabs)/swipe` |
| Services | `src/features/services/` for service detail; Connect owns discovery and actions | `/service/:id`, `/(tabs)/swipe` |
| Study | `src/features/study/` | `/(tabs)/study`, `/academic-library`, `/resource/:id`, `/share-resource` |
| Toolkit | `src/features/toolkit/` | `/(tabs)/toolkit`, `/toolkit` |
| Profile | `src/features/profile/` | `/(tabs)/profile`, `/student/:type/:id` |
| Messaging | `src/features/messaging/` | `/(tabs)/chat`, `/chat/:id`, `/chat/room/:id` |
| Notifications | `src/features/notifications/` | `/notifications` |
| Search | `src/features/search/` | `/search` |
| Authentication | `src/features/auth/` | `/login`, `/signup`, `/onboarding` and recovery routes |

Home owns community feed and content detail. Ideas discovery is in Connect; idea detail and publishing screens are owned by Ideas. Toolkit is a primary tab. Opportunities/Unstop remains retired.

## 2. Frontend structure

```text
src/
├── app/                         # Expo Router routes, layouts, compatibility boundaries
│   ├── (tabs)/                  # Five thin tab routes
│   ├── academic-library/        # Catalog and PDF viewer route boundaries
│   ├── chat/                    # Messaging route boundaries
│   ├── community/               # Community detail route boundary
│   ├── ideahub/                 # Idea detail and submit route boundaries
│   ├── notifications/
│   ├── profile/
│   ├── resource/
│   ├── search/
│   ├── service/
│   ├── team-opening/
│   ├── teams/
│   ├── toolkit/
│   └── ...                      # Existing auth, post, poll, student, and chat routes
├── features/
│   ├── auth/{screens/}
│   ├── connect/{screens/,components/}
│   ├── home/{screens/,components/}
│   ├── ideas/{screens/,components/}
│   ├── messaging/{screens/,components/}
│   ├── notifications/{screens/}
│   ├── profile/{screens/}
│   ├── search/{screens/}
│   ├── services/{screens/}
│   ├── study/{screens/,components/}
│   ├── teams/{screens/}
│   └── toolkit/{screens/,components/,hooks/}
├── components/
│   ├── discovery/               # Shared SwipeCardDeck and DiscoverySwipeCard
│   ├── ui/                      # Reusable controls
│   ├── navigation/              # Shared navigation UI
│   └── ...                      # Other shared or transitional components
├── context/                     # AuthContext and transitional AppContext
├── services/
│   ├── shared/                  # One Supabase client and shared integrations
│   └── v2/                      # Existing V2 repositories, adapters, contracts, flags
├── hooks/
├── types/                       # Shared and generated database contracts
├── constants/                   # Existing theme tokens
├── data/
├── navigation/
└── utils/
```

Only populated ownership folders are present. Existing theme tokens remain in `src/constants/`; no duplicate token system was introduced.

## 3. Navigation structure

The bottom tabs are registered in this exact order:

1. Connect — `/(tabs)/swipe`
2. Home — `/(tabs)/index`
3. Toolkit — `/(tabs)/toolkit`
4. Study — `/(tabs)/study`
5. Profile — `/(tabs)/profile`

The tabs show consistent Material Community icons and text labels with the existing dark palette and restrained red active color. Tab items have a 44-point minimum width and 48-point minimum height. React Navigation’s safe-area inset handling remains enabled.

`src/app/(tabs)/_layout.tsx` sets the group’s initial route to `swipe`. The auth provider still replaces the authenticated entry with `/(tabs)`; Expo Router can still resolve a specific deep link as the requested route.

`/(tabs)/toolkit` is a thin wrapper around the existing `ToolkitScreen`. `/toolkit` is retained as a redirect to that tab destination. No second Toolkit screen, repository, or query state was introduced.

## 4. Route and feature ownership

Routes keep their original names and dynamic parameters. The migrated route modules now delegate to feature screens; route paths remain the public navigation contract. Authentication guards, route parameter parsing, and existing navigation calls stay with the screen or auth provider that already owns them.

Feature components remain local to their feature. Truly shared controls stay under `components/ui`; the shared swipe frame is under `components/discovery`. A component is not made global just because its markup resembles another component.

## 5. Supabase data-access architecture

There remains one Supabase client at `src/services/shared/supabase.ts`. Feature screens continue using the existing services and V2 repositories; this migration did not change query behavior, RPC contracts, write-authority checks, visibility rules, or RLS expectations.

The existing `src/services/v2/` layer stays in place. Its domain repositories are already consumed across multiple features, and many files had pre-existing working-tree changes. Moving them in this pass would create a large path-only diff over active user work without reducing coupling. Current ownership mapping:

| Domain owner | Existing data/service paths |
|---|---|
| Home | `services/postService.ts`, `services/v2/content/`, `services/v2/interactions/` |
| Ideas | `services/ideasService.ts`, `services/v2/discovery/v2IdeaHubRepository.ts`, `services/v2/collaboration/` |
| Teams / Connect | `services/v2/teams/`, `services/v2/content/v2TeamOpeningRepository.ts`, `services/v2/collaboration/` |
| Services | `services/studentServicesService.ts`, `services/v2/services/` |
| Study | `services/resourceApi.ts`, `services/v2/academic/`, `services/shared/academic/` |
| Toolkit | `services/v2/toolkit/` |
| Profile | `services/shared/profiles/`, `services/v2/profile/` |
| Messaging | `services/shared/messaging/` |
| Notifications | `services/shared/notifications/` |

`src/types/v2Database.generated.ts` remains the shared generated contract. Its generation provenance and deployed-schema parity were not revalidated here. No schema, migration, or production data was changed.

## 6. State management

`AuthContext` remains responsible for the authenticated session and profile lifecycle. Feature screens own local filters, pagination, transient forms, and interaction state. `AppContext` still holds several feature datasets and actions because its consumers have not all migrated; replacing it in this structural pass would risk duplicate requests, stale data, or behavior changes. No state-management package was added.

Moving feature data queries out of `AppContext` is a future incremental task. Any such change should preserve request single-flight behavior, owner scoping, and saved-content invalidation.

## 7. Backend responsibilities

The existing Python entry points were deliberately kept stable:

```text
backend/
├── academic_library/
│   ├── import_academic_pdfs.py
│   └── test_import_academic_pdfs.py
├── index_study_resources.py
├── resource_service.py
├── server.py
├── requirements.txt
└── test_index_study_resources.py
```

The Python server provides the current resource API; the academic library importer and study-resource indexing remain Python responsibilities. Supabase Auth, PostgreSQL, RLS, RPC, Storage, and Realtime remain the primary application backend. This pass did not introduce a new server, alter endpoint contracts, move entry points, apply SQL, or deploy anything.

## 8. Migration summary

- Moved 45 existing screen/component modules into feature or shared ownership folders. One moved component was already untracked user work; its content was carried forward.
- Added or replaced 26 thin route wrappers while preserving the original route names.
- Rebased imports to the existing `@/*` source alias where possible.
- Kept shared UI primitives, V2 repositories, generated database types, Python entry points, migrations, and query behavior intact.
- No duplicate implementation was removed as part of these moves; **0 duplicate groups** are claimed as resolved.
- No application screen was deleted. `/explore` remains a redirect; `/opportunities/:id` remains an unavailable-feature compatibility route.

The working tree already contained extensive user modifications and deletions, including database and test files. Those were preserved. A whole-worktree modified-file count cannot be attributed to this architecture change without conflating those pre-existing edits.

## 9. Compatibility paths

- `/toolkit` redirects to `/(tabs)/toolkit`.
- `/explore` redirects to Home and does not restore Opportunities.
- `/opportunities/:id` displays an unavailable-feature message for old links.
- `/teams/create-v2` and existing resource, auth callback, messaging, notification, and detail paths retain their established route files.

## 10. Validation

- `npx.cmd tsc --noEmit` — PASS.
- `npm.cmd run lint` — PASS, zero warnings and errors.
- `npx.cmd expo-doctor` — PASS, 20/20 checks.
- `npx.cmd expo export --platform web` — PASS; Expo Router discovered and bundled the route tree, including Toolkit compatibility routing.
- `git diff --check` — PASS before final documentation changes; rerun after documentation edits.
- Backend tests are recorded in `STUDOS_CLEANUP_STATUS.md` after this architecture pass.

Authenticated login, signup, notification delivery, and native-device navigation were not interactively tested. A successful build is not a substitute for those flows.

## 11. Known limitations and next steps

- Feature repositories remain under `services/v2/` and `services/shared/`; move them only in focused ownership batches after reviewing all consumers and pre-existing edits.
- `AppContext` still owns cross-feature datasets; migrate one feature at a time with duplicate-request and cache-invalidation checks.
- `src/app/onboarding.tsx` and `src/app/settings/index.tsx` now delegate to feature screens, but other supporting routes may still contain small route-specific logic.
- The generated database type source and deployed-schema parity remain open questions.
- No performance gains are claimed; no before/after measurements were collected.
- No native or authenticated UI runtime session was available for end-to-end verification.
