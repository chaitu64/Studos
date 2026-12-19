# StuDos Technical Documentation

**Repository:** `chaitu64/Studos`  
**Document version:** 2026-12-19  
**Primary application:** Expo SDK 58 / React Native / React 19 / TypeScript  
**Cloud/backend:** Supabase Auth/Postgres/Storage/Realtime and FastAPI/Python

> This document is based on repository source as inspected. The live Supabase catalog, deployed migrations, production feature flags, and production hosting configuration were not verified. Items described as migration-defined or present in generated types are therefore not claimed to be present in every deployed environment unless the source explicitly verifies them.

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Features and Functionalities](#2-features-and-functionalities)
3. [System Architecture](#3-system-architecture)
4. [Technology Stack](#4-technology-stack)
5. [Database Documentation](#5-database-documentation)
6. [API Documentation](#6-api-documentation)
7. [User Workflows](#7-user-workflows)
8. [UI/UX Documentation](#8-uiux-documentation)
9. [Security and Privacy](#9-security-and-privacy)
10. [Installation and Setup](#10-installation-and-setup)
11. [Testing and Quality Assurance](#11-testing-and-quality-assurance)
12. [Deployment and Infrastructure](#12-deployment-and-infrastructure)
13. [Current Implementation Status](#13-current-implementation-status)
14. [Future Scope](#14-future-scope)
15. [Conclusion](#15-conclusion)

---

## 1. Project Overview

### 1.1 Introduction

StuDos is a cross-platform student collaboration application implemented with Expo Router, React Native, React, and TypeScript. It combines:

- Student profiles and academic identities.
- A community feed for posts, ideas, problems, help requests, services, projects, achievements, and polls.
- Student discovery and team-oriented collaboration.
- Ideas, open roles, teams, and services.
- Study resources and a VVIT academic PDF library.
- AI-tool discovery and student discounts.
- Direct and room-based messaging.
- Notifications, follows, reactions, comments, bookmarks, and reporting.

The primary source entry point is `expo-router/entry` from [package.json](package.json). Application routes live under [src/app/](src/app/), while feature-owned implementation lives under [src/features/](src/features/).

### 1.2 Problem Statement

Students commonly need to find peers with compatible interests or skills, discover relevant work, share project ideas, request help, and coordinate collaboration. StuDos provides a single application surface for discovery and ongoing collaboration rather than relying on disconnected chat groups or personal networks.

### 1.3 Vision and Mission

**Vision:** A student-driven ecosystem where campus communities can discover people, opportunities, and resources.

**Mission:** Help students:

- Present academic and technical identity.
- Discover like-minded peers.
- Share ideas and problems.
- Find teammates and services.
- Exchange study resources.
- Coordinate through messaging and collaboration requests.

### 1.4 Objectives

1. Provide authenticated student profiles.
2. Enable content publishing and discovery.
3. Support idea, project, problem, service, and team workflows.
4. Use Supabase for persistent cloud data, storage, authorization, and realtime updates.
5. Support web, iOS, and Android from one TypeScript codebase.
6. Preserve compatibility with local cache and legacy data sources during V1-to-V2 migration.

### 1.5 Target Users

- College and university students.
- Hackathon and project participants.
- Students seeking technical teammates.
- Students looking for services or offering skills.
- Resource contributors and academic-library users.
- Students discovering AI tools or student discounts.

### 1.6 Core Value Proposition

StuDos combines profile discovery, content sharing, academic resources, service listings, team discovery, and messaging into a student-oriented platform.

### 1.7 Key Differentiators

- Academic identity fields: college, degree, branch, study year, and graduation year.
- Multiple collaboration surfaces: ideas, problems, open roles, projects, and services.
- V2 domain repositories for feature data access.
- Supabase RLS/RPC-based security.
- Mixed V1/V2 compatibility while the application migration is in progress.
- A dedicated VVIT academic library and study-resource workflow.

---

## 2. Features and Functionalities

### 2.1 Authentication

**Status:** Implemented in frontend and Supabase-backed.

- Email/password signup and login.
- Supabase Google OAuth on web and native.
- Password reset and recovery deep links.
- Email verification route and resend support.
- Session persistence using Supabase with AsyncStorage on native and browser storage on web.
- Session restoration and auth-state routing through [src/context/AuthContext.tsx](src/context/AuthContext.tsx).
- Logout and auth callback handling.

**Frontend:** [src/features/auth/screens/AuthScreen.tsx](src/features/auth/screens/AuthScreen.tsx), [src/app/auth-callback.tsx](src/app/auth-callback.tsx), [src/app/reset-password.tsx](src/app/reset-password.tsx), [src/app/verify-email.tsx](src/app/verify-email.tsx).

**Backend:** Supabase Auth; optional FastAPI identity endpoint `GET /api/v1/auth/me`.

**Database:** `auth.users`, `studos_v2.profiles`, `studos_v2.profile_private`, plus auth-related triggers and RPCs.

### 2.2 Student Profiles and Onboarding

**Status:** Implemented, with profile writes guarded by [src/services/v2/core/v2WriteAuthority.ts](src/services/v2/core/v2WriteAuthority.ts).

- Three-step onboarding: academic identity, personal details/photo, skills and links.
- Optional editing route through `?edit=1`.
- College names are retrieved by Supabase institution search.
- Degree, branch, study-year, graduation-year, and duration selectors are available through [src/components/academic/AcademicIdentityFields.tsx](src/components/academic/AcademicIdentityFields.tsx).
- Profile photo upload to private `studos-media` storage.
- Public and private profile fields.
- Portfolio, experience, education, skills, interests, GitHub, LinkedIn, and portfolio links.
- Public profile discovery and follow relationships.
- Profile follow requests for private or restricted profiles.
- Profile report and mute controls.

**Main implementation:** [src/features/profile/screens/ProfileScreen.tsx](src/features/profile/screens/ProfileScreen.tsx), [src/features/auth/screens/OnboardingScreen.tsx](src/features/auth/screens/OnboardingScreen.tsx), [src/features/profile/screens/PublicProfileScreen.tsx](src/features/profile/screens/PublicProfileScreen.tsx), [src/services/shared/profiles/profileService.ts](src/services/shared/profiles/profileService.ts).

**Database/RPCs:** `studos_v2.profiles`, `profile_private`, `profile_skills`, `profile_education_history`, `profile_links`, `save_own_profile`, `can_view_profile`, `read_profile_preview`, follow RPCs.

### 2.3 Community Feed

**Status:** V2 feed is enabled by default unless `EXPO_PUBLIC_V2_HOME_FEED=false`; legacy sources remain for compatibility.

- Unified feed entries for posts, ideas, problems, help requests, services, polls, projects, achievements, team openings, and resources.
- Cursor pagination and pull-to-refresh.
- Feed filtering and search compatibility.
- New content composer.
- Reactions, comments, saves, reports, and sharing.
- Cross-navigation to detail, profile, team, and resource routes.

**Implementation:** [src/features/home/screens/HomeScreen.tsx](src/features/home/screens/HomeScreen.tsx), [src/features/home/components/HomeFeedItem.tsx](src/features/home/components/HomeFeedItem.tsx), [src/components/modals/PostComposerModal.tsx](src/components/modals/PostComposerModal.tsx), [src/services/v2/content/v2FeedRepository.ts](src/services/v2/content/v2FeedRepository.ts).

### 2.4 Posts and Content Publishing

**Status:** Implemented across V2 and legacy/compatibility paths.

Supported content concepts include:

- General posts/stories.
- Ideas.
- Projects/builds.
- Questions/problems.
- Help requests.
- Achievements.
- Services.
- Polls.
- Team openings.
- Study resources.

V2 content is centered on `studos_v2.contents` plus content-type detail tables.

**Implementation:** [src/services/v2/content/v2ContentWriteRepository.ts](src/services/v2/content/v2ContentWriteRepository.ts), [src/services/v2/content/v2PostService.ts](src/services/v2/content/v2PostService.ts), [src/services/postService.ts](src/services/postService.ts).

### 2.5 Ideas and Problem Statements

**Status:** Implemented through V2 repositories and legacy compatibility.

- Browse ideas.
- Submit an idea.
- View idea details.
- Idea stages and collaboration openness.
- Roles needed, problem statement, solution description, target audience, and idea type.
- Save/bookmark ideas.
- Problem/help detail and solutions.
- Submit proposed solutions.
- Problem bounty and agreement fields exist in the V2 contract.

**Routes:** `/ideahub`, `/ideahub/submit`, `/ideahub/[id]`, `/community/[kind]/[id]`, `/v2-content/[id]`.

**Services:** [src/services/v2/discovery/v2IdeaHubRepository.ts](src/services/v2/discovery/v2IdeaHubRepository.ts), [src/services/v2/content/v2TeamOpeningRepository.ts](src/services/v2/content/v2TeamOpeningRepository.ts), [src/services/v2/interactions/v2ProblemInteractionAdapter.ts](src/services/v2/interactions/v2ProblemInteractionAdapter.ts).

### 2.6 Student Discovery and Swipe Matching

**Status:** Implemented using V2 and compatibility discovery sources.

- Connect screen with discovery categories.
- Student/person discovery cards.
- Team opening discovery.
- Open-to-teams profiles.
- Idea, service, and talent discovery.
- Skills and interests.
- Availability and desired collaboration types.
- Institution and academic profile data.

**Implementation:** [src/features/connect/screens/ConnectScreen.tsx](src/features/connect/screens/ConnectScreen.tsx), [src/features/connect/components/ConnectDiscoveryContent.tsx](src/features/connect/components/ConnectDiscoveryContent.tsx), [src/components/discovery/SwipeCardDeck.tsx](src/components/discovery/SwipeCardDeck.tsx), [src/services/v2/discovery/v2SwipeRepository.ts](src/services/v2/discovery/v2SwipeRepository.ts).

**Database:** `open_to_teams_profiles`, `connect_availability`, `connect_recruitment_details`, `institutions`, `institution_memberships`, and profiles.

### 2.7 Teams and Collaboration

**Status:** Partially implemented; team creation/read/open-role flows exist, but team application management is constrained and still needs live verification.

- Create teams or open roles.
- Discover team openings.
- View team detail and member roles.
- Formal team membership structures.
- Collaboration requests on content.
- Accepted collaboration group chats.
- Team invitations.
- Team opening deadlines, format, location, meeting schedule, attendance, and requirements.

**Implementation:** [src/features/teams/screens/TeamDetailScreen.tsx](src/features/teams/screens/TeamDetailScreen.tsx), [src/features/teams/screens/TeamOpeningScreen.tsx](src/features/teams/screens/TeamOpeningScreen.tsx), [src/services/v2/teams/v2TeamRepository.ts](src/services/v2/teams/v2TeamRepository.ts), [src/services/v2/collaboration/v2CollaborationRepository.ts](src/services/v2/collaboration/v2CollaborationRepository.ts).

**Database/RPC:** `teams`, `team_members`, `team_opening_details`, `team_invitations`, `collaboration_requests`, `open_collaboration_group`, `review_collaboration_request`.

### 2.8 Services and Service Requests

**Status:** Implemented for listing and request workflows with V2/legacy source awareness.

- Publish a student service.
- Category, price/pricing model, delivery mode, revisions, deliverables, exclusions, and availability.
- Search and discovery.
- Save a service.
- Send a service interest request.
- Provider can review requests according to available repository/RPC support.
- Service portfolio evidence can reference published content.

**Implementation:** [src/features/services/screens/ServiceDetailScreen.tsx](src/features/services/screens/ServiceDetailScreen.tsx), [src/services/studentServicesService.ts](src/services/studentServicesService.ts), [src/services/v2/services/v2StudentServicesRepository.ts](src/services/v2/services/v2StudentServicesRepository.ts).

### 2.9 Reactions, Comments, Polls, and Saves

**Status:** Implemented in UI and repositories; live parity depends on deployed V2 migration state.

- Reactions on content and comments.
- Threaded comments where supported.
- Comment editing/removal operations.
- Poll creation, poll options, poll closes, visibility, and votes.
- Saved ideas, posts, resources, tools, and content.
- Hidden content and content view history.

**Key files:** [src/features/home/components/V2CommentThread.tsx](src/features/home/components/V2CommentThread.tsx), [src/features/home/screens/PollCreateScreen.tsx](src/features/home/screens/PollCreateScreen.tsx), [src/services/pollService.ts](src/services/pollService.ts), [src/services/v2/interactions/v2InteractionRepository.ts](src/services/v2/interactions/v2InteractionRepository.ts).

### 2.10 Messaging

**Status:** Implemented for direct and room messaging in source; live availability is subject to Supabase chat migrations.

- Conversation inbox and direct conversations.
- Message requests with accept, decline, cancel, block, and request preferences.
- Live Realtime subscription for direct-message events.
- 15-second fallback polling if Realtime interrupts.
- Pagination for older messages.
- Edit/delete for self or everyone.
- Stars, reactions, and pins.
- Read receipts and last-read state.
- Topic chat rooms.
- Collaboration group chat for accepted collaborators.

**Implementation:** [src/features/messaging/screens/ChatDetailScreen.tsx](src/features/messaging/screens/ChatDetailScreen.tsx), [src/features/messaging/screens/ChatRoomsScreen.tsx](src/features/messaging/screens/ChatRoomsScreen.tsx), [src/services/shared/messaging/chatService.ts](src/services/shared/messaging/chatService.ts).

**Database/RPC:** conversations, conversation_members, conversation_requests, messages, user_chat_settings, user_blocks, message action tables, room tables, `create_message_request`, `review_message_request`, `send_conversation_message`, `open_collaboration_group`.

### 2.11 Notifications

**Status:** Implemented with database-backed notification records and database triggers for selected content activity.

- Inbox with unread/read status.
- Reactions, comments, comment reactions, and collaboration request events.
- Target route stored in `target_path`.
- Push setup component exists for native notification integration.

**Implementation:** [src/features/notifications/screens/NotificationsScreen.tsx](src/features/notifications/screens/NotificationsScreen.tsx), [src/services/shared/notifications/notificationService.ts](src/services/shared/notifications/notificationService.ts), [src/components/chat/ChatPush.tsx](src/components/chat/ChatPush.tsx).

### 2.12 Study Hub and PDF Resources

**Status:** Implemented with a mixed legacy/V2 resource path.

- Search and filter student-shared study PDFs.
- Filter by subject, college, degree, study year, semester, and category.
- Upload/share metadata and external PDF links.
- Saved resources.
- Owned-PDF management.
- External Google Drive opening.
- Broken-link reporting.
- PDF reader.

**Implementation:** [src/features/study/screens/StudyScreen.tsx](src/features/study/screens/StudyScreen.tsx), [src/features/study/screens/ResourceDetailScreen.tsx](src/features/study/screens/ResourceDetailScreen.tsx), [src/services/resourceApi.ts](src/services/resourceApi.ts).

### 2.13 VVIT Academic Library

**Status:** Implemented as a database-backed catalog with an external Python importer.

- Catalog browsing by year, semester, subject, category, and search.
- Pagination.
- Database-backed institution and academic metadata.
- Private signed PDF access.
- First-page preview image support.
- React Native WebView/PDF viewer support.
- Incremental importer with SHA-256 duplicate prevention.

**Implementation:** [src/features/study/screens/AcademicLibraryScreen.tsx](src/features/study/screens/AcademicLibraryScreen.tsx), [backend/academic_library/import_academic_pdfs.py](backend/academic_library/import_academic_pdfs.py).

No bundled PDF records are documented in the repository; a source/import must populate the catalog.

### 2.14 Toolkit

**Status:** Implemented as a V2-backed directory.

- Search AI tools.
- Sort by helpfulness or name.
- Bookmark tools.
- Reviews and helpful votes.
- Student discounts.
- Submit or update tools.
- Submit tool offers.
- Saved tools.

**Implementation:** [src/features/toolkit/screens/ToolkitScreen.tsx](src/features/toolkit/screens/ToolkitScreen.tsx), [src/services/v2/toolkit/aiToolRepository.ts](src/services/v2/toolkit/aiToolRepository.ts).

### 2.15 GitHub and LinkedIn

**Status:** GitHub URL/profile and analytics integration are present. LinkedIn is primarily profile-link storage and validation.

- Profile LinkedIn/GitHub/portfolio URL fields.
- Public GitHub repository discovery service.
- GitHub analytics backend:
  - Owner cache read.
  - Temporary analysis.
  - Optional permanent refresh.
  - Publication/hiding.
  - Disconnect.
  - Public analytics with profile/block checks.

**Implementation:** [src/features/profile/services/githubAnalyticsApi.ts](src/features/profile/services/githubAnalyticsApi.ts), [backend/app/modules/github/router.py](backend/app/modules/github/router.py).

### 2.16 Search

**Status:** Implemented.

- Global search route.
- Searches or dispatches across available V2/legacy domains.
- Search history is represented in the generated V2 contract.

**Implementation:** [src/features/search/screens/SearchScreen.tsx](src/features/search/screens/SearchScreen.tsx), [src/utils/globalSearch.ts](src/utils/globalSearch.ts).

### 2.17 Reporting and Issue Feedback

**Status:** Implemented in UI and data services.

- User/content/comment/message/solution/tool/report categories.
- Feedback modal for app issues.
- Supabase issue-report service.
- Moderation action structures in V2 contract.

**Implementation:** [src/components/feedback/ReportIssueModal.tsx](src/components/feedback/ReportIssueModal.tsx), [src/services/issueReportService.ts](src/services/issueReportService.ts).

### 2.18 Leaderboards

**Status:** Not implemented as a confirmed user-facing feature.

No verified leaderboard screen or repository was found in the active source. The README/older code does not provide a completed ranking workflow. This should not be classified as implemented.

---

## 3. System Architecture

### 3.1 High-Level Architecture

```mermaid
flowchart LR
  A["Expo React Native App"] --> B["AuthContext"]
  A --> C["Feature Screens"]
  C --> D["AppContext Compatibility State"]
  C --> E["Shared Services"]
  C --> F["V2 Repositories"]
  E --> G["Supabase Auth"]
  E --> H["Supabase PostgREST"]
  E --> I["Supabase Storage"]
  E --> J["Supabase Realtime"]
  F --> H
  A --> K["FastAPI Backend"]
  K --> G
  K --> H
  K --> L["GitHub API"]
  K --> M["Local Academic PDF Storage"]
  K --> N["PyMuPDF/Resource Processing"]
```

### 3.2 Frontend Architecture

```mermaid
flowchart TD
  R["Expo Router src/app"] --> L["Root Layout"]
  L --> AC["AuthProvider"]
  AC --> AP["AppProvider"]
  AP --> PUSH["ChatPush"]
  R --> T["Tabbed Routes"]
  R --> D["Detail and Modal Routes"]
  T --> HOME["Home"]
  T --> CON["Connect"]
  T --> TOOL["Toolkit"]
  T --> STUDY["Study"]
  T --> PROF["Profile"]
  R --> AUTH["Auth/Onboarding/Recovery"]
  R --> MSG["Messaging"]
  R --> NAV["Search/Settings/Notifications"]
```

- Expo Router provides file-based navigation.
- `src/app/` routes are thin boundaries.
- `src/features/` owns feature screens and feature-local components.
- `src/components/` contains shared UI/discovery/navigation components.
- `src/context/AuthContext.tsx` owns session/profile lifecycle and routing.
- `src/context/AppContext.tsx` is transitional and still owns compatibility datasets.
- `src/services/v2/` contains the primary V2 domain repository layer.
- `src/services/shared/` contains shared Supabase, auth, messaging, notification, profile, and storage integrations.

### 3.3 Backend Architecture

Supabase is the primary application backend. FastAPI supplements it for:

- Health/readiness.
- Auth identity verification.
- GitHub analytics.
- Experience persistence and attachments.
- Portfolio API endpoints.
- Legacy local academic-resource upload/list/detail/page endpoints.

```mermaid
flowchart TD
  F["FastAPI app"] --> MW["CORS / Trusted Hosts / Request ID"]
  MW --> API["/api/v1 API Router"]
  MW --> LEG["/api/resources compatibility API"]
  API --> AUTH["AuthenticatedUser dependency"]
  AUTH --> SB["SupabaseGateway"]
  SB --> POST["Supabase PostgREST"]
  LEG --> RS["Resource Service"]
  RS --> FILE["backend/storage/resources"]
  RS --> PDF["PyMuPDF thumbnails/pages"]
```

### 3.4 Authentication Flow

```mermaid
sequenceDiagram
  participant U as User
  participant App as StuDos App
  participant SB as Supabase Auth
  participant DB as Supabase Postgres
  U->>App: Enter credentials
  App->>SB: signIn/signUp
  SB-->>App: Session or verification state
  App->>App: onAuthStateChange updates session
  App->>DB: Load profiles and private fields
  DB-->>App: Profile and onboarding state
  App-->>U: Tabs or onboarding
```

Auth state changes route users away from auth/start screens. Onboarding is required only when `onboardingCompleted` is false or profile details are incomplete. An explicit onboarding edit route can remain open.

### 3.5 Frontend-to-Data Flow

```mermaid
flowchart LR
  U["UI Event"] --> S["Feature Screen"]
  S --> R["V2 Repository / Shared Service"]
  R --> CL["Supabase JS Client"]
  CL --> AUTH["Auth Header"]
  CL --> PG["Postgres / RPC"]
  PG --> RLS["RLS / Security-definer RPC"]
  RLS --> PG
  PG --> CL
  CL --> R
  R --> S
```

### 3.6 Navigation Structure

The authenticated tab order is:

1. Connect — `/(tabs)/swipe`
2. Home — `/(tabs)/index`
3. Toolkit — `/(tabs)/toolkit`
4. Study — `/(tabs)/study`
5. Profile — `/(tabs)/profile`

The hidden Chat tab remains registered for compatibility. Important standalone routes include `/messages`, `/chat/[id]`, `/chat/room/[id]`, `/notifications`, `/search`, `/settings`, `/profile/connections`, `/profile/follow-requests`, `/teams/*`, `/ideahub/*`, `/academic-library/*`, `/resource/[id]`, `/share-resource`, `/poll/create`, and auth routes.

### 3.7 Third-Party Integrations

| Integration | Purpose | Evidence |
|---|---|---|
| Supabase Auth | User identity and sessions | `src/services/shared/supabase.ts` |
| Supabase Postgres | Application data and RPC | V2 and legacy repositories |
| Supabase Storage | Avatars, content photos, and private attachments | Storage policies and media services |
| Supabase Realtime | Live direct/room messages | `chatService.subscribeMessages` |
| Google OAuth | Social login | Auth screen and callback routes |
| GitHub public API | Profile analytics | FastAPI GitHub module |
| Google Drive | External resource links | Study resource URL validation |
| PDF.js | Web PDF rendering | Academic PDF Web viewer |
| React Native WebView | Native/web PDF display | PDF viewer components |
| Expo Notifications | Push setup | `ChatPush` and Expo plugin |

---

## 4. Technology Stack

| Technology | Version | Purpose | Where Used |
|---|---:|---|---|
| Expo | ~58.1.4 | React Native application platform | Root app/build tooling |
| Expo Router | ~58.1.1 | File-based routing | `src/app/` |
| React | 19.3.0 | UI runtime | Frontend |
| React Native | 0.88.2 | Native UI | iOS/Android |
| React Native Web | ^0.21.2 | Web runtime | Expo web |
| TypeScript | ~6.0.3 | Type-safe frontend | `src/**/*.ts(x)` |
| Supabase JS | ^2.118.0 | Auth/database/storage/realtime | Services |
| AsyncStorage | 2.2.0 | Session and draft cache | Auth and onboarding |
| Expo Image Picker | ~58.0.10 | Profile/content images | Profile and composer |
| Expo Notifications | ~58.1.12 | Push notification integration | App/plugin |
| React Native Gesture Handler | ~3.3.0 | Gesture support | Root layout |
| React Native Reanimated | 4.7.1 | Animation support | Native UI |
| React Native WebView | 14.0.1 | PDF/external content | Academic viewer |
| React Native SVG | 15.16.0 | SVG rendering | UI |
| @react-native-community/datetimepicker | 9.2.1 | Date selection | Poll/profile fields |
| FastAPI | 0.141.1 | Python API | `backend/app/` |
| Uvicorn | 0.52.3 | ASGI server | Backend runtime |
| HTTPX | 0.28.1 | HTTP calls | Supabase/GitHub |
| Pydantic | via FastAPI dependencies | Request/response validation | Backend schemas |
| python-multipart | 0.0.32 | Multipart upload parsing | Resource upload |
| PyMuPDF | 1.26.5 | PDF validation/rendering | Academic resource processing |
| PostgreSQL/Supabase | Not pinned in repo | Database, RLS, RPC, Storage | Cloud backend |
| Docker | Base `python:3.10-slim` | Backend container | [backend/Dockerfile](backend/Dockerfile) |
| ESLint | ^9.39.5 | Frontend lint | ESLint Expo config |

---

## 5. Database Documentation

### 5.1 Database Boundary

Two SQL areas exist:

- [supabase/migrations/](supabase/migrations/) — Supabase/Postgres migration and sync files.
- [src/types/v2Database.generated.ts](src/types/v2Database.generated.ts) — generated V2 Supabase contract.

The repository does not prove that every migration has been applied to the live project. Several migration comments explicitly state that live objects already existed or that a migration must not be replayed.

### 5.2 Core Profile Tables

| Table | Purpose | Important columns | Key/relationships |
|---|---|---|---|
| `studos_v2.profiles` | Canonical public student profile | `id`, `auth_user_id`, names, college, degree, branch, `study_year`, `graduation_year`, bio, skills, interests, avatar URL, links, onboarding flag | `auth_user_id` maps to `auth.users.id`; primary key is `id` |
| `studos_v2.profile_private` | Owner-only private profile fields | `id`, `college_email`, `date_of_birth`, `phone_number` | Owner keyed to Auth user ID |
| `studos_v2.profile_skills` | Profile skill relationships | `user_id`, `skill_id`, `proficiency` | Maps profile user to skills |
| `studos_v2.profile_education_history` | Education history | institution, qualification, field, start/end dates, description, visibility | User-owned |
| `studos_v2.profile_links` | External profile links | `link_type`, `url`, `user_id` | User-owned |
| `studos_v2.profile_portfolio_details` | Portfolio summary | background, strengths, goals, interests, CGPA, education notes | Owner-only snapshot table |
| `studos_v2.profile_portfolio_projects` | Featured portfolio projects | source type/content/GitHub IDs, title, summary, role, technologies, URLs, position, visibility | Owner-owned |
| `studos_v2.profile_experiences` | Experience records | category, title, organization, role, description, dates, credential, visibility, verification | References Auth user, work experience, and content |
| `studos_v2.profile_experience_attachments` | Private experience files | experience ID, owner ID, kind, storage path, filename, MIME, size | Cascades from experience |
| `studos_v2.profile_featured_items` | Profile feature ordering | content ID, position, user ID | Maps content to profile |

### 5.3 Content and Collaboration Tables

| Table | Purpose | Important columns |
|---|---|---|
| `studos_v2.contents` | Base polymorphic content | author, content type, category, title, description, institution, status, visibility, timestamps |
| `studos_v2.idea_details` | Idea metadata | problem/solution, stage, roles, audience, type, collaboration state |
| `studos_v2.project_details` | Project metadata | status, dates, demo/GitHub URLs, roles, collaboration state |
| `studos_v2.achievement_details` | Achievement metadata | achievement type, date, organization, credentials |
| `studos_v2.help_request_details` | Help request metadata | help type, deadline, urgency, resolution state |
| `studos_v2.problem_details` | Problem metadata | domain, difficulty, context, constraints, outcomes, reward/agreement fields |
| `studos_v2.problem_solutions` | Proposed/accepted solutions | author, body, approach, evidence, rewards, delivery estimate, status |
| `studos_v2.resource_details` | Study-resource metadata | resource type, external URL/file ID, institution, subject, degree, year, semester |
| `studos_v2.service_details` | Student service metadata | price, currency, pricing/delivery/revisions, deliverables, exclusions, skills |
| `studos_v2.team_opening_details` | Open role/team event metadata | role, positions, schedule, location, attendance, requirements, team/project fields |
| `studos_v2.collaboration_requests` | Collaboration applications | applicant, content, requested role, message, evidence, acknowledgement, status |
| `studos_v2.content_collaborators` | Accepted content collaborators | content, user, role, joined date |
| `studos_v2.content_links` | External links attached to content | label, link type, URL, position |
| `studos_v2.attachments` | Generic content attachments | storage bucket/path, file metadata, external URL |

### 5.4 Social and Interaction Tables

| Table | Purpose | Important columns |
|---|---|---|
| `reactions` | Content reactions | content ID/type, user, reaction type |
| `comment_reactions` | Reactions on comments | comment, user, reaction |
| `comments` | Content comments | author, content, parent comment, body, status |
| `follows` | Following relationships | follower, following |
| `follow_requests` | Private follow requests | requester, recipient, status |
| `hidden_contents` | Hidden feed records | user, content |
| `bookmarks` | Generic content bookmarks | user, content |
| `content_view_history` | Viewed content history | user, content, last viewed |
| `search_history` | Search queries | user, query, last searched |
| `notifications` | User notifications | recipient, event type, title, body, target path, read state |
| `reports` | Report records | reporter/reported user, content/comment/message/tool/solution, reason, status |
| `moderation_actions` | Moderation results | moderator, report, action, reason |
| `user_blocks` | Blocking | blocker, blocked |
| `user_mutes` | Muting | user, muted user |
| `user_settings` | Account preferences | profile visibility, comments, invitations, preferences |

### 5.5 Messaging Tables

| Table | Purpose | Important columns |
|---|---|---|
| `conversations` | Direct/group conversations | kind/type, created user, direct low/high IDs, title, last message |
| `conversation_members` | Conversation membership | conversation, user, joined/last-read data |
| `conversation_requests` | Direct message requests | requester, recipient, introduction, status, conversation |
| `messages` | Conversation messages | conversation, sender, body/content, client ID, timestamps/deletion |
| `message_stars` | Starred messages | message, user |
| `message_reactions` | Message reactions | message, user, reaction |
| `message_pins` | Pinned messages | conversation, message, pinned-by |
| `message_user_deletions` | Per-user deletion state | message, user, deleted timestamp |
| `chat_rooms` | Topic chat rooms | slug, title, description |
| `user_chat_settings` | Message request preference | user, allow requests |
| `content_group_conversations` | Group chat mapping | content, conversation, owner |

### 5.6 Discovery, Teams, and Services

| Table | Purpose | Important columns |
|---|---|---|
| `institutions` | College institution directory | name, college type, university, location, district, state, AISHE code |
| `institution_memberships` | Student-institution membership | institution, user, verified date |
| `skills` / `tags` / `categories` | Discovery taxonomies | name, normalized name, slug, parent/category links |
| `open_to_teams_profiles` | Team availability profile | headline, introduction, desired roles, skills/interests, collaboration preferences |
| `connect_availability` | Availability discovery | domains, skills, collaboration types, introduction, visibility |
| `connect_invitations` | Student connection invitations | sender, recipient, status |
| `connect_recruitment_details` | Recruitment metadata | team type, domain, roles, stage, tagline |
| `teams` | Formal teams | owner, title, visibility, payload |
| `team_members` | Team membership | team, user, role |
| `team_invitations` | Team invitations | team/opening, sender, recipient, role, status |
| `team_opening_details` | Open team roles | role, positions, schedule, requirements, linked team/content |
| `service_details` | Service listings | pricing, delivery, revisions, deliverables, skills |
| `service_interest_requests` | Requests to providers | requester, service, message, status |
| `service_portfolio_evidence` | Linked evidence | service, evidence content, position |

### 5.7 Toolkit, Poll, and Portfolio Tables

| Table | Purpose | Important columns |
|---|---|---|
| `tools` | AI tool directory | name, slug, description, website, pricing, helpful count, verification |
| `tool_categories` | Tool categories | name, slug |
| `tool_category_links` | Tool/category links | tool, category |
| `tool_offers` | Student discounts | tool, title, eligibility, redemption URL, expiry, verification |
| `tool_reviews` | Tool reviews | tool, author, rating, use case, review text, status |
| `tool_helpful_votes` | Helpful review/tool votes | tool, user |
| `tool_bookmarks` | Saved tools | tool, user |
| `poll_details` | Poll metadata | mode, close date, external URL, result visibility |
| `poll_options` | Poll choices | poll, text, position |
| `poll_votes` | Poll choices by user | poll, option, user |
| `profile_portfolio_details` | Portfolio summary | CGPA, goals, strengths, education notes |
| `profile_portfolio_projects` | Featured projects | source, title, summary, role, technologies, URLs |

### 5.8 Additional Operational Tables

The generated contract also contains:

- `github_portfolio_cache`
- `app_issue_reports`
- `app_change_requests`
- `work_experience`
- `work_completions`
- `work_reviews`
- `work_review_reports`
- `bookmark_collections`
- `bookmark_collection_contents`
- `bookmark_collection_tools`
- `migration_content_map`
- `content_owner_lifecycle`
- `content_skills`
- `content_tags`
- `content_owner_lifecycle`
- `my_*` and `tool_directory`/`tool_review_feed` views or RPC-backed contracts.

Some of these are application tables, while some generated names may be views or contracts. The repository's live catalog is not inspected, so direct presence and ownership should be verified in the target Supabase project.

### 5.9 RLS, Policies, and Authorization

Confirmed migration patterns include:

- Profile directory reads: authenticated users can read approved public profile fields.
- Private profile fields: owner-only RLS.
- Profile writes: owner-checked transactional RPC `save_own_profile`.
- Experience reads/writes: owner checks and direct writes disabled for some clients.
- Attachments: owner-scoped read policies and private storage.
- Chat requests: security-definer RPCs with authenticated execute grants.
- Chat relations: direct relation access remains constrained by RLS.
- Follow relationships: own follow insert/delete and relationship reads.
- Follow requests: recipient/requester operations through RPC.
- Content notification triggers: database triggers insert notifications.
- Collaboration group chat: accepted/requester checks and member synchronization.
- Content photo storage: authenticated insert/read policy migration exists.

The live policy set cannot be confirmed from source migrations alone.

### 5.10 Triggers and Functions

Important migration-defined functions include:

- `initialize_student_profile`
- `sync_student_profile_identity`
- `save_own_profile`
- `create_message_request`
- `review_message_request`
- `cancel_message_request`
- `block_user`
- `mark_conversation_read`
- `edit_message`
- `delete_message_for_everyone`
- `delete_message_for_me`
- `toggle_message_star`
- `toggle_message_reaction`
- `toggle_message_pin`
- `get_follow_counts`
- `set_follow`
- `get_follow_status`
- `read_profile_preview`
- `list_profile_connections`
- `can_view_profile`
- `notify_content_activity`
- `open_collaboration_group`
- `sync_accepted_collaboration_group`
- `add_storage_attachment`
- `submit_collaboration_request`
- `review_collaboration_request`

Relevant triggers include profile identity synchronization and content activity notification triggers.

### 5.11 ER Diagram

```mermaid
erDiagram
  AUTH_USERS ||--o{ PROFILES : maps
  AUTH_USERS ||--|| PROFILE_PRIVATE : owns
  PROFILES ||--o{ PROFILE_SKILLS : has
  PROFILES ||--o{ PROFILE_EDUCATION_HISTORY : has
  PROFILES ||--o{ PROFILE_EXPERIENCES : has
  PROFILES ||--o{ PROFILE_LINKS : has
  PROFILES ||--o{ FOLLOWS : follows
  AUTH_USERS ||--o{ CONTENTS : authors
  CONTENTS ||--o| IDEA_DETAILS : details
  CONTENTS ||--o| PROJECT_DETAILS : details
  CONTENTS ||--o| PROBLEM_DETAILS : details
  CONTENTS ||--o| RESOURCE_DETAILS : details
  CONTENTS ||--o| SERVICE_DETAILS : details
  CONTENTS ||--o| TEAM_OPENING_DETAILS : details
  CONTENTS ||--o{ COMMENTS : has
  CONTENTS ||--o{ REACTIONS : has
  CONTENTS ||--o{ COLLABORATION_REQUESTS : receives
  COLLABORATION_REQUESTS ||--o{ CONTENT_COLLABORATORS : creates
  AUTH_USERS ||--o{ CONVERSATIONS : creates
  CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : has
  CONVERSATIONS ||--o{ MESSAGES : contains
  AUTH_USERS ||--o{ NOTIFICATIONS : receives
  AUTH_USERS ||--o{ FOLLOWS : follower
  PROFILES }o--|| INSTITUTIONS : belongs_to
  TOOLS ||--o{ TOOL_REVIEWS : has
  TOOLS ||--o{ TOOL_OFFERS : offers
  POLL_DETAILS ||--o{ POLL_OPTIONS : contains
  POLL_OPTIONS ||--o{ POLL_VOTES : receives
```

---

## 6. API Documentation

All versioned FastAPI endpoints return common `data`/`meta` envelopes except explicitly legacy academic resource endpoints.

Common success shape:

```json
{
  "data": {},
  "meta": {
    "request_id": "uuid"
  }
}
```

Common error shape:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": []
  },
  "meta": {
    "request_id": "uuid"
  }
}
```

### 6.1 FastAPI Operations

| Endpoint | Method | Purpose | Auth | Success | Failure |
|---|---|---|---|---|---|
| `/health` | GET | Compatibility liveness | No | `{"status":"healthy","service":"..."}` | 500 by middleware on unhandled failure |
| `/api/v1/health` | GET | Versioned health | No | 200 health data | 500 |
| `/api/v1/ready` | GET | Supabase readiness | No | 200 `{ready:true}` | 503 `{ready:false, dependencies:{supabase:"..."}}` |
| `/api/v1/auth/me` | GET | Current Auth identity | Bearer token | 200 `{user_id}` | 401/403/503 |

### 6.2 GitHub Analytics

All endpoints require a Supabase access token.

| Endpoint | Method | Purpose | Request | Response |
|---|---|---|---|---|
| `/api/v1/github/analytics` | GET | Read owner's cached analytics | None | `CachedAnalytics` |
| `/api/v1/github/analyze` | POST | Temporary public-profile analysis | None; uses linked GitHub URL | `CachedAnalytics` |
| `/api/v1/github/analytics/refresh` | POST | Permanent cache refresh | None | `CachedAnalytics`; 503 if writes disabled |
| `/api/v1/github/analytics/publication` | PUT | Publish or hide analytics | `{"published":true|false}` | `CachedAnalytics` |
| `/api/v1/github/analytics` | DELETE | Disconnect GitHub | None | `{removed:true}` |
| `/api/v1/profiles/{profile_user_id}/github/analytics` | GET | Published public analytics | Path profile UUID | `PublicAnalytics` |

Permanent writes require backend configuration and service-role authorization. GitHub cache writes are disabled by default.

### 6.3 Experience API

All endpoints require a Supabase bearer token.

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/v1/experiences/capabilities` | GET | Get write/upload capability flags |
| `/api/v1/experiences` | GET | List owned experiences |
| `/api/v1/experiences/{experience_id}` | GET | Get owned experience |
| `/api/v1/experiences` | POST | Create experience |
| `/api/v1/experiences/{experience_id}` | PATCH | Update experience |
| `/api/v1/experiences/{experience_id}` | DELETE | Delete experience |
| `/api/v1/profiles/{profile_user_id}/experiences` | GET | List public experiences |
| `/api/v1/experiences/{experience_id}/attachments/upload-request` | POST | Create signed upload request |
| `/api/v1/experiences/{experience_id}/attachments/confirm` | POST | Confirm upload |
| `/api/v1/experiences/{experience_id}/attachments/{attachment_id}` | DELETE | Remove attachment |
| `/api/v1/experiences/{experience_id}/attachments/{attachment_id}/download-url` | GET | Get owner download URL |
| `/api/v1/profiles/{profile_user_id}/experiences/{experience_id}/attachments/{attachment_id}/download-url` | GET | Get public download URL after authorization |

Writes/uploads are disabled unless `EXPERIENCE_PERSISTENCE_ENABLED=true` and required tables/bucket/service-role authorization exist.

### 6.4 Portfolio API

| Endpoint | Method | Purpose | Authentication |
|---|---|---|---|
| `/api/v1/portfolio` | GET | Read owner portfolio | Bearer |
| `/api/v1/portfolio/details` | PATCH | Update portfolio details | Bearer |
| `/api/v1/portfolio/projects` | POST | Create featured project | Bearer |
| `/api/v1/portfolio/projects/{project_id}` | PATCH | Update project | Bearer |
| `/api/v1/portfolio/projects/order` | PUT | Reorder projects | Bearer |
| `/api/v1/portfolio/projects/{project_id}` | DELETE | Delete project | Bearer |

Portfolio repository source exists, but several mutation handlers call local service methods and should be treated cautiously until live behavior is verified.

### 6.5 Legacy Academic Resource API

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/resources` | GET | List local processed resources |
| `/api/resources` | POST | Upload a PDF using multipart field `pdf` |
| `/api/resources/{resource_id}` | GET | Get resource metadata |
| `/api/resources/{resource_id}/pages/{page_name}` | GET | Get rendered PDF page |
| `/api/resources/{resource_id}/{kind}` | GET | Get original/thumbnail/page file |

Upload metadata fields: `type`, `title`, `description`, `subject`, `academicYear`, `semester`, `branch`, `uploadedBy`, `createdAt`.

Maximum PDF size is configured as 40 MB by default. Supported upload is multipart `pdf`. Returned errors use `{"error":"..."}` rather than the versioned envelope.

### 6.6 Internal Supabase Function Calls

Internal frontend calls are not HTTP endpoints under FastAPI. Important RPC calls include:

- `save_own_profile`
- `can_view_profile`
- `read_profile_preview`
- `get_follow_status`
- `get_follow_counts`
- `set_follow`
- `list_my_follow_requests`
- `respond_to_follow_request`
- `create_message_request`
- `review_message_request`
- `cancel_message_request`
- `block_user`
- `mark_conversation_read`
- `send_conversation_message`
- `open_collaboration_group`
- `submit_collaboration_request`
- `review_collaboration_request`
- `cast_poll_vote`
- `submit_problem_solution`
- `accept_problem_solution`
- `set_reaction`
- `set_comment_reaction`
- `create_comment`
- `submit_report`

Authentication and RLS apply to these calls. Live RPC signatures should be checked against [src/types/v2Database.generated.ts](src/types/v2Database.generated.ts).

---

## 7. User Workflows

### 7.1 Registration and Login

```mermaid
flowchart TD
  START["Open StuDos"] --> SESSION{"Session exists?"}
  SESSION -->|Yes| PROFILE{"Profile loaded?"}
  PROFILE -->|Complete| TABS["Open authenticated tabs"]
  PROFILE -->|Incomplete| ONBOARD["Open onboarding"]
  SESSION -->|No| WELCOME["Welcome/start page"]
  WELCOME --> SIGNUP["Signup"]
  WELCOME --> LOGIN["Login"]
  SIGNUP --> CREATE["Create account"]
  LOGIN --> AUTH["Validate credentials"]
  CREATE --> VERIFY{"Email verification required?"}
  VERIFY -->|Yes| CHECK["Verify email"]
  VERIFY -->|No| PROFILE
  AUTH --> PROFILE
  CHECK --> LOGIN
```

Google OAuth follows an external-provider callback and the `/auth-callback` route.

### 7.2 Profile Creation

```mermaid
flowchart TD
  P["Authenticated profile incomplete"] --> S1["Step 1: Academic identity"]
  S1 --> COL["Search/select college"]
  COL --> DEG["Select degree"]
  DEG --> BR["Select branch"]
  BR --> YEAR["Select study year"]
  YEAR --> S2["Step 2: Personal details"]
  S2 --> PHOTO["Optional profile photo"]
  PHOTO --> NAME["Name"]
  NAME --> PHONE["Optional private phone"]
  PHONE --> S3["Step 3: Skills and links"]
  S3 --> SAVE["Save profile via save_own_profile"]
  SAVE --> CONFIRM["Reload and confirm onboarding"]
  CONFIRM --> TABS["Open initial Connect tab"]
```

### 7.3 Creating a Post

```mermaid
flowchart TD
  H["Home feed"] --> COMPOSER["Open content composer"]
  COMPOSER --> KIND["Choose content type"]
  KIND --> FIELDS["Enter title, description, media, details"]
  FIELDS --> VIS["Choose visibility"]
  VIS --> V2{"V2 write enabled?"}
  V2 -->|Yes| W2["Submit V2 content"]
  V2 -->|No| W1["Submit compatibility/legacy content"]
  W2 --> REFRESH["Refresh feed/detail"]
  W1 --> REFRESH
  REFRESH --> DETAIL["Open public detail if available"]
```

### 7.4 Discovering Students

```mermaid
flowchart TD
  C["Open Connect"] --> MODE["Choose people/team/service/idea category"]
  MODE --> LOAD["Load discoverable profiles/openings/services"]
  LOAD --> CARD["View discovery card"]
  CARD --> PROFILE["Open public profile"]
  CARD --> REQUEST["Send follow/message/service request"]
  CARD --> SAVE["Save item"]
```

### 7.5 Finding and Starting Collaboration

```mermaid
flowchart TD
  I["Find idea/project/team/service"] --> OPEN["Open detail"]
  OPEN --> CHECK["Check identity and availability"]
  CHECK --> APPLY["Submit collaboration/application/request"]
  APPLY --> PENDING["Pending status"]
  PENDING --> OWNER["Owner reviews request"]
  OWNER -->|Accept| ACCEPT["Status accepted"]
  OWNER -->|Reject| REJECT["Status rejected"]
  ACCEPT --> MEMBER["Create collaborator/member state"]
  MEMBER --> GROUP["Open collaboration group chat"]
```

### 7.6 Direct Messaging

```mermaid
flowchart TD
  P["Open student profile/discovery card"] --> MSG["Start message"]
  MSG --> REQUEST{"Message requests enabled?"}
  REQUEST -->|No| STOP["Messaging unavailable"]
  REQUEST -->|Yes| SEND["Create message request"]
  SEND --> WAIT["Recipient reviews"]
  WAIT -->|Accept| CONV["Create direct conversation"]
  WAIT -->|Decline| CLOSED["Request declined"]
  CONV --> CHAT["Send/read/edit/react/pin message"]
```

### 7.7 Sharing a Study Resource

```mermaid
flowchart TD
  SHARE["Open Share Resource"] --> RIGHTS["Confirm ownership/right to share"]
  RIGHTS --> META["Enter title, subject, college, degree, year, semester"]
  META --> LINK["Add normalized Google Drive link"]
  LINK --> VALID["Validate URL and file metadata"]
  VALID --> SUBMIT["Create resource record"]
  SUBMIT --> FEED["Refresh Study Hub"]
```

---

## 8. UI/UX Documentation

### 8.1 Main Screens

| Area | Main route | Responsibility |
|---|---|---|
| Welcome | `/` | Start/login/signup entry |
| Auth | `/login`, `/signup` | Credentials and Google OAuth |
| Recovery | `/forgot-password`, `/reset-password` | Password reset |
| Onboarding | `/onboarding` | Profile setup/edit |
| Connect | `/(tabs)/swipe` | Student/team/service discovery |
| Home | `/(tabs)/index` | Community feed |
| Toolkit | `/(tabs)/toolkit` | AI tools and discounts |
| Study | `/(tabs)/study` | Study resources and academic library |
| Profile | `/(tabs)/profile` | User portfolio and settings |
| Messaging | `/chat/[id]`, `/chat/room/[id]`, `/messages` | Conversations |
| Notifications | `/notifications` | Activity inbox |
| Search | `/search` | Global search |
| Settings | `/settings`, `/settings/records` | Privacy and app records |

### 8.2 Reusable Components

- UI primitives: `Button`, `Input`, `Card`, `Chip`, `Badge`, `Avatar`, `Skeleton`, `EmptyState`, `SearchField`, `VisibilitySelector`.
- Discovery: `SwipeCardDeck`, `DiscoverySwipeCard`.
- Academic: `AcademicIdentityFields`, `SearchableSelect`, `SearchableMultiSelect`, PDF viewers.
- Home: `HomeFeedItem`, `CommunityRecordComposer`, `CommunityPollCard`, comment/thread components.
- Messaging: inbox and chat components.
- Toolkit: tool cards/review sheets.
- Navigation: shared header and safe-back utilities.

### 8.3 Design System

The active dark palette is defined in [src/constants/theme.ts](src/constants/theme.ts):

- Background: `#0D1017`
- Surface: `#131720`
- Primary: `#C05550`
- Success: `#72C69B`
- Warning: `#E1B66E`
- Error: `#EE8585`
- Text primary: `#F2F3F6`

Spacing, typography, shadows, and border-radius tokens are centralized in the same file.

### 8.4 Responsive Behavior

- Expo Router supports web, iOS, and Android.
- React Native `useWindowDimensions` is used in some screens.
- Web uses a max-width layout for auth and web-specific PDF viewer behavior.
- Tab-bar dimensions use 44/48-point minimums.
- Mobile safe-area providers and keyboard avoiding views are used.

### 8.5 Accessibility

The source includes accessibility labels and roles on many controls, especially buttons, tabs, inputs, alerts, and navigation. The tab bar has accessibility labels. However, repository-wide automated accessibility testing was not found, so full WCAG conformance is not verified.

---

## 9. Security and Privacy

### 9.1 Authentication

- Supabase session handling and PKCE auth flow.
- Native sessions use AsyncStorage.
- Web sessions use browser storage.
- OAuth callback validation.
- Password constraints enforce at least eight characters with uppercase, lowercase, and digit.
- FastAPI validates Supabase Auth user identity and bearer tokens.

### 9.2 Authorization

- Supabase RLS applies to Postgres relations.
- Security-definer RPCs are used for sensitive multi-step operations.
- The backend derives identity from verified Supabase user responses.
- Frontend write-authority flags block selected profile and V2 operations.
- Demo identities are gated from real messaging/service flows.

### 9.3 Database Security

- Private profile fields are separated from public profile fields.
- Direct profile writes are constrained through RPC/direct-write grants.
- Storage objects use private/read-owner policies where documented.
- `service_role` is reserved for backend/trusted migrations and is not a client key.

### 9.4 Input Validation

- Frontend validation for email, passwords, URLs, phone, year, and profile fields.
- FastAPI Pydantic/PDF and request validation.
- URL validation for external GitHub/LinkedIn/portfolio/Drive links.
- PDF size limits and multipart constraints.
- Database check constraints for experience categories, visibility, dates, URLs, and attachment MIME/size.

### 9.5 Secrets Management

Expo public environment variables are public client values:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_STUDOS_API_URL`
- V2 feature flag variables

Backend-only variables include:

- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GITHUB_API_TOKEN`

Never place backend-only values in `EXPO_PUBLIC_*`.

### 9.6 Potential Security Concerns and Required Reviews

1. Live RLS/role/grant parity is not verified against deployed Supabase.
2. Supabase migration application history is not available in the repository.
3. Several write operations have explicit fallback/direct-write logic that needs live negative tests.
4. GitHub analytics permanent writes are disabled by default; production enablement requires staging verification.
5. Experience persistence is disabled by default.
6. Public profile visibility contracts should be validated before enabling public analytics.
7. Notification production for non-content events may require trusted server-side workflows.
8. The legacy local PDF API is unauthenticated in source and should not be treated as a private production document service.
9. Private `studos-media` storage URLs require signed access.

---

## 10. Installation and Setup

### 10.1 Prerequisites

- Node.js 22 or newer.
- npm and package-lock support.
- Python 3.10 or newer for FastAPI/PDF/importer workflows.
- Expo CLI-compatible environment.
- A Supabase project for auth/cloud functionality.
- Android SDK or Xcode only for native builds.

### 10.2 Clone and Install

```powershell
git clone https://github.com/chaitu64/Studos.git
cd Studos
npm ci
```

### 10.3 Frontend Environment

Copy the template:

```powershell
Copy-Item .env.example .env
```

Set public values only:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
EXPO_PUBLIC_STUDOS_API_URL=http://localhost:5001
```

The client rejects Supabase projects unless the project ref matches the configured ref in [src/services/shared/supabase.ts](src/services/shared/supabase.ts).

### 10.4 Start Expo

Web:

```powershell
npm run web
```

Default web URL: `http://localhost:8081`.

Expo development client:

```powershell
npm start
```

Android:

```powershell
npm run android
```

iOS:

```powershell
npm run ios
```

### 10.5 Start Backend

Install backend dependencies:

```powershell
python -m pip install -r backend/requirements.txt
Copy-Item backend/.env.example backend/.env
npm run start:backend
```

Direct Uvicorn command:

```powershell
uvicorn backend.app.main:app --host 127.0.0.1 --port 5001 --reload
```

Backend URL: `http://localhost:5001`.

### 10.6 Backend Environment

Required public or deployment settings include:

```env
ENVIRONMENT=development
HOST=127.0.0.1
PORT=5001
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
ALLOWED_ORIGINS=http://localhost:8081
PUBLIC_API_BASE_URL=http://127.0.0.1:5001
```

Optional:

```env
SUPABASE_SERVICE_ROLE_KEY=
GITHUB_API_TOKEN=
GITHUB_ANALYTICS_WRITES_ENABLED=false
EXPERIENCE_PERSISTENCE_ENABLED=false
GITHUB_ANALYTICS_ANALYSIS_ENABLED=true
GITHUB_ANALYTICS_CACHE_TTL_SECONDS=86400
GITHUB_ANALYTICS_CACHE_MAX_ENTRIES=500
GITHUB_REFRESH_COOLDOWN_SECONDS=900
GITHUB_REQUEST_BUDGET=35
GITHUB_REQUEST_BUDGET_AUTHENTICATED=150
MAX_PDF_UPLOAD_BYTES=41943040
```

Do not commit real secret values.

### 10.7 Supabase Setup

1. Create or select the intended Supabase project.
2. Configure Auth email/password and Google provider.
3. Configure redirect URLs for the app scheme and deployed web origin.
4. Review live migration history and current catalog.
5. Apply migrations only to disposable or reviewed staging projects.
6. Create required private/public storage buckets.
7. Verify RLS and RPC grants.
8. Configure Realtime for chat tables when required.

The repository contains migrations but does not automatically apply them.

### 10.8 Database Migration Guidance

Do not apply migrations blindly.

- Review migration and live schema compatibility.
- Back up the target database.
- Use staging first.
- Inspect migration order and existing live migrations.
- Do not run `backend/migrations/001_studos_social.sql`.
- Preserve destructive migrations such as migration 015 for explicit approval.
- `20261215000000_profile_portfolio_v2_schema_snapshot.sql` is documentation-only.
- Experience migration 15133402 explicitly restores a live object and should not be replayed on the live project.

### 10.9 Build and Typecheck

```powershell
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export --platform web
```

---

## 11. Testing and Quality Assurance

### 11.1 Existing Test Framework

Backend tests use Python `unittest`.

Frontend test framework: Not confirmed. No active frontend unit or Jest/Vitest test files were found in the repository source.

The package scripts do not define `test`; the README has a generic test instruction that is not backed by a package script.

### 11.2 Backend Test Files

| Test file | Coverage area |
|---|---|
| `backend/tests/test_backend_foundation.py` | API foundation, health/readiness, request/error behavior |
| `backend/tests/test_experience.py` | Experience persistence and attachments |
| `backend/tests/test_github_analytics.py` | GitHub analytics and cache behavior |
| `backend/tests/test_portfolio.py` | Portfolio service |
| `backend/test_index_study_resources.py` | Study-resource indexing |
| `backend/academic_library/test_import_academic_pdfs.py` | Academic PDF importer |

Run backend tests:

```powershell
python -m unittest discover -s backend -t . -p "test_*.py" -v
```

### 11.3 Validation Procedures

Recommended source-level validation:

```powershell
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export --platform web
```

Live integration testing should use disposable staging accounts and an explicitly disposable Supabase project. The README warns against production credentials and data-bearing development projects.

### 11.4 Known Bugs and Limitations

- Live Supabase schema parity is not verified.
- Some team opening application flows are UI placeholders or await secure backend verification.
- Contribution points/leaderboard production workflows are not verified.
- Legacy and V2 readers coexist.
- `AppContext` remains transitional.
- Profile updates contain fallback/direct-update behavior that should be tested after migrations.
- Experience persistence and permanent GitHub cache refresh are disabled by default.
- Legacy PDF API is local rather than a cloud replacement.
- Frontend automated test coverage was not found.
- Native OAuth and push behavior require native runtime testing.
- Opportunities routes remain compatibility placeholders even though Opportunities is retired.

---

## 12. Deployment and Infrastructure

### 12.1 Hosting

- Expo web/native build configuration is in [app.json](app.json).
- No hosting-specific Expo/EAS workflow was found.
- No Docker Compose or CI workflow was found.
- The backend Dockerfile builds the FastAPI service from repository root.
- No hosting target or production Supabase deployment manifest is confirmed.

### 12.2 Frontend Build

Expo web export:

```powershell
npx expo export --platform web
```

Native builds use:

```powershell
npx expo run:android
npx expo run:ios
```

The Android package is `com.harini1806.studosapp`.

### 12.3 Backend Docker Deployment

From repository root:

```powershell
docker build -f backend/Dockerfile -t studos-backend .
docker run --env-file backend/.env -p 5001:5001 studos-backend
```

The container uses Python 3.10 and Uvicorn. Persist or externally manage local PDF storage for the compatibility API.

### 12.4 Environment Configuration

Production frontend:

- Set public Supabase URL and publishable/anon key.
- Set `EXPO_PUBLIC_STUDOS_API_URL` to an HTTPS backend origin.
- Set V2 rollback flags only after verifying production data parity.

Production backend:

- Set `ENVIRONMENT=production`.
- Set exact CORS origins and allowed hosts.
- Set Supabase URL and publishable key.
- Keep service-role/GitHub credentials in deployment secrets.
- Disable API docs in production.
- Verify `/api/v1/ready`.

### 12.5 Deployment Workflow

```mermaid
flowchart TD
  DEV["Code review"] --> TEST["Typecheck/lint/test/export"]
  TEST --> STAGE["Deploy to disposable staging"]
  STAGE --> DB["Review/apply approved migrations"]
  DB --> SMOKE["Run auth/RLS/chat/feed smoke tests"]
  SMOKE --> PROD["Deploy frontend/backend"]
  PROD --> READY["Check backend readiness"]
  READY --> MON["Monitor logs/errors"]
```

---

## 13. Current Implementation Status

| Status | Functionality | Evidence / caveat |
|---|---|---|
| Fully implemented | Welcome/login/signup/auth callbacks/password reset | Supabase auth and AuthContext |
| Fully implemented | Public/owner profile reading and editing through RPC | Profile repository and migration |
| Fully implemented | Academic identity fields and institution search | Profile/onboarding components and institution service |
| Fully implemented | V2/V1 community feed and content composers | Home and V2 repositories |
| Fully implemented | Posts, ideas, problems, help, projects, polls UI | Screen/service code |
| Fully implemented | Reactions/comments/saves source-aware flows | Interaction repository |
| Fully implemented | Direct-chat UI and Realtime fallback | Chat service/screen |
| Fully implemented | Notifications UI and content notification triggers | Notification service/migration |
| Fully implemented | Study Hub search/filter/resource save/share | Study resource services |
| Fully implemented | VVIT academic catalog screens/importer | Academic repository/importer |
| Fully implemented | Toolkit AI tools, discounts, bookmarks/reviews | Toolkit repositories/screens |
| Fully implemented | GitHub analytics backend; temporary analysis | GitHub module |
| Partially implemented | Team creation, open roles, collaborations | Live application/RLS verification needed |
| Partially implemented | Services and interest requests | V2/legacy source behavior |
| Partially implemented | Poll creation, voting, result display | Poll migration/contracts need live verification |
| Partially implemented | Public profile privacy/follow requests | Migration and UI source exists |
| Partially implemented | Experience CRUD/private attachments | Disabled by default |
| Partially implemented | Portfolio CRUD | Migration-backed but some backend mutations incomplete |
| UI-only/mock implementation | Any demo student/team identity remains display-only | Explicit demo capability gates exist |
| UI-only/mock implementation | Legacy user-facing placeholder states for unavailable team requests | Code has explicit unavailable errors |
| Planned/not implemented | Leaderboard/ranking | No confirmed implementation |
| Planned/not implemented | Contribution-point award workflow | README says trusted server workflow is required |
| Planned/not implemented | Owner reviewed AI-tool moderation workflow | Directory exists; moderation status contract exists |
| Broken or requiring investigation | Live Supabase migration parity | No live catalog/previous migration application verified |
| Broken or requiring investigation | Permanent GitHub cache refresh | Disabled until staging persistence verification |
| Broken or requiring investigation | Team applications/chat RPC PGRST205/PGRST migration state | Readme explicitly says run diagnostic |
| Broken or requiring investigation | Cloud availability if Supabase configuration/readiness fails | App reports configuration/network errors |

---

## 14. Future Scope

These are recommendations based on the repository, not implemented features:

1. Complete V1/V2 migration and remove compatibility branches only after parity testing.
2. Establish a verified migration baseline and applied-migration catalog.
3. Move production mutations to owner-checked RPCs or trusted backend services.
4. Add trusted leaderboards and contribution-point award services.
5. Add complete team application workflows with server-side role/member lifecycle.
6. Add comprehensive profile verification and institution verification.
7. Complete poll, comment, solution, and work-review mutation paths.
8. Add automated frontend unit, integration, and E2E tests.
9. Add CI for typecheck, lint, backend tests, Expo web export, Docker build, and migration validation.
10. Add native OAuth and push notification E2E coverage.
11. Add moderation/admin consoles and moderation queues.
12. Add content reporting SLA and trusted review workflows.
13. Improve analytics and search ranking.
14. Add production observability, tracing, and centralized logging.
15. Add error boundaries and offline-state UI across every network feature.
16. Add explicit privacy controls for portfolio, education, contact, and activity.
17. Move the local PDF API to authenticated storage-backed production APIs if needed.
18. Add end-to-end social graph, following, blocking, muting, and private-profile tests.
19. Add database schema snapshots tied to release versions.
20. Document EAS or other native deployment pipelines.

---

## 15. Conclusion

StuDos is an Expo Router/React Native student collaboration application with Supabase as the primary backend and a FastAPI service for compatibility and server-side operations. It implements authentication, profiles, feed/content publishing, interactions, discovery, teams, services, messaging, notifications, study resources, an academic library, and a toolkit.

The architecture is in a migration phase: V2 repositories and feature flags coexist with legacy/V1 compatibility services and `AppContext` state. This makes historical data and routes usable, but also creates the need for live Supabase migration verification, RLS/RPC testing, and staged source parity checks.

The repository contains substantial implementation and security-oriented migration work. Deployment should remain staging-first until the live database, feature flags, storage policies, chat schema, profile RPCs, and backend persistence capabilities are verified.

