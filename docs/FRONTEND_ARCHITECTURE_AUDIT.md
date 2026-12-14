# StudOS frontend architecture audit

Audit date: 2026-12-14
Branch: `cleanup/v2-only-codebase`
Runtime: Expo SDK 58, React Native, React Native Web, Expo Router, TypeScript,
Supabase

## Executive summary

The frontend has a working V2 data-access layer, but the presentation layer is
not yet feature-based. Expo Router screens currently own large amounts of
business logic, loading/error state, and service composition. The existing V2
repositories are grouped by domain under `src/services/v2`, while shared
components, compatibility services, context state, and route screens remain
organized by historical evolution rather than feature ownership.

The safe migration strategy is incremental:

1. Keep `src/app/` as thin route entry points.
2. Move feature-specific screen components and hooks into `src/features/<domain>`.
3. Move genuinely cross-feature UI into `src/shared/components`.
4. Keep Supabase client/auth/storage under `src/lib/supabase` only after imports
   are migrated; do not create duplicate clients.
5. Keep V2 repositories authoritative for verified V2 domains.
6. Retain legacy compatibility only at explicit historical-record boundaries or
   where the V2 contract is not verified.

The codebase is not ready for a mass delete. Several route paths still import
legacy-compatible services, and `AppContext` still exposes team/post/idea
operations used by active screens. The audit therefore identifies deletion
candidates but does not delete functional V1 compatibility during this audit.

## Repository scope

The analyzer found 312 repository files, including 191 TypeScript files, 92
TSX files, 39 SQL files, and 12 JavaScript module files. The `src/` tree has 97
`.ts`, 92 `.tsx`, 6 `.mjs`, and 6 `.d.mts`/`.mts` files.

Largest frontend files, indicating likely extraction targets:

| File | Approx. size | Architectural concern |
|---|---:|---|
| `src/components/connect/ConnectExperience.tsx` | 77 KB | Combines service discovery UI, V2 teammate composition, loading, filters, and navigation. |
| `src/app/(tabs)/profile.tsx` | 67 KB | Owns profile loading, saved content aggregation, V2 pagination, rendering, and mutations. |
| `src/app/community/[kind]/[id].tsx` | 61 KB | Owns detail loading, comments, solutions, interactions, and route-specific UI. |
| `src/app/ideahub/[id].tsx` | 46 KB | Mixes legacy idea detail and V2-compatible presentation/interaction behavior. |
| `src/app/(tabs)/index.tsx` | 46 KB | Mixes V2 feed and legacy feed orchestration, composer, actions, and rendering. |
| `src/app/ideahub/submit.tsx` | 45 KB | Form state, validation, draft payload mapping, V2 write path, and legacy fallback. |
| `src/app/post/[id].tsx` | 42 KB | Detail screen, editing, comments, reaction/save behavior, and direct service calls. |
| `src/components/home/CommunityRecordComposer.tsx` | 39 KB | Multi-kind community form and feature-specific validation. |
| `src/app/search/index.tsx` | 38 KB | Search orchestration across students, services, content, chat rooms, and opportunities. |
| `src/app/student/[type]/[id].tsx` | 37 KB | Public profile sections, pagination, activity rendering, and interactions. |

## Route map

`src/app/` remains the Expo Router boundary and should retain these paths and
deep links. Each route should eventually contain only params, auth guards,
feature hook invocation, and screen composition.

### Root/auth routes

| Route | Current responsibility | Target feature |
|---|---|---|
| `_layout.tsx` | Root providers, auth lifecycle, navigation guards | `providers/`, auth feature boundary |
| `index.tsx` | Welcome/entry screen | `features/auth` |
| `login.tsx` | Login UI and auth submission | `features/auth` |
| `signup.tsx` | Signup UI and auth submission | `features/auth` |
| `onboarding.tsx` | Onboarding form and profile write | `features/auth` + `features/profile` |
| `auth-callback.tsx` | OAuth/deep-link callback | `features/auth` |
| `forgot-password.tsx` | Password recovery request | `features/auth` |
| `reset-password.tsx` | Recovery-session password update | `features/auth` |
| `verify-email.tsx` | Verification/resend behavior | `features/auth` |
| `messages.tsx` | Global inbox route, including old deep-link compatibility | `features/chat` |

### Tab routes

| Route | Current responsibility | Target feature |
|---|---|---|
| `(tabs)/_layout.tsx` | Tab navigation | route-only |
| `(tabs)/index.tsx` | Home feed, composer, feed actions, V1/V2 selection | `features/home` |
| `(tabs)/explore.tsx` | Explore/discovery UI and service composition | `features/explore` |
| `(tabs)/chat.tsx` | Chat list and room navigation | `features/chat` |
| `(tabs)/profile.tsx` | Auth profile, portfolio, saved content, pagination | `features/profile` |
| `(tabs)/study.tsx` | Study hub entry | `features/academic` |
| `(tabs)/swipe.tsx` | Swipe discovery and V2 swipe repository | `features/swipe` |

### Feature/detail routes

| Route group | Routes | Target feature |
|---|---|---|
| Academic | `academic-library/index.tsx`, `[id].tsx`, `viewer/[id].tsx` | `features/academic` |
| Chat | `chat/[id].tsx`, `chat/room/[id].tsx`, `chat-rooms/index.tsx` | `features/chat` |
| Community | `community/[kind]/[id].tsx`, `post/[id].tsx`, `poll/create.tsx` | `features/home` or `features/explore`, with shared content detail components |
| Idea Hub | `ideahub/[id].tsx`, `ideahub/submit.tsx` | `features/idea-hub` |
| Notifications | `notifications/index.tsx` | `features/notifications` |
| Opportunities | `opportunities/[id].tsx` | `features/explore` |
| Profile | `profile/add-work.tsx`, `student/[type]/[id].tsx` | `features/profile` |
| Resources | `resource/[id].tsx`, `share-resource.tsx` | `features/academic` |
| Search | `search/index.tsx` | `features/explore` with cross-feature search contracts |
| Services | `service/[id].tsx` | `features/services` |
| Settings | `settings/index.tsx` | `features/auth`/`features/profile` |
| Teams/connect | `teams/index.tsx`, `teams/[id].tsx`, `teams/create.tsx`, `team-opening/[id].tsx` | `features/teams` and `features/connect` |
| Toolkit | `toolkit/index.tsx`, `[id].tsx`, `saved.tsx`, `submit.tsx` | `features/toolkit` |
| V2 content | `v2-content/[id].tsx` | shared V2 content detail route; target `features/home`/`features/idea-hub` detail composition |

## Existing component map

### Shared or reusable component candidates

These are currently in `src/components` and are used across multiple routes or
are generic primitives:

- `ui/`: `Avatar`, `Badge`, `Button`, `Card`, `Chip`, `EmptyState`, `Input`,
  `SearchField`, `ServiceCategoryPicker`, `Skeleton`, `SuggestedChips`, and
  `VisibilitySelector`.
- `navigation/Header.tsx`.
- `auth/AuthScreen.tsx`.
- `feedback/ReportIssueModal.tsx`.
- `cards/OpportunityCard.tsx`, `TeamCard.tsx`, and `DiscoverySwipeCard.tsx`.
- Academic cross-platform viewer primitives and searchable selectors.
- Poll date fields and post composer utilities where platform behavior is
  intentionally shared.

These should move to `src/shared/components` only after import updates. Moving
them without an import pass would create a large, low-value diff.

### Feature component candidates

| Current location | Target feature |
|---|---|
| `components/home/*` | `features/home/components` |
| `components/connect/*` | `features/connect/components` |
| `components/collaboration/*` | `features/connect` or `features/teams` based on consumer |
| `components/chat/*`, `components/messaging/*` | `features/chat/components` |
| `components/toolkit/*` | `features/toolkit/components` |
| `components/academic/*` | `features/academic/components` |
| `components/poll/*` | `features/home/components` if only community feed uses it |
| `components/modals/PostComposerModal.tsx` | `features/home/components` |
| `components/opportunities/*` | `features/explore/components` |

`ConnectExperience.tsx` and `V2TeammatesExperience.tsx` are separate active
experiences, not duplicate components. They should be colocated under Connect,
with the services subexperience and teammate subexperience split into smaller
components during a later migration.

## Hooks, context, and state

### Current hooks

`src/hooks/v2/` contains `useV2Collaboration`, `useV2Interactions`, `useV2Team`,
and `useV2Toolkit`. These are feature hooks and are candidates for relocation to
their respective feature folders while preserving the hook APIs.

### Current providers/context

- `AuthContext.tsx` is genuinely global: Supabase session, auth lifecycle, and
  authenticated identity.
- `AppContext.tsx` is too broad. It owns students, services, ideas, teams,
  posts, conversations, opportunities, notifications, profile updates, and
  many mutation handlers. It should be reduced to app-wide session/cache
  concerns and feature hooks should own feature state.
- `authLifecycle.ts` is a small auth domain utility and should move with auth or
  remain under providers if it is only used by `AuthContext`.

The main state smell is not the existence of context; it is that `AppContext`
acts as a global feature service and duplicates repository/service orchestration.
Migration must be incremental so screens do not lose existing cache behavior.

## Services and repositories

### V2 services — authoritative feature data access

`src/services/v2/` is already the strongest part of the architecture:

| Domain | Current files |
|---|---|
| Core | `v2ReadRepository`, `v2FeatureFlags`, `v2WriteAuthority`, `v2Diagnostics` |
| Academic | V2 resource adapter, payload modules, repositories/read-write paths |
| Collaboration | Adapter, flags, repository |
| Connect | `v2ConnectRepository` |
| Content | Community adapter, feed adapter/repository, post service, write repository, team-opening repository |
| Discovery | Idea Hub repository, Swipe repository, idea bookmark adapter |
| Interactions | Interaction/problem adapters and repositories |
| Profile | Profile directory/repository |
| Services | Student-services adapter/repository, category/payload/submission modules |
| Teams | Team repository |
| Toolkit | Adapter, flags, mutation contract, repository |

These should remain one authoritative V2 path per verified domain. The target
feature directories may re-export them temporarily rather than duplicating
repository implementations.

### Shared services

`src/services/shared/` contains infrastructure that should not be deleted as V1:

- `supabase.ts`: one configured Supabase client and configuration checks.
- `auth/*`: OAuth callback and auth service.
- `messaging/*`, `notifications/*`: cross-route messaging and notification
  infrastructure.
- `storage/*`: Drive URL normalization and post media/storage.
- `profiles/*`: profile media, GitHub repositories, profile service, identity.
- `opportunities/*`: Unstop integration and opportunity normalization.
- `academic/academicPdfService.ts`: academic PDF cross-feature operations.
- `events/*`, `institutions/*`, and shared data utilities.

### Compatibility services requiring migration or retention

The following root services still have active callers or compatibility roles:

- `AppContext.tsx` calls `ideasService`, `studentCommunityService`,
  `postService`, and `sharedContentService`.
- `studentDirectoryService.ts` combines V2 profile reads with older content
  sections and public team identity reads.
- `resourceApi.ts` retains explicit historical-resource source handling while
  V2 resource creation is enforced.
- `ideasService.ts` is still used by legacy Idea Hub details and fallback
  context paths.
- `sharedContentService.ts` performs public-schema team/opportunity/chat
  operations used by active routes.

These are deletion candidates only after their active callers are migrated and
historical route behavior is either intentionally removed or mapped to V2.

## Direct Supabase access in UI/routes

The following UI/context files contain direct Supabase access or client-level
database operations and should be migrated behind repositories/services:

- `src/app/(tabs)/explore.tsx`
- `src/app/chat/room/[id].tsx`
- `src/app/chat-rooms/index.tsx`
- `src/app/ideahub/[id].tsx`
- `src/app/opportunities/[id].tsx`
- `src/app/search/index.tsx`
- `src/app/service/[id].tsx`
- `src/app/team-opening/[id].tsx`
- `src/components/chat/ChatPush.tsx`
- `src/components/messaging/InboxComponents.tsx`
- `src/context/AppContext.tsx`
- `src/context/AuthContext.tsx`

Not every `supabase` import in this list is a violation: auth and storage
infrastructure may be required. The refactor should distinguish direct table/RPC
queries from calls to the shared client for auth/session/storage.

## Dependency and cycle findings

The current import graph has a layering risk:

```text
routes -> AppContext -> root compatibility services
routes -> V2 repositories/hooks
components -> feature services and V2 hooks
shared services -> Supabase client
studentDirectoryService -> V2 repositories + root compatibility services
```

The most important cycle risk is feature code depending on `AppContext` while
`AppContext` imports feature services and shared content services. The first
refactor should introduce feature hooks without making repositories import
contexts or components.

A static import-cycle tool is not configured in the repository. Before adding a
dependency, enforce this rule manually: repositories may import `lib`/shared
Supabase and types; hooks may import repositories; components may import hooks
and shared UI; routes may import feature screens; providers may not import
feature screens.

## V1/V2 boundary audit

V1 references remain in these active boundaries:

- `ConnectExperience.tsx` has a legacy service discovery branch and V2
  teammate experience.
- Home/profile/resource/service screens preserve `source: 'legacy'` for
  historical records.
- `ideahub/[id].tsx` explicitly loads legacy ideas for old route IDs.
- `AppContext` still owns legacy-compatible posts, ideas, teams, and public
  content methods.
- `studentDirectoryService` resets V2-owned sections but still gathers other
  sections through compatibility services.
- `v2InteractionAdapter` intentionally rejects legacy IDs and delegates those
  records to existing services.

The prior V2 cleanup changed V2 reads to default on, but that is not proof that
all false branches are unreachable. V1 deletion should follow a feature matrix
with verified route coverage, repository coverage, and tests.

## Design-system audit

The project already has a usable token source in `src/constants/theme.ts` and
`src/constants/detailTheme.ts`, plus shared primitives under `components/ui`.
There is no reason to introduce a new styling system. The refactor should:

- keep colors, typography, spacing, card, input, modal, skeleton, and empty/error
  primitives in one shared location;
- preserve platform-specific `.native` and `.web` components;
- add accessibility labels/states when extracting components, without changing
  visual behavior;
- avoid copying inline colors and button styles into new feature components.

## Proposed target organization

The requested target is appropriate, with one implementation constraint: move
files only when a consumer map exists. During migration, compatibility re-export
modules may be used to avoid changing every route at once.

```text
src/
├── app/                         Expo Router route shells only
├── features/
│   ├── academic/                Academic library, Study Hub, PDF viewer
│   ├── auth/                    Auth and onboarding
│   ├── chat/                    Inbox, rooms, direct chat, push
│   ├── connect/                 Availability, roles, invitations
│   ├── explore/                Search, opportunities, discovery
│   ├── home/                   Feed, composer, post/community detail
│   ├── idea-hub/               Ideas and idea detail/submit
│   ├── notifications/          Notifications
│   ├── profile/                Own/public profiles and portfolio
│   ├── services/               Student services
│   ├── swipe/                 Swipe discovery
│   ├── teams/                 Teams and team openings
│   └── toolkit/               Toolkit, saves, submissions, offers
├── shared/
│   ├── components/            UI primitives and cross-feature components
│   ├── constants/             Theme/detail tokens
│   ├── hooks/                 Cross-feature hooks only
│   └── utils/                 Cross-feature pure helpers
├── lib/
│   ├── api/                  External API clients and shared request helpers
│   └── supabase/             Client/configuration and generated DB contract
├── providers/                 Auth/app providers
└── types/                     Shared app and database types
```

Existing `src/services/v2` should first be treated as the V2 data layer for
features. A later move to `features/*/data` is optional; duplicating repositories
under both locations is not.

## Migration order

1. Create the architecture audit and feature ownership map. **Done.**
2. Migrate shared UI/constants/utils with compatibility exports. **Next.**
3. Migrate one low-risk feature, Toolkit, because it already has V2 hooks and
   repositories and limited route surface.
4. Migrate Notifications and Academic routes.
5. Migrate Connect/Teams, preserving the V2 invitation/recruitment contract.
6. Migrate Home and Community composer/detail paths.
7. Migrate Idea Hub/Swipe and Profile.
8. Reduce `AppContext` after feature hooks own their state.
9. Delete only V1 files whose import graph is empty and whose route behavior is
   covered by V2 tests.

## Initial deletion candidates

No active V1 source file is approved for deletion from this audit alone. The
only safe removals are already obsolete/generated artifacts documented in the
previous cleanup report. The following source candidates require migration
first:

- legacy branch code in Home and Connect;
- legacy Idea Hub detail/submit fallbacks;
- `postService`, `ideasService`, `studentCommunityService`, and
  `sharedContentService` portions used by AppContext;
- old profile/project rendering in the profile tab;
- `source: 'legacy'` type fields after historical route handling is retired.

## Risks and acceptance criteria

- Route URLs and deep links must remain unchanged.
- Auth callback and password reset must remain unchanged.
- Supabase RPC names and argument objects must remain unchanged.
- No repository may import React components or contexts.
- TypeScript, ESLint, existing tests, Expo Doctor, and web export must pass
  after every feature migration.
- V1 removal requires a passing import scan showing no runtime callers, plus
  feature-specific tests and a manual route verification.
- No production database or remote Git operation is part of this refactor.
