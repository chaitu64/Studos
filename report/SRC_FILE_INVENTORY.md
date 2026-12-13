# `src/` File Structure

Generated from the current `src/` directory. This document lists paths only.

```text
src/
├── app/
│   ├── (tabs)/
│   │   ├── _layout.tsx
│   │   ├── chat.tsx
│   │   ├── explore.tsx
│   │   ├── index.tsx
│   │   ├── profile.tsx
│   │   ├── study.tsx
│   │   └── swipe.tsx
│   ├── academic-library/
│   │   ├── viewer/
│   │   │   └── [id].tsx
│   │   ├── [id].tsx
│   │   └── index.tsx
│   ├── chat/
│   │   ├── room/
│   │   │   └── [id].tsx
│   │   └── [id].tsx
│   ├── chat-rooms/
│   │   └── index.tsx
│   ├── community/
│   │   └── [kind]/
│   │       └── [id].tsx
│   ├── ideahub/
│   │   ├── [id].tsx
│   │   └── submit.tsx
│   ├── leaderboard/
│   ├── notifications/
│   │   └── index.tsx
│   ├── opportunities/
│   │   └── [id].tsx
│   ├── poll/
│   │   └── create.tsx
│   ├── post/
│   │   └── [id].tsx
│   ├── profile/
│   │   └── add-work.tsx
│   ├── resource/
│   │   └── [id].tsx
│   ├── search/
│   │   └── index.tsx
│   ├── service/
│   │   └── [id].tsx
│   ├── settings/
│   │   └── index.tsx
│   ├── student/
│   │   └── [type]/
│   │       └── [id].tsx
│   ├── team-opening/
│   │   └── [id].tsx
│   ├── teams/
│   │   ├── [id].tsx
│   │   ├── create.tsx
│   │   └── index.tsx
│   ├── toolkit/
│   │   ├── [id].tsx
│   │   ├── index.tsx
│   │   ├── saved.tsx
│   │   └── submit.tsx
│   ├── v2-content/
│   │   └── [id].tsx
│   ├── _layout.tsx
│   ├── auth-callback.tsx
│   ├── forgot-password.tsx
│   ├── index.tsx
│   ├── login.tsx
│   ├── messages.tsx
│   ├── onboarding.tsx
│   ├── reset-password.tsx
│   ├── share-resource.tsx
│   ├── signup.tsx
│   └── verify-email.tsx
├── components/
│   ├── academic/
│   │   ├── AcademicIdentityFields.tsx
│   │   ├── PdfViewer.native.tsx
│   │   ├── PdfViewer.tsx
│   │   ├── PdfViewer.web.tsx
│   │   ├── SearchableMultiSelect.tsx
│   │   └── SearchableSelect.tsx
│   ├── auth/
│   │   └── AuthScreen.tsx
│   ├── cards/
│   │   ├── DiscoverySwipeCard.tsx
│   │   ├── OpportunityCard.tsx
│   │   └── TeamCard.tsx
│   ├── chat/
│   │   └── ChatPush.tsx
│   ├── collaboration/
│   │   ├── V2CollaborationPanel.tsx
│   │   └── V2TeamSummary.tsx
│   ├── connect/
│   │   └── ConnectExperience.tsx
│   ├── feedback/
│   │   └── ReportIssueModal.tsx
│   ├── home/
│   │   ├── CommunityPollCard.tsx
│   │   ├── CommunityRecordComposer.tsx
│   │   ├── DrivePdfPreview.tsx
│   │   ├── FeedLoadingState.tsx
│   │   ├── HomeFeedItem.tsx
│   │   ├── ResourceCard.tsx
│   │   ├── V2CommentThread.tsx
│   │   └── V2ProblemSolutions.tsx
│   ├── messaging/
│   │   └── InboxComponents.tsx
│   ├── modals/
│   │   ├── PostComposerModal.tsx
│   │   └── postComposerUtils.ts
│   ├── navigation/
│   │   └── Header.tsx
│   ├── opportunities/
│   │   └── OpportunityDescription.tsx
│   ├── poll/
│   │   ├── PollCloseDateField.native.tsx
│   │   ├── PollCloseDateField.tsx
│   │   ├── PollCloseDateField.web.tsx
│   │   └── pollComposerUtils.ts
│   ├── toolkit/
│   │   └── ToolkitToolCard.tsx
│   └── ui/
│       ├── Avatar.tsx
│       ├── Badge.tsx
│       ├── Button.tsx
│       ├── Card.tsx
│       ├── Chip.tsx
│       ├── EmptyState.tsx
│       ├── Input.tsx
│       ├── SearchField.tsx
│       ├── ServiceCategoryPicker.tsx
│       ├── Skeleton.tsx
│       ├── SuggestedChips.tsx
│       └── VisibilitySelector.tsx
├── constants/
│   ├── detailTheme.ts
│   └── theme.ts
├── context/
│   ├── AppContext.tsx
│   ├── AuthContext.tsx
│   └── authLifecycle.ts
├── data/
│   ├── academicCatalog.ts
│   └── profileOptions.ts
├── hooks/
│   └── v2/
│       ├── useV2Collaboration.ts
│       ├── useV2Interactions.ts
│       ├── useV2Team.ts
│       └── useV2Toolkit.ts
├── navigation/
│   ├── resourceReader.ts
│   └── safeBack.ts
├── services/
│   ├── shared/
│   │   ├── academic/
│   │   │   └── academicPdfService.ts
│   │   ├── auth/
│   │   │   ├── authCallbackUrl.ts
│   │   │   └── authService.ts
│   │   ├── events/
│   │   │   ├── savedContentEvents.ts
│   │   │   └── studyResourceEvents.ts
│   │   ├── institutions/
│   │   │   └── institutionService.ts
│   │   ├── messaging/
│   │   │   ├── chatService.ts
│   │   │   └── inboxFilters.ts
│   │   ├── notifications/
│   │   │   └── notificationService.ts
│   │   ├── opportunities/
│   │   │   ├── opportunityUtils.ts
│   │   │   └── unstopService.ts
│   │   ├── profiles/
│   │   │   ├── githubRepositoryService.ts
│   │   │   ├── profileMediaService.ts
│   │   │   ├── profileService.ts
│   │   │   └── studentIdentity.ts
│   │   ├── storage/
│   │   │   ├── driveUrl.ts
│   │   │   └── postMediaService.ts
│   │   ├── dataService.ts
│   │   └── supabase.ts
│   ├── v2/
│   │   ├── academic/
│   │   │   ├── v2AcademicResourceAdapter.ts
│   │   │   └── v2AcademicResourceRepository.ts
│   │   ├── collaboration/
│   │   │   ├── v2CollaborationAdapter.ts
│   │   │   ├── v2CollaborationFlags.ts
│   │   │   └── v2CollaborationRepository.ts
│   │   ├── content/
│   │   │   ├── v2ContentWriteRepository.ts
│   │   │   ├── v2FeedAdapter.ts
│   │   │   └── v2FeedRepository.ts
│   │   ├── core/
│   │   │   ├── v2Diagnostics.ts
│   │   │   ├── v2FeatureFlags.ts
│   │   │   ├── v2ReadRepository.ts
│   │   │   └── v2WriteAuthority.ts
│   │   ├── discovery/
│   │   │   ├── v2IdeaHubRepository.ts
│   │   │   └── v2SwipeRepository.ts
│   │   ├── interactions/
│   │   │   ├── v2InteractionAdapter.ts
│   │   │   └── v2InteractionRepository.ts
│   │   ├── profile/
│   │   │   └── v2ProfileRepository.ts
│   │   ├── teams/
│   │   │   └── v2TeamRepository.ts
│   │   └── toolkit/
│   │       ├── v2ToolkitAdapter.ts
│   │       ├── v2ToolkitFlags.ts
│   │       └── v2ToolkitRepository.ts
│   ├── contentReconciliation.ts
│   ├── homeDiscoveryData.ts
│   ├── ideasService.ts
│   ├── issueReportService.ts
│   ├── pollService.ts
│   ├── postService.ts
│   ├── problemInteractionService.ts
│   ├── resourceApi.ts
│   ├── sharedContentService.ts
│   ├── studentCommunityService.ts
│   ├── studentDirectoryService.ts
│   ├── studentIdeaBookmarksService.ts
│   ├── studentServicesService.ts
│   ├── studyHubPdf.ts
│   └── studyResourceLinkValidation.ts
├── types/
│   ├── database.ts
│   ├── index.ts
│   └── issueReport.ts
└── utils/
    ├── confirmDestructiveAction.ts
    ├── connectSearch.ts
    ├── globalSearch.ts
    ├── ideaContent.ts
    ├── ideaSubmission.ts
    ├── institutionDisplay.ts
    ├── issueReportUtils.ts
    ├── notificationTime.ts
    ├── opportunityText.ts
    ├── performanceTrace.ts
    ├── resourceDetail.ts
    ├── savedContentErrors.ts
    ├── serviceListing.ts
    ├── studentName.ts
    └── studyResourceCategories.ts
```

Total: 177 files.
## Database and RPC source map

This section identifies the database source used by the service functions in `src/`. “V1/legacy” means the legacy application tables or RPCs on the public PostgREST schema. “Shared public” means retained infrastructure such as Auth, profiles, institutions, teams, messaging, and opportunities. V2 means the `studos_v2` schema. These labels describe current source code, not production cutover status.

### V2 (`studos_v2`)

| Service path | Database usage and functions |
|---|---|
| `services/v2/core/v2ReadRepository.ts` | Selects the `studos_v2` schema on the existing authenticated Supabase client. |
| `services/v2/content/v2FeedRepository.ts` | Reads V2 contents and subtype tables; RPCs: `get_content_engagement`, `get_poll_results`. |
| `services/v2/content/v2ContentWriteRepository.ts` | Content create/publish/edit/remove; RPCs: `create_content`, `set_content_metadata`, `add_external_attachment`, `publish_content`, `edit_content`, `remove_content`. |
| `services/v2/interactions/v2InteractionRepository.ts` | V2 reactions, bookmarks, comments, comment reactions, polls, problem solutions and aggregates; RPCs: `set_reaction`, `set_bookmark`, `create_comment`, `edit_comment`, `remove_comment`, `set_comment_reaction`, `cast_poll_vote`, `get_poll_results`, `get_content_engagement`, `submit_problem_solution`, `accept_problem_solution`. |
| `services/v2/collaboration/v2CollaborationRepository.ts` | V2 collaboration status, incoming/outgoing requests and confirmed collaborators; RPCs: `submit_collaboration_request`, `review_collaboration_request`, `withdraw_collaboration_request`. |
| `services/v2/teams/v2TeamRepository.ts` | Reads V2 team memberships and openings. Unsupported write operations are guarded; inspect the repository before assuming a write RPC exists. |
| `services/v2/academic/v2AcademicResourceRepository.ts` | V2 academic-resource reads. Upload/write paths also use shared Storage where configured. |
| `services/v2/profile/v2ProfileRepository.ts` | V2 authored content and portfolio relationship reads; retained public profile records are read from shared public infrastructure. |
| `services/v2/discovery/v2IdeaHubRepository.ts`, `services/v2/discovery/v2SwipeRepository.ts` | V2 ideas, projects, team openings, tags, skills and related discovery reads. |
| `services/v2/toolkit/v2ToolkitRepository.ts` | V2 tools, categories, offers, reviews and bookmarks; RPCs: `submit_tool`, `submit_tool_review`, `set_tool_bookmark`, `submit_report`. Mutations depend on their feature/write gates. |
| `services/v2/core/v2Diagnostics.ts` | Development-only V2 schema and session probes; includes `get_poll_results` read probe. |

### Legacy V1 application tables and RPCs still present in `src/`

| Service path | Legacy database usage |
|---|---|
| `services/postService.ts` | Public-schema legacy `posts`, `post_likes`, `post_comments`, `saved_posts`, and related post CRUD/interactions. |
| `services/ideasService.ts`, `services/studentIdeaBookmarksService.ts` | Legacy `ideas`, `idea_sparks`, `idea_comments`, `idea_requests`, `idea_collaborators`, and `idea_saves`. |
| `services/pollService.ts` | Legacy poll path, including public RPCs `get_community_poll` and `create_community_poll`, plus legacy poll tables/votes. |
| `services/studentCommunityService.ts` | Legacy problems, help requests, team openings, suggestions, votes, saves, and related community records. |
| `services/problemInteractionService.ts` | Legacy problem engagement RPC `get_problem_engagement` and public-schema problem votes/saves/suggestions. |
| `services/studentServicesService.ts` | Legacy public-schema services and service saves. |
| `services/sharedContentService.ts` | Legacy/shared team application workflow, including public RPC `respond_to_team_application_021`. |
| `services/resourceApi.ts`, `services/studyHubPdf.ts`, `services/shared/academic/academicPdfService.ts` | Resource access has both V2 and retained legacy/public sources depending on feature flags and resource identity. Check each caller's explicit source selection. |

### Shared public infrastructure (not classified as V1 content)

| Service path | Shared source and RPCs |
|---|---|
| `services/shared/supabase.ts` | The single authenticated Supabase client; schema-specific V2 access is selected by the V2 repository boundary. |
| `services/shared/auth/authService.ts`, `services/shared/profiles/profileService.ts` | Supabase Auth and retained `public.profiles`; profile RPCs include `ensure_student_profile` and `save_student_profile`. |
| `services/shared/institutions/institutionService.ts` | Retained `public.institutions`. |
| `services/shared/messaging/chatService.ts` | Retained shared messaging tables and RPCs: `chat_inbox_activity`, `direct_chat_contact_status`, `request_direct_conversation`, `respond_to_conversation_request`, `cancel_conversation_request`, `set_chat_request_preference`, `block_chat_user`, `send_chat_message_029`, `mark_chat_read`. |
| `services/shared/opportunities/unstopService.ts` | Existing opportunity provider/backend integration, not V2 social content. |
| `services/shared/notifications/notificationService.ts` | Existing shared/legacy notification source; it is not the V2 content notification system. |
| `services/shared/storage/postMediaService.ts`, `services/shared/profiles/profileMediaService.ts` | Supabase Storage and retained media infrastructure, subject to the configured policies. |

### Database source cautions

A service can call V2 and still read retained public profiles, institutions, teams, Storage, messaging, or opportunities. Those shared reads do not make its V2 content operation a V1 operation. Some legacy service modules remain in the tree and are still reachable when their legacy route/flag branch is selected; this inventory does not claim V2 is the only runtime source application-wide. Feature flags, explicit source adapters, and caller routes determine the active path. The table above lists named RPC calls found under `src/services`; ordinary `.from(...)` table queries are summarized by service domain rather than exhaustively enumerated.
