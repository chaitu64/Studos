# STUDOS Project Technical Documentation Input

> Generated from repository and connected Supabase catalog inspection on 2026-12-24. This is an evidence-based input document for the official project documentation. Statements marked **Implemented**, **Partial**, **Deprecated/legacy**, or **Recommendation** are intentional. No secret values are included.

## Documentation scope and evidence

This document is based on:

- The checked-in TypeScript/React Native source under `src/`.
- The optional Python/FastAPI service under `backend/`.
- Expo and npm configuration (`package.json`, `app.json`, `tsconfig.json`, `eslint.config.js`).
- Checked-in SQL under `supabase/migrations/` and the generated database contract `src/types/v2Database.generated.ts`.
- A read-only catalog inspection of the connected Supabase project, including tables, columns, routines, and migration history.

The repository also contains `STUDOS_DOCUMENTATION.md`, which provides useful operational context. Where that file differs from source or live catalog evidence, the source/catalog evidence is treated as authoritative. The document does not infer product policy, market size, revenue, deployment provider, or user research findings that are not represented in the repository.

---

## 1. Project Overview

### 1.1 Project name and purpose

The project is **StuDos/STUDOS**, an Expo SDK 58 / React Native student community application. Its implemented product surface combines:

- Student identity and profiles.
- A community feed with posts, comments, reactions, bookmarks, reports, and notifications.
- Study resources and the VVIT/academic library workflow.
- Ideas and collaboration discovery.
- Teams and team openings.
- Student services and opportunities.
- A toolkit/AI-tool directory with bookmarks, helpful votes, submissions, offers, reviews, and reporting.
- Direct messaging, chat rooms, message requests, message actions, and notifications.
- Portfolio, experience, GitHub analytics, and profile records.
- A Study Hub for privately shared resources, tasks, progress, messages, and approval-based member invitations.

The mobile/web client entry point is `expo-router/entry` from `package.json`. The optional server entry point is `backend/server.py`, which starts the FastAPI application in `backend/app/main.py`.

### 1.2 Problem statement

The implemented product addresses a fragmented student workflow: students need one place to present their identity, find peers, discover opportunities, exchange study resources, collaborate on ideas and teams, communicate, and track profile/portfolio information. The repository demonstrates this problem framing through the number of feature modules and the navigation labels, but it does **not** contain a formal research report, interview transcripts, survey results, or quantified problem validation. Therefore, the following is a product interpretation of the implementation, not a verified research conclusion.

### 1.3 Target users

**Implemented target audience:** students and student collaborators. Evidence includes onboarding fields for college, branch, degree, study year, graduation year, skills, interests, and “open to teams”; student-facing labels throughout `src/features/`; and the academic resource schema in `studos_v2.resource_details`.

**Explicitly evidenced user groups:**

- Students creating profiles and portfolios.
- Students sharing or consuming academic resources.
- Students looking for teammates, collaborators, services, or opportunities.
- Students communicating through direct and room chat.
- Students using tools relevant to academic or project work.

Institution administrators, moderators, recruiters, and paid customers are represented by some backend/database structures, but the repository does not establish a complete administrator product or commercial customer role.

### 1.4 Proposed solution

STUDOS uses a single authenticated student workspace with tab navigation for Connect, Home, Toolkit, Study, and Profile. Feature screens call domain services/repositories that use Supabase directly for most application data and a FastAPI backend for selected profile, portfolio, experience, GitHub, and legacy academic-resource operations. Database-side RLS and RPCs enforce ownership and membership boundaries.

### 1.5 Core functionalities verified in source

| Area | Evidence | Status |
|---|---|---|
| Authentication | `src/services/shared/auth/authService.ts`, `src/context/AuthContext.tsx`, `src/features/auth/screens/AuthScreen.tsx` | Implemented: email/password, verification callbacks, password reset, Google OAuth flow |
| Onboarding/profile | `src/features/auth/screens/OnboardingScreen.tsx`, `src/services/shared/profiles/profileService.ts` | Implemented, with cloud profile persistence through the V2 layer |
| Main navigation | `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx` | Implemented |
| Community/home | `src/features/home/`, `src/services/postService.ts`, `src/services/v2/content/` | Implemented for the covered content types |
| Ideas | `src/features/ideas/`, `src/services/ideasService.ts`, `src/services/v2/discovery/` | Implemented |
| Connect/team discovery | `src/features/connect/`, `src/features/teams/`, `src/services/v2/teams/` | Implemented with some separate legacy/V2 paths |
| Study resources | `src/features/study/`, `src/services/v2/academic/`, `src/services/resourceApi.ts` | Implemented; filters include branch/degree field, year, semester, subject/category depending on screen |
| Study Hub | `src/features/study/screens/StudyHubScreen.tsx`, `src/services/studyHubService.ts`, migrations `20261224010000` and `20261224020000` | Implemented in current source; includes approval-based invitations and Chat Hub option |
| Messaging | `src/features/messaging/`, `src/services/shared/messaging/chatService.ts` | Implemented for direct conversations, message requests, actions, room chat, and inbox filters |
| Toolkit | `src/features/toolkit/`, `src/services/v2/toolkit/` | Implemented |
| Portfolio | `src/features/profile/components/PortfolioTab.tsx`, `src/features/profile/services/portfolioApi.ts`, FastAPI portfolio module | Implemented; details/projects use backend API paths |
| Experience records | `src/features/profile/components/ExperienceTab.tsx`, `src/features/profile/services/experienceApi.ts`, FastAPI experience module | Partial/configuration-dependent: persistence is guarded by backend `EXPERIENCE_PERSISTENCE_ENABLED` |
| GitHub analytics | `src/features/profile/services/githubAnalyticsApi.ts`, `backend/app/modules/github/` | Implemented with feature flags and caching; write/publication behavior is configuration-dependent |
| Notifications | `src/features/notifications/`, `src/services/shared/notifications/notificationService.ts` | Implemented for available notification rows and realtime refresh |

### 1.6 Unique value proposition

The codebase’s differentiator is the combination of student identity, study resources, peer discovery, collaboration, messaging, and portfolio evidence in one app. This is an implementation-based value proposition; no external market validation or competitive analysis is present in the repository.

### 1.7 Current development status

The repository is an active, feature-rich development application rather than a minimal prototype. It has a working Expo application, a substantial Supabase V2 schema, an optional FastAPI service, database migrations, generated TypeScript database types, backend tests, and lint/type validation. It also contains legacy migration/documentation material, feature flags, compatibility code, and several areas requiring further end-to-end testing. There is no evidence in the repository of a production release process, app-store release artifact, automated frontend test suite, or a formal CI/CD pipeline.

---

## 2. Product Development

### 2.1 How the problem was identified

No formal discovery artifacts were found that prove how the problem was identified. The repository contains product/design material in `docs/superpowers/specs/2026-12-18-modern-interactive-ui-design.md`, issue/report features, and prior repair reports, but not user interviews or a documented requirements discovery process. The safe conclusion is:

- **Verified:** product requirements have been iteratively encoded in screens, services, migrations, and repair reports.
- **Not verified:** the original research method, sample size, personas, prioritization framework, or acceptance criteria used by product owners.

### 2.2 Evidenced user requirements and use cases

The following use cases are represented by actual screen/service/database code:

1. A student signs up or signs in and completes an academic identity profile.
2. A student browses, filters, opens, saves, reports, or shares a study resource.
3. A student searches peers and sends/receives direct-message requests.
4. A student creates or edits community content and interacts with posts.
5. A student creates or joins teams and responds to team applications/invitations.
6. A student discovers ideas, tools, services, or opportunities.
7. A student maintains experience, portfolio, GitHub, education, skills, and links.
8. A student creates a private Study Hub, invites another student, waits for approval, and collaborates after acceptance.
9. A student receives notifications and opens the relevant target route.
10. A student reports an issue, change request, content, message, or other supported object.

### 2.3 Product planning and feature selection

The source shows additive migrations and feature-specific modules rather than one monolithic feature branch. Examples include the V2 migration history, `src/services/v2/` domain repositories, feature folders under `src/features/`, and the design specification under `docs/superpowers/specs/`. The repository does not include a product backlog, roadmap tracker, prioritization scores, or release notes sufficient to claim a formal planning methodology.

### 2.4 Representative user journeys

#### Authentication and onboarding

1. User opens `/login` or `/signup` through routes under `src/app/`.
2. `AuthScreen` validates email/password format locally.
3. `authService` calls Supabase Auth.
4. Supabase Auth callbacks are processed by `AuthContext`/`authService` and `src/app/auth-callback.tsx`.
5. The root router in `src/app/_layout.tsx` redirects the user to onboarding or the authenticated tab layout according to session/profile state.
6. `OnboardingScreen` collects student identity and calls profile services.

#### Study resource journey

1. User opens the Study tab (`src/app/(tabs)/study.tsx`).
2. `AcademicLibraryScreen` reads academic data through `v2AcademicResourceRepository` and the resource adapter.
3. The user filters by available academic fields such as branch/degree, year, semester, subject, or category.
4. A resource card opens the detail route; the detail screen can save/report/open external links depending on the resource.
5. Share flow uses `ShareResourceScreen` and academic resource write repository validation.

#### Study Hub invitation journey

1. Hub owner opens `src/app/study-hub.tsx` → `StudyHubScreen` → People.
2. The owner selects a student and `studyHubService.inviteMember()` calls `studos_v2.create_study_hub_join_request`.
3. The recipient loads Study Hub and sees pending rows from `study_hub_join_requests`.
4. Accept calls `respond_study_hub_join_request`, which updates the request and inserts a membership inside the database function.
5. The screen redirects to `/(tabs)/chat` with a `hub` parameter.
6. `InboxScreen` selects the new Hub filter; the Hub panel provides an action to reopen the relevant Study Hub.

### 2.5 Application modules

| Module | Main source location | Main responsibility |
|---|---|---|
| Auth | `src/features/auth/`, `src/context/AuthContext.tsx` | Sign-in, sign-up, OAuth, callbacks, reset, onboarding |
| Home/community | `src/features/home/`, `src/services/postService.ts` | Feed, content detail, comments, reactions, reports, collaboration hooks |
| Connect | `src/features/connect/` | Student discovery, team matching, open-to-teams experiences |
| Ideas | `src/features/ideas/`, `src/services/ideasService.ts` | Idea discovery, details, sparks/bookmarks/comments |
| Study | `src/features/study/` | Academic library, resources, PDF/external resource access, Study Hub |
| Messaging | `src/features/messaging/`, `src/services/shared/messaging/` | Direct inbox, conversations, room chat, requests, message actions |
| Toolkit | `src/features/toolkit/`, `src/services/v2/toolkit/` | Tool directory, details, reviews, helpful votes, bookmarks, offers, submissions |
| Profile | `src/features/profile/` | Profile, records, connections, portfolio, experience, GitHub, settings |
| Teams | `src/features/teams/`, `src/services/v2/teams/` | Team listings, openings, team detail, applications/invitations |
| Notifications | `src/features/notifications/` | Notification list/read state and target navigation |
| Backend API | `backend/app/` | Authenticated profile/portfolio/experience/GitHub API and legacy resource API |

### 2.6 Frontend architecture

The frontend uses file-based Expo Router route boundaries in `src/app/` and feature-owned UI under `src/features/`. Shared components live under `src/components/`; cross-feature data access lives under `src/services/`; global state is exposed through `AuthContext` and `AppContext`. The V2 data access layer separates reads (`v2ReadRepository`) from controlled writes (`v2WriteAuthority` and domain write repositories).

### 2.7 Navigation and screen structure

The main authenticated tabs are defined in `src/app/(tabs)/_layout.tsx`. The source and README identify the order as Connect → Home → Toolkit → Study → Profile. Thin route wrappers under `src/app/(tabs)/` render feature screens.

Important route groups include:

```text
src/app/
├── (tabs)/                  authenticated tab routes
│   ├── index.tsx            Home-compatible tab route
│   ├── explore.tsx          Connect/explore-compatible route
│   ├── toolkit.tsx
│   ├── study.tsx
│   ├── profile.tsx
│   ├── chat.tsx
│   └── swipe.tsx
├── login.tsx, signup.tsx, onboarding.tsx
├── auth-callback.tsx, forgot-password.tsx, reset-password.tsx
├── academic-library/        catalog, detail, viewer
├── chat/, chat-rooms/, messages.tsx
├── community/, post/, ideahub/
├── profile/                 work, connections, follow requests, records
├── resource/, share-resource.tsx, study-hub.tsx
├── teams/, team-opening/, opportunities/
├── toolkit/                 directory, detail, saved, submit, discounts
└── settings/, notifications/, search/
```

### 2.8 UI/UX implementation

The visual system is implemented in `src/constants/theme.ts` and `src/constants/detailTheme.ts`. Reusable UI primitives include `src/components/ui/Button.tsx`, `Card.tsx`, `Input.tsx`, `Badge.tsx`, `Chip.tsx`, `EmptyState.tsx`, `Skeleton.tsx`, `Avatar.tsx`, and `SearchField.tsx`. Motion primitives are in `src/components/motion/MotionPrimitives.tsx`. Screens use React Native primitives, Expo icons, safe areas, modals, scroll views, and responsive web/native variants where required.

### 2.9 Authentication and onboarding workflow

Supabase Auth is the identity provider. `authService.ts` uses `signInWithPassword`, `signUp`, `signInWithOAuth`, `exchangeCodeForSession`, `verifyOtp`, `setSession`, `resetPasswordForEmail`, `updateUser`, and `resend`. `AuthContext.tsx` manages session changes and callback processing. The auth database trigger/migration history initializes profile records; the client does not treat the login action as the place to perform unrelated profile writes.

Google OAuth on native uses `expo-linking` to open the system browser. The callback uses the `studos://auth-callback` scheme configured in `app.json`, while Supabase/Google provider configuration must be separately configured outside the repository.

---

## 3. Technology Stack

| Technology | Version/evidence | Purpose in STUDOS |
|---|---|---|
| Expo | `~58.1.5` in `package.json` | App runtime, native build integration, web development |
| React | `19.3.0` | Component model and hooks |
| React Native | `0.88.2` | Cross-platform UI |
| TypeScript | `~6.0.3` | Application and service typing |
| Expo Router | `~58.1.2`, package entry `expo-router/entry` | File-based navigation and deep links |
| Supabase JS | `^2.118.0` | Auth, PostgREST/database access, storage/realtime integrations |
| Supabase/PostgreSQL | Live project catalog; schema `studos_v2` | Persistent data, RLS, RPC business logic, relational constraints |
| FastAPI | `backend/requirements.txt` | Optional Python API for selected profile/portfolio/experience/GitHub and legacy academic endpoints |
| Pydantic | `backend/requirements.txt` and backend schemas | Request/response validation |
| httpx | backend requirements/source | GitHub and Supabase HTTP integrations |
| Uvicorn | `backend/server.py`/requirements | ASGI development server |
| AsyncStorage | `@react-native-async-storage/async-storage` | Supabase native session persistence and local app persistence where used |
| Expo Notifications | `expo-notifications` | Push/notification configuration and client handling |
| Expo Image Picker/Document Picker | dependencies and app plugin | Profile/media/document selection |
| React Native WebView | `14.0.1` | Academic PDF viewer/native web content path |
| React Native Reanimated | `4.7.1` | Motion/animation primitives |
| ESLint | `eslint`, Expo config | Linting; `npm run lint` |
| npm | `package-lock.json` | Dependency installation and scripts |
| Git | `.git` metadata | Version control; no verified branch/release convention is documented |
| Android Gradle project | `android/` | Native Android build configuration |

### 3.1 Programming languages

- TypeScript/TSX: primary frontend, routing, services, and types.
- Python: FastAPI backend, import/index utilities, backend tests, and worker.
- SQL: Supabase migrations, policies, functions, indexes, and triggers.
- Kotlin/Gradle/XML: generated/native Android project files under `android/`.

### 3.2 State management

There is no Redux/Zustand store in the inspected source. Global application state is held by React Context:

- `src/context/AuthContext.tsx`: session, authentication lifecycle, auth configuration/errors.
- `src/context/AppContext.tsx`: loaded profile, students, services, ideas, teams, posts, conversations, notifications, loading/errors, and mutation methods.

Feature screens also use local `useState`, `useEffect`, `useCallback`, refs, and service calls. Some V2 interaction state uses the custom store-like implementation in `src/hooks/v2/useV2Interactions.ts`.

### 3.3 APIs and integrations

- Supabase Auth/PostgREST/storage/realtime through `src/services/shared/supabase.ts` and V2 repositories.
- FastAPI API under `/api/v1` for profile identity, portfolio, experience, and GitHub analytics.
- Legacy academic resource API under `/api/resources` for local/processed PDF resources.
- GitHub API through the backend GitHub client/service; a token is optional backend-only configuration.
- Google OAuth through Supabase Auth and the Google provider; no Google API service key is present in the app source.
- Expo notification services and push worker code under `backend/chat_push_worker.py`.

### 3.4 Hosting and deployment

The repository proves local Expo, Android native, web, Uvicorn/FastAPI, and Supabase deployment paths. It does not prove a production hosting provider, app-store distribution, EAS build profile, CI/CD pipeline, or production URL. Those are documented as deployment questions rather than facts.

---

## 4. Source Code Architecture

### 4.1 Repository structure

```text
.
├── src/                       Expo/React Native application
│   ├── app/                   Expo Router route files
│   ├── components/            reusable UI and domain components
│   ├── constants/             theme/detail styling constants
│   ├── context/               AuthContext and AppContext
│   ├── data/                  academic/profile static option data
│   ├── features/              feature screens/components/hooks/services
│   ├── hooks/                 reusable hooks, including V2 interaction hooks
│   ├── navigation/            safe back and resource-reader navigation
│   ├── services/              domain services and repositories
│   ├── types/                 app and generated database types
│   └── utils/                 formatting, validation, alerts, search, etc.
├── backend/                  optional FastAPI service and import utilities
│   ├── app/                  application, API, modules, integrations, core
│   ├── academic_library/     PDF/catalog import utilities and reports
│   ├── tests/                backend tests
│   └── *.py                  server, worker, legacy resource/index utilities
├── supabase/migrations/      checked-in SQL migrations
├── android/                  native Android project generated/configured for Expo
├── assets/                   application/platform images
├── docs/                     design/specification material
├── package.json              frontend dependencies/scripts/entry
├── app.json                  Expo identity, scheme, plugins, platform settings
├── tsconfig.json             TypeScript/path alias configuration
├── .env.example              frontend environment-name template
└── backend/.env.example      backend environment-name template
```

### 4.2 Entry points

| Entry point | Responsibility |
|---|---|
| `package.json` → `expo-router/entry` | Expo Router bootstrap |
| `src/app/_layout.tsx` | Root stack, providers, auth guards, route-level setup |
| `src/app/(tabs)/_layout.tsx` | Authenticated tab navigation |
| `backend/server.py` | Starts the optional Uvicorn/FastAPI server |
| `backend/app/main.py` | Creates FastAPI app, middleware, routers, services, and lifecycle resources |
| `supabase/migrations/*.sql` | Database schema/security/functions deployment inputs |

### 4.3 Important frontend files

| File | Responsibility |
|---|---|
| `src/context/AuthContext.tsx` | Session subscription, callback handling, auth readiness/errors |
| `src/context/AppContext.tsx` | Central authenticated data loading and mutation context |
| `src/services/shared/supabase.ts` | Configured Supabase client and configuration checks |
| `src/services/v2/core/v2ReadRepository.ts` | Selects the `studos_v2` schema for reads |
| `src/services/v2/core/v2WriteAuthority.ts` | Controlled write authority/domain routing |
| `src/services/shared/backendApi.ts` | HTTP client for FastAPI API |
| `src/services/shared/backendConfig.ts` | Backend URL resolution for web/native/local environments |
| `src/services/shared/messaging/chatService.ts` | Conversations, requests, messages, recipients, actions, realtime subscriptions |
| `src/services/studyHubService.ts` | Study Hub snapshot, memberships, resources, tasks, progress, messages, invitations |
| `src/features/study/screens/AcademicLibraryScreen.tsx` | Resource browse/filter screen |
| `src/features/study/screens/StudyHubScreen.tsx` | Study Hub tabs and approval UI |
| `src/features/messaging/screens/InboxScreen.tsx` | Inbox filters, requests, and Hub redirect state |
| `src/features/profile/services/portfolioApi.ts` | Portfolio API read/write integration |
| `src/features/profile/services/experienceApi.ts` | Experience API integration |
| `src/services/v2/academic/v2AcademicResourceRepository.ts` | Academic resource reads |
| `src/services/v2/academic/v2AcademicResourceWriteRepository.ts` | Academic resource writes/validation |
| `src/services/v2/content/v2PostService.ts` | V2 post operations |
| `src/services/v2/toolkit/aiToolRepository.ts` | Toolkit directory/review/bookmark/submission operations |

### 4.4 Representative source excerpts

#### V2 schema selection

Source: `src/services/v2/core/v2ReadRepository.ts`.

```ts
const v2Client = () => requireSupabase().schema('studos_v2');

export const v2ReadRepository = {
  schema: () => v2Client(),
};
```

The actual implementation may include additional typing/guards, but the architectural responsibility is that application repositories query the `studos_v2` schema explicitly.

#### Authentication service shape

Source: `src/services/shared/auth/authService.ts`.

```ts
signIn: async (email: string, password: string) => {
  const db = requireSupabase();
  return db.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
},

signUp: async (input, emailRedirectTo) => {
  const { email, password, ...profile } = input;
  const data = Object.fromEntries(
    Object.entries(profile).filter(([, value]) => value !== undefined && value !== ''),
  );
  return requireSupabase().auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data, emailRedirectTo },
  });
},
```

#### Study Hub request flow

Source: `src/services/studyHubService.ts`.

```ts
async inviteMember(hubId: string, userId: string, message = '') {
  const { v2 } = await current();
  const { error } = await v2.rpc('create_study_hub_join_request', {
    p_hub_id: hubId,
    p_user_id: userId,
    p_message: message,
  });
  if (error) throw error;
}

async respondToInvite(requestId: string, accept: boolean) {
  const { v2 } = await current();
  const { data, error } = await v2.rpc('respond_study_hub_join_request', {
    p_request_id: requestId,
    p_accept: accept,
  });
  if (error) throw error;
  return (data as string) || null;
}
```

#### FastAPI router composition

Source: `backend/app/api/router.py`.

```python
api_router = APIRouter(prefix="/api/v1")
api_router.include_router(profile_router)
api_router.include_router(github_router)
api_router.include_router(experience_router)
api_router.include_router(portfolio_router)
```

#### Portfolio API call boundary

Source: `backend/app/modules/portfolio/router.py` and `src/features/profile/services/portfolioApi.ts`. Portfolio details/projects are routed through authenticated backend endpoints rather than a direct client write path.

### 4.5 Configuration files

| File | Verified responsibility |
|---|---|
| `package.json` | npm dependencies, scripts, Expo entry |
| `package-lock.json` | exact npm dependency lockfile |
| `app.json` | Expo name, slug, scheme, icons, plugins, Android package, web bundler |
| `tsconfig.json` | TypeScript compiler and path aliases |
| `eslint.config.js` | lint configuration |
| `.env.example` | frontend environment variable names only |
| `backend/.env.example` | backend environment variable names and documented defaults/placeholders |
| `backend/Dockerfile` | backend container build input |
| `android/` | native Android Gradle and manifest resources |
| `supabase/migrations/` | schema/security deployment SQL |

---

## 5. Database Architecture

### 5.1 Platform, schemas, and evidence

The database platform is Supabase backed by PostgreSQL. The active application schema is `studos_v2`; the connected catalog also contains `public.profile_featured_repositories`. Authentication identities are in Supabase `auth.users`, and application profile rows reference the auth user through `studos_v2.profiles.auth_user_id` or user-ID columns depending on the relation.

The repository contains generated types in `src/types/v2Database.generated.ts`. The live catalog inspection showed RLS enabled on the application tables returned by Supabase. This document does not reproduce secret connection values or service-role credentials.

### 5.2 Core relational model

The schema is content-centric. `contents` is the base record for posts, resources, ideas, services, problems, projects, polls, and team openings. Detail tables use `content_id` to extend that base. User-generated relationships use `auth.users` UUIDs. Messaging uses `conversations`, `conversation_members`, `conversation_requests`, and `messages`. Study Hub uses a separate normalized set of relations.

### 5.3 Entity relationship diagram

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "auth_user_id"
    AUTH_USERS ||--o| PROFILE_PRIVATE : owns
    AUTH_USERS ||--o{ CONTENTS : authors
    CONTENTS ||--o| RESOURCE_DETAILS : "content_id"
    CONTENTS ||--o| IDEA_DETAILS : "content_id"
    CONTENTS ||--o| PROJECT_DETAILS : "content_id"
    CONTENTS ||--o| SERVICE_DETAILS : "content_id"
    CONTENTS ||--o| PROBLEM_DETAILS : "content_id"
    CONTENTS ||--o| POLL_DETAILS : "content_id"
    CONTENTS ||--o| TEAM_OPENING_DETAILS : "content_id"
    CONTENTS ||--o{ COMMENTS : has
    CONTENTS ||--o{ ATTACHMENTS : has
    CONTENTS ||--o{ CONTENT_LINKS : has
    CONTENTS ||--o{ REACTIONS : receives
    CONTENTS ||--o{ BOOKMARKS : saved
    CONTENTS ||--o{ CONTENT_COLLABORATORS : includes
    CONTENTS ||--o{ CONTENT_TAGS : tagged
    TAGS ||--o{ CONTENT_TAGS : classifies
    SKILLS ||--o{ CONTENT_SKILLS : classifies
    CONTENTS ||--o{ CONTENT_SKILLS : requires

    AUTH_USERS ||--o{ CONVERSATION_MEMBERS : joins
    CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : has
    CONVERSATIONS ||--o{ MESSAGES : contains
    AUTH_USERS ||--o{ MESSAGES : sends
    CONVERSATION_REQUESTS }o--|| CONVERSATIONS : may_create

    AUTH_USERS ||--o| STUDY_HUBS : owns
    STUDY_HUBS ||--o{ STUDY_HUB_MEMBERS : contains
    AUTH_USERS ||--o{ STUDY_HUB_MEMBERS : joins
    STUDY_HUBS ||--o{ STUDY_HUB_RESOURCES : shares
    CONTENTS ||--o{ STUDY_HUB_RESOURCES : resource
    STUDY_HUBS ||--o{ STUDY_HUB_TASKS : has
    STUDY_HUB_TASKS ||--o{ STUDY_HUB_TASK_PROGRESS : tracked
    STUDY_HUBS ||--o{ STUDY_HUB_MESSAGES : discusses
    AUTH_USERS ||--o{ STUDY_HUB_JOIN_REQUESTS : receives
    STUDY_HUBS ||--o{ STUDY_HUB_JOIN_REQUESTS : invites
```

`AUTH_USERS` is Supabase-managed and is shown for relationship clarity; it is not a repository-created application table.

### 5.4 Application table column catalog

The following compact catalog comes from the live `information_schema.columns` inspection. `USER-DEFINED` means a PostgreSQL enum/domain type; `ARRAY` means an array type whose exact element type is defined by the catalog/migration. Defaults and nullability are intentionally omitted from this compact list; the live catalog and migrations are authoritative for those details.

#### Public schema

| Table | Columns and types |
|---|---|
| `public.profile_featured_repositories` | `user_id uuid`, `repository_id bigint`, `repository_full_name text`, `position integer`, `created_at timestamptz` |

#### `studos_v2` schema: content and community

| Table | Columns and types |
|---|---|
| `contents` | `id uuid`, `author_id uuid`, `content_type USER-DEFINED`, `title text`, `description text`, `category_id uuid`, `visibility USER-DEFINED`, `institution_id uuid`, `status USER-DEFINED`, `created_at timestamptz`, `updated_at timestamptz`, `published_at timestamptz`, `deleted_at timestamptz` |
| `achievement_details` | `content_id uuid`, `content_type USER-DEFINED`, `achievement_type text`, `issuing_organization text`, `achieved_date date`, `credential_url text`, `credential_id text` |
| `idea_details` | `content_id uuid`, `content_type USER-DEFINED`, `idea_type text`, `problem_statement text`, `proposed_solution text`, `target_audience text`, `stage text`, `collaboration_open boolean`, `roles_needed ARRAY` |
| `project_details` | `content_id uuid`, `content_type USER-DEFINED`, `project_status text`, `github_url text`, `demo_url text`, `started_at date`, `completed_at date`, `collaboration_open boolean`, `roles_needed ARRAY` |
| `resource_details` | `content_id uuid`, `content_type USER-DEFINED`, `institution_id uuid`, `degree text`, `subject text`, `study_year smallint`, `semester text`, `resource_type text`, `external_url text`, `external_file_id text`, `youtube_link text`, `chatgpt_link text`, `legacy_college text` |
| `service_details` | `content_id uuid`, `content_type USER-DEFINED`, `pricing_type text`, `price_amount numeric`, `currency character`, `delivery_mode text`, `is_available boolean`, `delivery_days_min integer`, `delivery_days_max integer`, `revisions_included integer`, `deliverables text`, `exclusions text`, `skills ARRAY` |
| `problem_details` | `content_id uuid`, `content_type USER-DEFINED`, `domain text`, `context text`, `expected_outcome text`, `resolution_status text`, `accepted_solution_id uuid`, `problem_type text`, `difficulty text`, `required_skills ARRAY`, reward/agreement/completion fields as present in the live catalog |
| `help_request_details` | `content_id uuid`, `content_type USER-DEFINED`, `related_content_id uuid`, `help_type text`, `deadline timestamptz`, `urgency text`, `resolution_status text` |
| `poll_details` | `content_id uuid`, `content_type USER-DEFINED`, `poll_mode text`, `external_url text`, `closes_at timestamptz`, `results_visibility text` |
| `poll_options` | `id uuid`, `poll_id uuid`, `option_text text`, `position smallint` |
| `poll_votes` | `poll_id uuid`, `option_id uuid`, `user_id uuid`, `created_at timestamptz` |
| `team_opening_details` | `content_id uuid`, `content_type USER-DEFINED`, `team_id uuid`, event/project/role/application fields, skills arrays, schedule fields, eligibility and instruction text fields |
| `comments` | `id uuid`, `content_id uuid`, `author_id uuid`, `parent_comment_id uuid`, `body text`, `status text`, `created_at timestamptz`, `updated_at timestamptz` |
| `comment_reactions` | `comment_id uuid`, `user_id uuid`, `reaction_type text`, `created_at timestamptz` |
| `reactions` | `content_id uuid`, `content_type USER-DEFINED`, `user_id uuid`, `reaction_type text`, `created_at timestamptz` |
| `attachments` | `id uuid`, `content_id uuid`, `storage_bucket text`, `storage_path text`, `external_url text`, `file_name text`, `mime_type text`, `file_size bigint`, `position integer`, `created_at timestamptz` |
| `content_links` | `id uuid`, `content_id uuid`, `link_type text`, `url text`, `label text`, `position integer` |
| `content_tags` | `content_id uuid`, `tag_id uuid` |
| `tags` | `id uuid`, `name text`, `normalized_name text` |
| `content_skills` | `content_id uuid`, `skill_id uuid`, `relationship_type text` |
| `skills` | `id uuid`, `name text`, `normalized_name text` |
| `content_collaborators` | `content_id uuid`, `user_id uuid`, `role text`, `joined_at timestamptz` |
| `content_group_conversations` | `content_id uuid`, `conversation_id uuid`, `owner_id uuid`, `created_at timestamptz` |
| `collaboration_requests` | `id uuid`, `content_id uuid`, `content_type USER-DEFINED`, `applicant_id uuid`, `requested_role text`, `message text`, `status USER-DEFINED`, `created_at timestamptz`, `responded_at timestamptz`, `reviewed_by uuid`, availability/terms/evidence fields |
| `bookmarks` | `user_id uuid`, `content_id uuid`, `created_at timestamptz` |
| `hidden_contents` | `user_id uuid`, `content_id uuid`, `created_at timestamptz` |
| `content_view_history` | `user_id uuid`, `content_id uuid`, `last_viewed_at timestamptz` |
| `content_owner_lifecycle` | `content_id uuid`, `user_id uuid`, `action text`, `previous_status USER-DEFINED`, `changed_at timestamptz` |
| `reports` | `id uuid`, target IDs for content/user/comment/attachment/message/tool/review/solution, `reason text`, `details text`, status/review timestamps and reviewer |
| `moderation_actions` | `id uuid`, `report_id uuid`, `moderator_id uuid`, `action_type text`, `reason text`, `created_at timestamptz` |

#### `studos_v2` schema: identity, profile, and portfolio

| Table | Columns and types |
|---|---|
| `profiles` | `id uuid`, `first_name text`, `last_name text`, `college text`, `branch text`, `study_year text`, `degree text`, `graduation_year smallint`, `bio text`, `skills ARRAY`, `interests ARRAY`, `github_url text`, `linkedin_url text`, `portfolio_url text`, `phone_number text`, `created_at timestamptz`, `auth_user_id uuid`, `onboarding_completed boolean`, `middle_name text`, `avatar_url text`, `updated_at timestamptz`, `open_to_teams boolean` |
| `profile_private` | `id uuid`, `college_email text`, `date_of_birth date`, `phone_number text`, `created_at timestamptz`, `updated_at timestamptz` |
| `profile_education_history` | `id uuid`, `user_id uuid`, `institution_name text`, `qualification text`, `field_of_study text`, `start_date date`, `end_date date`, `description text`, `visibility text`, timestamps |
| `profile_experiences` | `id uuid`, `user_id uuid`, `category text`, `title text`, `organization text`, `role_title text`, `description text`, dates, credential fields, visibility/verification/source fields, timestamps, `removed_at timestamptz` |
| `profile_experience_attachments` | `id uuid`, `experience_id uuid`, `owner_id uuid`, `attachment_kind text`, `storage_path text`, `original_filename text`, `mime_type text`, `file_size_bytes bigint`, `created_at timestamptz` |
| `profile_portfolio_details` | `user_id uuid`, `background text`, `strengths ARRAY`, `career_goals text`, `career_interests ARRAY`, `preferred_roles ARRAY`, `cgpa numeric`, `cgpa_scale numeric`, `cgpa_public boolean`, `education_notes text`, `updated_at timestamptz` |
| `profile_portfolio_projects` | `id uuid`, `user_id uuid`, source/GitHub identifiers, `title text`, `summary text`, `role_title text`, `technologies ARRAY`, project/demo URLs, `position smallint`, visibility, timestamps |
| `profile_links` | `id uuid`, `user_id uuid`, `link_type text`, `url text` |
| `profile_skills` | `user_id uuid`, `skill_id uuid`, `proficiency text` |
| `profile_featured_items` | `user_id uuid`, `content_id uuid`, `position integer` |
| `work_experience` | `id uuid`, `user_id uuid`, `experience_kind text`, `organization text`, `role_title text`, `description text`, dates, timestamps, `removed_at timestamptz` |
| `github_portfolio_cache` | `user_id uuid`, `github_username text`, `github_account_id bigint`, `analytics jsonb`, `fetched_at timestamptz`, `published boolean` |
| `open_to_teams_profiles` | `user_id uuid`, headline/introduction, desired role/skill/interest/collaboration arrays, availability, experience, discoverability, `updated_at timestamptz` |
| `open_to_teams_evidence` | `user_id uuid`, `content_id uuid`, `sort_order integer` |

#### `studos_v2` schema: messaging, relationships, notifications

| Table | Columns and types |
|---|---|
| `conversations` | `id uuid`, `kind text`, `title text`, `created_by uuid`, direct member low/high UUIDs, `created_at timestamptz`, `conversation_type text`, last-message timestamp/preview |
| `conversation_members` | `conversation_id uuid`, `user_id uuid`, `joined_at timestamptz`, `last_read_at timestamptz`, `last_read_message_id uuid` |
| `conversation_requests` | `id uuid`, `requester_id uuid`, `recipient_id uuid`, `introductory_message text`, `status text`, `conversation_id uuid`, timestamps |
| `messages` | `id uuid`, `conversation_id uuid`, `sender_id uuid`, `body text`, `created_at timestamptz`, `content text`, `client_message_id uuid`, `edited_at timestamptz`, `deleted_at timestamptz` |
| `message_reactions` | `message_id uuid`, `user_id uuid`, `reaction text`, `created_at timestamptz` |
| `message_stars` | `message_id uuid`, `user_id uuid`, `created_at timestamptz` |
| `message_pins` | `message_id uuid`, `conversation_id uuid`, `pinned_by uuid`, `created_at timestamptz` |
| `message_user_deletions` | `message_id uuid`, `user_id uuid`, `deleted_at timestamptz` |
| `chat_rooms` | `id uuid`, `slug text`, `title text`, `description text`, `created_at timestamptz` |
| `follows` | `follower_id uuid`, `following_id uuid`, `created_at timestamptz` |
| `follow_requests` | `requester_id uuid`, `recipient_id uuid`, `status text`, timestamps |
| `user_blocks` | `blocker_id uuid`, `blocked_id uuid`, `created_at timestamptz` |
| `user_mutes` | `user_id uuid`, `muted_id uuid`, `created_at timestamptz` |
| `user_chat_settings` | `user_id uuid`, `allow_requests boolean`, `updated_at timestamptz` |
| `notifications` | `id uuid`, `recipient_id uuid`, event/title/body/target fields, read state, actor/entity/content IDs, `created_at timestamptz` |

#### `studos_v2` schema: teams, services, and work outcomes

| Table | Columns and types |
|---|---|
| `teams` | `id uuid`, `owner_id uuid`, `title text`, `payload jsonb`, timestamps, `visibility text` |
| `team_members` | `team_id uuid`, `user_id uuid`, `role text`, `joined_at timestamptz` |
| `team_invitations` | `id uuid`, `team_id uuid`, `opening_content_id uuid`, `sender_id uuid`, `recipient_id uuid`, role/message/status/timestamps |
| `connect_availability` | `user_id uuid`, skills/domains/collaboration arrays, `introduction text`, `is_available boolean`, visibility enum, timestamps |
| `connect_invitations` | `id uuid`, `sender_id uuid`, `recipient_id uuid`, `status text`, timestamps |
| `service_interest_requests` | `id uuid`, `service_content_id uuid`, `requester_id uuid`, `message text`, `status text`, timestamps |
| `service_portfolio_evidence` | `id uuid`, `service_content_id uuid`, `evidence_content_id uuid`, `sort_order integer`, `created_at timestamptz` |
| `work_completions` | `id uuid`, optional content/team/service request IDs, participant IDs, confirmation timestamps, `created_at timestamptz` |
| `work_reviews` | `id uuid`, `completion_id uuid`, reviewer/reviewee IDs, rating fields, review/response/status/timestamps |
| `work_review_reports` | `id uuid`, `review_id uuid`, `reporter_id uuid`, `reason text`, `status text`, `created_at timestamptz` |

#### `studos_v2` schema: toolkit, institution, and support

| Table | Columns and types |
|---|---|
| `tools` | `id uuid`, name/slug/description/website/logo/pricing fields, submitter, verification, timestamps, use cases, helpful count, import/source metadata, category array |
| `tool_bookmarks` | `user_id uuid`, `tool_id uuid`, `created_at timestamptz` |
| `tool_helpful_votes` | `tool_id uuid`, `user_id uuid`, `created_at timestamptz` |
| `tool_reviews` | `id uuid`, `tool_id uuid`, `author_id uuid`, `rating smallint`, use case/review/status/timestamps |
| `tool_offers` | `id uuid`, `tool_id uuid`, title/description/eligibility/redemption, expiry/verification, submitter |
| `categories` | `id uuid`, `name text`, `slug text`, `parent_id uuid` |
| `institutions` | `id uuid`, AISHE/name/state/district/university/website/activity/establishment/location/type/management fields |
| `institution_memberships` | `user_id uuid`, `institution_id uuid`, `verified_at timestamptz` |
| `migration_content_map` | `source_schema text`, `source_table text`, `source_id uuid`, `content_id uuid` |
| `app_issue_reports` | issue reporter/category/title/description/screen/component/expected/actual/status/priority fields and timestamps |
| `app_change_requests` | change requester/category/screen/component/current/requested/description/priority/status fields and timestamps |
| `search_history` | `user_id uuid`, `query text`, `last_searched_at timestamptz` |

### 5.5 Catalog views/read models

The catalog query also returned read-model/view-like names such as `my_activity`, `my_activity_notifications`, `my_collaboration_activity`, `my_collection_items`, `my_content`, `my_profile_preferences`, `my_profile_privacy`, `my_recently_viewed`, `my_reports`, `my_saved_items`, `tool_directory`, and `tool_review_feed`. These are not listed by `supabase_list_tables` as base tables and should be treated as views or exposed read models until the live catalog is reviewed with `pg_class.relkind` and view definitions. Their observed columns are documented in the catalog query output, but the repository does not contain enough source evidence to claim each is directly called by current UI.

### 5.6 Study Hub schema

The Study Hub migrations are:

- `supabase/migrations/20261224010000_study_hubs.sql`
- `supabase/migrations/20261224020000_study_hub_join_requests.sql`

Core columns and constraints:

| Table | Primary key/unique | Important foreign keys and constraints |
|---|---|---|
| `study_hubs` | `id uuid`; unique `owner_id` | `owner_id → auth.users.id`; name length and description length checks |
| `study_hub_members` | composite `(hub_id,user_id)` | hub/user references; role check `owner/member` |
| `study_hub_resources` | `id`; unique `(hub_id,resource_id)` | hub, `resource_id → contents.id`, shared-by user |
| `study_hub_tasks` | `id` | hub and creator user references; status check |
| `study_hub_task_progress` | composite `(task_id,user_id)` | task/user references; status check |
| `study_hub_messages` | `id` | hub/user references; body length check |
| `study_hub_join_requests` | `id`; unique `(hub_id,invited_user_id,status)` | hub, recipient, inviter references; status check `pending/accepted/declined/cancelled` |

The join-request migration defines `create_study_hub_join_request` and `respond_study_hub_join_request`. Acceptance is performed server-side by updating the request and inserting a `study_hub_members` row in the RPC transaction.

### 5.7 RLS, grants, and authorization

The migrations consistently enable row-level security and add policies based on `auth.uid()`, ownership, membership, visibility, or recipient/sender identity. Study Hub policies include owner/recipient request reads, owner request creation, recipient request update, hub member reads/writes through controlled functions, and member-only access to hub resources/tasks/messages. Messaging migrations similarly limit conversations/messages to members and requests to their parties.

The exact policy names and expressions must be read from the individual migration files or live `pg_policies` catalog before any security review. This document does not replace a policy audit.

### 5.8 Functions, triggers, and RPCs

The repository contains many RPC definitions. Confirmed examples include:

- Auth/profile: `save_own_profile`, signup/profile trigger functions, profile identity helpers.
- Messaging: `create_message_request`, `review_message_request`, `cancel_message_request`, `edit_message`, message action functions, chat preferences.
- Teams/collaboration: team creation/application/invitation functions and collaboration/report functions.
- Toolkit: review, bookmark, helpful vote, submission, and report functions.
- Study Hub: `get_or_create_study_hub`, `add_study_hub_member`, `is_study_hub_member`, `is_study_hub_owner`, `create_study_hub_join_request`, `respond_study_hub_join_request`.

Triggers are used for auth-profile initialization, timestamp maintenance, and notification/activity behavior in the migration history. A complete trigger inventory should be regenerated from `pg_trigger` before formal database sign-off.

### 5.9 Indexes and constraints

The migrations create primary-key indexes, unique relationship indexes, search/filter indexes, user/hub/message indexes, and indexes on status/timestamps. Study Hub explicitly creates `study_hub_join_requests_user_idx` and hub/task/resource indexes. Content and messaging migrations add indexes for feed publication, relationships, conversation ordering, requests, and resource search. Exact names are in the SQL files and should be treated as the authoritative deployment list.

### 5.10 Migration history and status

The repository contains a long additive migration history, including profile repairs, chat reliability/RLS, content/media, tools, teams, portfolio, experience, notifications, and Study Hub. The connected migration history included `study_hubs` and `study_hub_join_requests`. A migration filename alone is not proof of every environment’s state; staging/production status must be checked independently.

### 5.11 CRUD workflows

- **Create:** frontend domain write repositories or backend service methods validate input and insert through Supabase/RPC/API.
- **Read:** V2 repositories query `studos_v2`; profile/message services compose related rows and map them to app models.
- **Update:** owner/member checks are enforced by backend services, database RLS, or security-definer RPCs; portfolio uses FastAPI endpoints.
- **Delete/archive:** content and profile records use explicit delete/removed/status paths; message deletion uses message action relations/columns; exact behavior is feature-specific.
- **Study Hub acceptance:** request update and membership insertion occur inside the database RPC rather than trusting two independent client writes.

---

## 6. Backend Development

### 6.1 Backend architecture

The optional backend is a FastAPI application assembled in `backend/app/main.py`. It has:

- Core settings, logging, and exception modules in `backend/app/core/`.
- Request dependencies in `backend/app/api/dependencies.py`.
- API response schemas in `backend/app/api/schemas.py`.
- Supabase gateway integration in `backend/app/integrations/supabase.py`.
- Domain modules for profile, portfolio, experience, GitHub, and academic resources.
- A legacy academic PDF resource service in `backend/resource_service.py`.
- A push worker in `backend/chat_push_worker.py`.

### 6.2 Verified backend routes

The `/api/v1` router includes:

| Router/module | Routes evidenced |
|---|---|
| Auth/profile | `GET /api/v1/auth/me` |
| Portfolio | `GET /api/v1/portfolio`, `PATCH /api/v1/portfolio/details`, `POST /api/v1/portfolio/projects`, and project update/order/delete route declarations |
| Experiences | capabilities, owner list/detail/create/update/delete, public profile list, upload request/confirm/remove/download URL |
| GitHub | own analytics, refresh, analyze, publication update, disconnect, public profile analytics |
| Academic legacy | `GET /health`, `/api/resources`, upload, resource detail, pages/files |

The portfolio project update/order/delete route implementations should receive manual review: the checked-in router declarations shown during inspection call service methods without returning the declared `ApiResponse` in those functions. This is documented as a possible implementation defect rather than assumed fixed.

### 6.3 Authentication lifecycle

The backend’s `authenticated_user` dependency validates the Supabase bearer token through the configured gateway and produces an authenticated user model. Domain services then use that identity for owner checks. Frontend Supabase calls can use the client session directly; API requests use the configured backend API helper and bearer/session context.

### 6.4 Validation and error handling

Frontend validation includes email/password patterns, URL/link validation, UUID checks, academic link normalization, form-level required-field checks, and user-facing alerts. Backend validation uses FastAPI/Pydantic schemas, UUID path parsing, settings checks, upload size checks, PDF validation, and domain exceptions. `backend/app/core/exceptions.py` and the shared API response types provide structured error pathways. The backend logs request IDs and avoids returning internal exceptions as user-facing detail in several routes.

### 6.5 Authorization and security

- Supabase RLS is the primary database authorization boundary.
- Backend routes use authenticated user dependencies and owner authorization helpers.
- Service-role credentials are documented as backend-only and are not placed in Expo public variables.
- Private profile data uses `profile_private` and owner-only policy intent.
- Media uses owner-scoped storage paths/signed URLs where implemented.
- Message requests and conversations are restricted to participating users.
- Study Hub invitation acceptance is database-controlled.

Security limitations requiring review include the complete live policy inventory, storage bucket policies, API rate limiting, production host configuration, and whether every route returns the correct response model.

### 6.6 Real-time functionality

The source uses Supabase realtime subscriptions for inbox/notifications/message updates where configured (`chatService.subscribeInbox`, notification subscription, and migration registration for realtime tables). The Study Hub screen itself loads messages through snapshot queries; a dedicated Study Hub realtime subscription was not verified in the inspected source.

### 6.7 Frontend/backend integration

The frontend chooses Supabase repositories for most V2 data and uses `backendApi.ts` for selected backend-owned operations. `backendConfig.ts` resolves local defaults for Android emulator, web/iOS, and explicit `EXPO_PUBLIC_STUDOS_API_URL`. `backend/README.md` documents local port 5001 and environment setup.

---

## 7. Functional Workflows

### 7.1 Authentication workflow

```mermaid
sequenceDiagram
    actor User
    participant AuthScreen
    participant AuthService
    participant SupabaseAuth as Supabase Auth
    participant AuthContext
    participant Router

    User->>AuthScreen: enter credentials / choose Google
    AuthScreen->>AuthService: validate and submit
    AuthService->>SupabaseAuth: signIn/signUp/OAuth
    SupabaseAuth-->>AuthService: session or callback URL
    AuthContext->>SupabaseAuth: observe session / exchange callback
    AuthContext-->>Router: authenticated state
    Router-->>User: tabs or onboarding
```

### 7.2 Community content workflow

1. User opens create composer through `src/app/create.tsx`.
2. Feature composer validates title/content/type/metadata and media.
3. `v2PostService`/content write repository creates content and detail rows, tags/skills/links/attachments where applicable.
4. RLS and RPCs enforce authenticated ownership/visibility.
5. The service maps the returned row through V2 adapters.
6. `AppContext` or feature state updates the feed; failures are surfaced through alerts and data-error state.

### 7.3 Academic resource workflow

1. User opens `AcademicLibraryScreen`.
2. Repository queries `contents` plus `resource_details`, institution/category data, and related metadata.
3. Filters are translated into database query predicates; pagination/debounced search are used where implemented.
4. `ResourceDetailScreen` loads the resource, saves/reports/opens external URL as supported.
5. `ShareResourceScreen` validates normalized Google Drive/YouTube-compatible links and writes through the academic write repository.
6. The UI reloads or updates the resource list.

### 7.4 Study Hub workflow

```mermaid
sequenceDiagram
    actor Owner
    actor Recipient
    participant HubUI as StudyHubScreen
    participant HubService as studyHubService
    participant DB as studos_v2 RPC/RLS
    participant Chat as InboxScreen

    Owner->>HubUI: choose People → Invite someone
    HubUI->>HubService: inviteMember(hubId, userId)
    HubService->>DB: create_study_hub_join_request
    DB-->>HubUI: pending request created
    Recipient->>HubUI: open Study Hub → People
    HubUI->>HubService: snapshot()
    HubService->>DB: select pending recipient requests
    DB-->>HubUI: request rows
    Recipient->>HubUI: Accept
    HubUI->>HubService: respondToInvite(requestId, true)
    HubService->>DB: respond_study_hub_join_request
    DB->>DB: mark accepted + insert member
    DB-->>HubUI: hub ID
    HubUI->>Chat: replace Chat route with hub parameter
    Chat-->>Recipient: Hub filter selected
```

### 7.5 Direct messaging workflow

1. `InboxScreen` loads conversations and pending requests from `chatService`.
2. Recipient directory search uses message-recipient methods and profile directory data.
3. New-contact messaging creates a request through `create_message_request` when required.
4. The recipient accepts/declines through `review_message_request`.
5. Accepted users load conversation members/messages and send messages through the chat service.
6. Realtime subscriptions refresh inbox/conversations/notifications where enabled.

### 7.6 Team/application workflow

1. Connect/team screens load open-to-teams profiles, teams, team openings, and applications.
2. A user applies or receives an invitation through V2 team/collaboration repositories.
3. Database RPC/RLS checks sender, recipient, team owner, status, and membership.
4. Accepted applications/invitations create or update `team_members` and related rows.
5. The feature screen updates local team/application/member state.

### 7.7 Portfolio workflow

1. `PortfolioTab` reads owner portfolio through `portfolioApi.ts`.
2. Portfolio details/projects are sent to FastAPI `/api/v1/portfolio/details` and `/api/v1/portfolio/projects`.
3. FastAPI authenticates the user and `PortfolioService` writes through Supabase gateway/repositories.
4. The UI displays saved state and reloads details/projects.

### 7.8 Experience workflow

1. Experience UI calls `experienceApi.ts`.
2. FastAPI exposes owner CRUD and attachment routes.
3. `ExperienceService` validates owner access and persistence feature flag.
4. Supabase rows and storage metadata are written/read.
5. The UI updates or displays the configured-unavailable state when persistence is disabled.

### 7.9 Toolkit workflow

1. Toolkit screens use `aiToolRepository.ts` and hooks such as `useToolkitDirectory`/`useToolkitDetail`.
2. Directory/detail queries load tools, categories, reviews, offers, votes, and bookmarks.
3. Review/submission/report/bookmark actions call Supabase RPCs or repository writes.
4. Adapters map database rows to toolkit models and update local hook state.

### 7.10 Notifications workflow

1. `NotificationsScreen` calls `notificationService.list`.
2. Rows come from the notifications/read model and are paginated.
3. Mark-read operations update local state optimistically and persist through service calls.
4. Realtime subscription refreshes notification data when available.

---

## 8. Development Process

### 8.1 Evidence-based process

The repository shows an iterative additive development process through dated migrations, feature-specific folders, repair reports, generated database types, and backend tests. It does not contain enough evidence to claim a formal Scrum/Kanban/Waterfall process, sprint cadence, product-owner approval process, or release train.

### 8.2 Implemented engineering practices

- Domain code is separated into feature folders and service/repository layers.
- Database changes are checked in as timestamped SQL migrations.
- V2 database contracts are generated into `src/types/v2Database.generated.ts`.
- Backend routes use Pydantic response/request models and request IDs.
- Environment examples separate public client values from backend-only credentials.
- Frontend linting is available through `npm run lint`.
- Backend unit tests exist under `backend/tests/` and feature import tests exist under `backend/academic_library/`.
- A lockfile is committed for reproducible npm installation.

### 8.3 Recommended process, not verified

The following would be appropriate but are not proven by the repository: mandatory migration review in staging, two-user RLS tests for every private feature, automated Expo E2E tests, CI lint/type/test gates, release checklist, database backup before production migrations, and product analytics review.

---

## 9. Testing and Quality Assurance

### 9.1 Existing tests and tools

The repository includes backend tests:

- `backend/tests/test_backend_foundation.py`
- `backend/tests/test_experience.py`
- `backend/tests/test_github_analytics.py`
- `backend/tests/test_portfolio.py`
- `backend/academic_library/test_import_academic_pdfs.py`
- `backend/tests/__init__.py`

Frontend `package.json` defines `lint` but does not define a Jest, Vitest, Detox, Playwright, Maestro, or React Native Testing Library test command. Search of the repository did not verify an automated frontend test framework.

### 9.2 Verified checks during repository inspection

The current working tree passed:

- `npm run lint`
- `npx tsc --noEmit --pretty false`
- `git diff --check`

These checks validate lint/type/whitespace state at inspection time. They do not prove device runtime behavior, authentication provider configuration, RLS behavior for two real users, or production build success.

### 9.3 Validation and error handling already present

- Password/email format checks in auth UI.
- UUID and URL validation in domain repositories.
- Academic resource link validation in `studyResourceLinkValidation.ts`.
- Backend Pydantic schemas and FastAPI type conversion.
- PDF size/content validation in `backend/app/modules/academic/router.py` and `backend/resource_service.py`.
- Supabase error propagation/mapping in service layers.
- Request IDs and structured API response metadata.
- Optimistic UI rollback for selected operations such as notifications/message actions.

### 9.4 Known technical issues and areas needing further tests

1. No automated frontend unit/component/E2E suite was verified.
2. The complete production Supabase schema/policy/storage/realtime state must be compared with the checked-in migrations for each environment.
3. The portfolio router’s project update/order/delete implementations need manual API verification because route declarations were observed without explicit response construction.
4. Study Hub does not have an independently verified realtime subscription in the current screen/service.
5. Experience writes depend on `EXPERIENCE_PERSISTENCE_ENABLED` and storage prerequisites.
6. Google OAuth depends on external provider redirect configuration not stored in the repository.
7. Android/iOS release builds and native permissions need device testing.
8. Pagination and large-directory performance need load testing.
9. Migration files include legacy/compatibility history and must not be replayed blindly against production.

### 9.5 Security QA recommendations

**Recommendation:** run two-user and unauthorized-user tests for every private relation; verify Storage RLS; test bearer-token expiry; test OAuth callback replay; check public profile column allowlists; scan production logs for secret leakage; verify CORS/host allowlists; and run a dependency vulnerability audit.

---

## 10. Deployment and Infrastructure

### 10.1 Environment variable names

Only names are listed here. Values must remain in private local/deployment configuration.

**Frontend `.env.example`:**

- `EXPO_PUBLIC_STUDOS_API_URL`
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_EAS_PROJECT_ID`

**Backend `backend/.env.example`:**

- `ENVIRONMENT`
- `HOST`
- `PORT`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (backend-only optional secret)
- `EXPO_ACCESS_TOKEN` (optional backend/worker secret)
- `GITHUB_API_TOKEN` (optional backend-only token)
- `GITHUB_ANALYTICS_WRITES_ENABLED`
- `GITHUB_ANALYTICS_ANALYSIS_ENABLED`
- `EXPERIENCE_PERSISTENCE_ENABLED`
- `GITHUB_ANALYTICS_CACHE_TTL_SECONDS`
- `GITHUB_ANALYTICS_CACHE_MAX_ENTRIES`
- `GITHUB_REFRESH_COOLDOWN_SECONDS`
- `GITHUB_REQUEST_BUDGET`
- `GITHUB_REQUEST_BUDGET_AUTHENTICATED`
- `GITHUB_MAX_REPOSITORY_PAGES`
- `GITHUB_MAX_REPOS`
- `GITHUB_MAX_COMMIT_REPOS`
- `GITHUB_MAX_LANGUAGE_REPOSITORIES`
- `GITHUB_MAX_WORKERS`
- `ALLOWED_ORIGINS`
- `ALLOWED_HOSTS`
- `PUBLIC_API_BASE_URL`
- `REQUEST_TIMEOUT_SECONDS`
- `MAX_PDF_UPLOAD_BYTES`

### 10.2 Development build process

Frontend:

```powershell
npm ci
Copy-Item .env.example .env
npm run web
# or
npm start
# or
npm run android
```

Backend:

```powershell
python -m pip install -r backend/requirements.txt
Copy-Item backend/.env.example backend/.env
npm run start:backend
```

The repository README identifies port 5001 for the backend and documents local Expo/web/native address behavior. `app.json` configures the `studos` scheme, Android package, icons, plugins, and web bundler.

### 10.3 Production build and hosting status

Expo native/web build configuration exists, and Android Gradle files exist. The repository does not establish where the web app, FastAPI service, Supabase project, or production mobile artifacts are hosted. EAS project ID is an environment-name placeholder in `.env.example`, and no verified EAS build profile was found in the root listing.

### 10.4 Database deployment

SQL migrations under `supabase/migrations/` are the deployment inputs. The README explicitly warns against blindly applying legacy migrations and recommends staging/preflight/catalog review. The connected project inspection showed the Study Hub migrations recorded and the `studos_v2` Study Hub tables present. Each deployment environment still requires independent migration-state verification.

### 10.5 Release workflow status

No formal release workflow, CI pipeline, tag convention, store submission record, rollback runbook, or production observability configuration was verified. These are manual-review items.

---

## 11. Product Strategy and Growth

This section is analysis/recommendation, not a record of implemented business strategy.

### 11.1 Target market and segments

**Evidence-based segment:** higher-education students who need study materials, peer connections, project teammates, student services, and portfolio development.

**Potential segments (recommendation):** campus communities, student clubs, project/hackathon cohorts, academic resource contributors, early-career students, and institutions seeking student engagement tooling. Institutional buyers are not verified as an implemented customer role.

### 11.2 Core product value

The strongest implemented value is the combination of academic collaboration and professional identity: a student can find resources, peers, teams, tools, opportunities, conversations, and portfolio evidence without switching between separate student workflows.

### 11.3 Adoption and acquisition recommendations

- Start with campus ambassadors, clubs, class representatives, and resource contributors.
- Seed high-quality branch/year/semester resources with rights-confirmed ownership.
- Use team/project workflows as a collaboration loop that brings users back.
- Add measurable invitation and resource-sharing analytics only after a privacy review.
- Establish an institutional onboarding path only if the owners want B2B distribution.

### 11.4 Engagement and retention recommendations

- Notification digests for pending requests, team activity, Study Hub tasks, and saved resource updates.
- Study Hub recurring progress loops and task completion summaries.
- Personalization by branch, year, semester, skills, and interests.
- Quality signals for resource freshness and broken-link reporting.
- Clear privacy controls around profile, portfolio, college email, and direct messaging.

### 11.5 Monetization possibilities

No monetization is implemented or documented as a committed plan. Possible future models include institution subscriptions, verified partner/tool offers, premium portfolio analytics, sponsored opportunities, or paid services. Any monetization must preserve student trust and avoid selling private profile/message data.

### 11.6 Scalability recommendations

- Add consistent pagination/cursor contracts across all large lists.
- Monitor Supabase query plans and RLS performance.
- Move expensive GitHub/PDF/import work to durable background jobs.
- Establish realtime channel limits and notification fan-out controls.
- Add API rate limiting and idempotency for all write endpoints.
- Separate legacy read models from canonical write tables and document their lifecycle.

### 11.7 Future roadmap recommendation

1. Stabilize and test current auth, profile, portfolio, resource, message, team, and Study Hub flows.
2. Add frontend automated tests and two-user security tests.
3. Complete production deployment observability and migration runbook.
4. Improve resource moderation, freshness, and ingestion.
5. Add Study Hub notifications and realtime updates.
6. Consider AI-assisted resource search/summaries or portfolio coaching only after privacy, cost, and evaluation design.

---

## 12. Current Limitations and Future Scope

### 12.1 Incomplete or configuration-dependent modules

- Experience persistence and uploads are controlled by backend feature flags and prerequisites.
- GitHub analytics publication/write behavior is feature-flagged and backend-dependent.
- Some legacy academic resource endpoints coexist with the V2 Supabase academic library.
- Study Hub acceptance flow is implemented, but Hub-specific realtime and notification integration were not verified.
- The backend portfolio update/order/delete routes require manual correctness review.

### 12.2 Technical debt

- Multiple generations of schema/migration history and compatibility layers.
- Both direct Supabase client access and optional FastAPI access patterns.
- Legacy/local fallback behavior alongside cloud persistence.
- Many database read models/views whose ownership and lifecycle are not fully documented.
- Lack of a single verified CI test pipeline.

### 12.3 Database improvements

**Recommendation:** publish a canonical schema inventory from `pg_catalog`, classify every view/table/RPC as active/compatibility/deprecated, document every FK and RLS policy, add migration smoke tests, and remove or archive superseded migrations only through an approved database process.

### 12.4 Performance improvements

**Recommendation:** measure list query plans, add/confirm cursor pagination, limit profile-directory fan-out, cache stable catalog data, and use background processing for GitHub analytics/PDF imports.

### 12.5 Security improvements

**Recommendation:** conduct a formal threat model, test all RLS policies with disposable users, review Supabase Storage policies, enforce production CORS/host settings, add rate limiting, rotate deployment secrets, and confirm that all public profile projections exclude private columns.

### 12.6 AI/ML scope

No AI/ML runtime integration was verified in the inspected app source. The Toolkit includes AI-tool directory content, but that is not the same as an internal AI model feature. Potential future capabilities include semantic resource search, study-plan assistance, portfolio feedback, recommendation ranking, or content moderation; all are recommendations and require privacy/evaluation controls.

---

## 13. Source Code Appendix

### 13.1 Authentication excerpt

Path: `src/services/shared/auth/authService.ts`.

```ts
const result = await requireSupabase().auth.signUp({
  email: email.trim().toLowerCase(),
  password,
  options: { ...(Object.keys(data).length ? { data } : {}), ...(emailRedirectTo ? { emailRedirectTo } : {}) },
});
```

Purpose: creates a Supabase Auth user and sends selected onboarding metadata through Auth options. Database triggers/migrations initialize profile records; the client should not treat this call as a complete profile persistence operation by itself.

### 13.2 API service excerpt

Path: `src/services/shared/backendApi.ts`.

```ts
// The backend helper resolves the configured API origin and sends authenticated
// requests to the FastAPI service. Individual domain APIs build paths such as
// /api/v1/portfolio and /api/v1/experiences.
```

Purpose: centralizes FastAPI HTTP communication and configuration. The exact implementation should be quoted from source when preparing a public API reference; do not copy local URLs or credentials into public documentation.

### 13.3 CRUD example: portfolio

Paths: `src/features/profile/services/portfolioApi.ts`, `backend/app/modules/portfolio/router.py`, `backend/app/modules/portfolio/service.py`.

```text
PortfolioTab
  → portfolioApi.read/update/create
  → backendApi request
  → FastAPI authenticated route
  → PortfolioService / SupabaseGateway
  → studos_v2.profile_portfolio_details or profile_portfolio_projects
  → ApiResponse + UI reload/update
```

### 13.4 Navigation example

Path: `src/app/_layout.tsx`.

```tsx
<Stack.Screen name="(tabs)" options={{ headerShown: false }} />
<Stack.Screen name="study-hub" options={{ headerShown: false }} />
```

Purpose: Expo Router registers the authenticated tab shell and Study Hub route. Route wrappers and feature screens remain separately testable.

### 13.5 Study Hub SQL example

Path: `supabase/migrations/20261224020000_study_hub_join_requests.sql`.

```sql
create table if not exists studos_v2.study_hub_join_requests (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references studos_v2.study_hubs(id) on delete cascade,
  invited_user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  message text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
```

Purpose: stores approval state separately from membership and allows the acceptance RPC to create the membership only after recipient approval.

### 13.6 Configuration excerpt with secrets removed

Path: `.env.example`.

```env
EXPO_PUBLIC_STUDOS_API_URL=
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
EXPO_PUBLIC_EAS_PROJECT_ID=
```

Path: `backend/.env.example` contains backend-only names such as `SUPABASE_SERVICE_ROLE_KEY`, `EXPO_ACCESS_TOKEN`, and `GITHUB_API_TOKEN`; values are not reproduced here.

---

## Final inspection summary

### 1. Repository inspection summary

- Inspected the Expo/React Native source tree, route files, feature modules, services, contexts, shared components, backend modules, configuration, tests, and migrations.
- Inspected the connected Supabase project catalog and confirmed the `studos_v2` schema contains the Study Hub tables and join-request functions.
- Found one public table, a large `studos_v2` application schema, and additional view/read-model objects.
- Confirmed the root npm entry is Expo Router and the backend is optional for the Expo shell but required for selected API-backed flows.
- Created this document only; no application source, migration, environment, or configuration file was modified.

### 2. Features verified as implemented

- Email/password authentication and Supabase callback handling.
- Google OAuth initiation with system-browser opening on native.
- Onboarding and profile identity fields.
- Main Expo Router navigation and authenticated tabs.
- Community content/feed, interactions, comments, bookmarks, and reporting paths.
- Ideas discovery and collaboration-related paths.
- Student/team/connect flows represented in source and database.
- Academic library/resource browse, filters, detail, sharing, and external resource handling.
- Direct messaging, requests, conversations, room chat, message actions, notifications.
- Toolkit directory, details, bookmarks, reviews, helpful votes, offers, and submission paths.
- Portfolio details/projects through backend API integration.
- Study Hub resources, tasks, progress, talk, people, approval-based invitations, and Chat Hub option.
- Backend route groups for auth/profile, portfolio, experience, GitHub, and legacy academic resources.

### 3. Partially implemented or configuration-dependent features

- Experience CRUD/uploads: backend flag and storage/database prerequisites.
- GitHub analytics publication/writes: backend flags and external GitHub limits/configuration.
- Legacy academic PDF API versus V2 academic library coexistence.
- Study Hub realtime/notifications: core workflow exists; dedicated realtime/notification behavior was not verified.
- Portfolio project update/order/delete route return behavior requires manual review.
- Production deployment/release process is not established in repository evidence.

### 4. Planned, recommended, or missing features

- Formal product analytics and user research evidence.
- Frontend unit/component/E2E test suite.
- Complete production CI/CD and release runbook.
- Formal admin/moderation console and role model, if required.
- Study Hub invite notifications and realtime message/task updates.
- Canonical schema ownership/deprecation catalog.
- Rate limiting, observability, threat model, and complete two-user RLS test suite.
- Internal AI/ML features; none were verified as implemented.

### 5. Database inspection limitations

- The catalog inspection was performed against the connected Supabase project, not every possible local/staging/production environment.
- Generated types and live catalog evidence cover the available schema, but some read-model objects require explicit `pg_class`/view-definition review to classify precisely.
- Exact complete policy, trigger, function-body, storage-bucket, and realtime-publication inventories should be generated separately for a formal security/deployment audit.
- A migration filename or recorded migration history does not prove that all environments have identical state.

### 6. Important files needing manual review

- `backend/app/modules/portfolio/router.py`: confirm project update/order/delete return values and service behavior.
- `backend/app/main.py` and `backend/app/core/config.py`: confirm production middleware, CORS, hosts, lifecycle, and error handling.
- `src/context/AppContext.tsx`: review startup fan-out, caching, and failure behavior at scale.
- `src/services/shared/messaging/chatService.ts`: review all conversation/message authorization and realtime behavior.
- All `supabase/migrations/*.sql`: perform a migration ordering, duplicate-timestamp, and production-safety review.
- Supabase Storage policies and external provider settings: not fully represented by frontend source.
- `app.json` plus any external EAS/build configuration: confirm release artifacts and platform permissions.

### 7. Questions requiring project-owner input

1. What is the official product name and capitalization: `StuDos` or `STUDOS`?
2. Which Supabase project/environment is production, and which migration version is approved there?
3. Which modules are committed for the first production release?
4. Should Study Hub invitations create notifications and realtime events in addition to the current approval screen?
5. Is the FastAPI backend required in production for all users or only selected profile/portfolio/experience flows?
6. What are the intended administrator/moderator roles and operational tools?
7. What privacy policy governs college email, phone, portfolio, messages, analytics, and resource ownership?
8. What is the intended hosting provider, CI/CD workflow, release cadence, and rollback plan?
9. Which product metrics define activation, retention, resource quality, and Study Hub success?
10. Are AI-assisted features planned, and what data may be processed by external model providers?

