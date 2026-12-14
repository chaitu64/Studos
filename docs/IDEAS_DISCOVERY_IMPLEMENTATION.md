# Ideas in Connect Discovery

## Implementation

Extended the canonical `/(tabs)/swipe` route. The page now defaults to **Ideas** and contains Ideas, Open Roles, Find Talent, and Services. Existing route parameters for Services (`find`/`services`), Open Roles (`roles`/`teammates`), and Find Talent (`talent`/`people`) continue to select their former categories.

Ideas use the existing `SwipeCardDeck` and `v2IdeaHubRepository`, not a separate swipe engine or parallel detail route. The card displays database-backed category, idea type, stage, owner, description, problem, solution, collaboration state, roles, and audience when present. Pass is local to the session; Discuss opens the established `/ideahub/[id]?source=v2` route, which redirects to the canonical V2 content detail with comments, replies, reactions, bookmarks, and collaboration controls.

Contribution opens a message and optional role composer. Before submit, it rechecks current collaboration availability and existing request status, then calls the existing `submit_collaboration_request` through `v2CollaborationRepository`. Pending/accepted requests and closed collaboration are disabled. The repository's existing write-approval gate remains in force; an accepted request does not automatically add a collaborator.

Search and category filters are applied through paginated discovery. The V2 repository queries only published, public, nondeleted ideas, excludes the authenticated user's own ideas, maps data from `contents` and `idea_details`, and relies on existing RLS for authorized profile and relationship reads. Cursor pagination uses the existing published timestamp and ID ordering, and deduplicates cards in the current loaded deck.

The existing Create menu now offers Post Idea, Create Team, Open to Teams, and Add Service. Post Idea opens the current form in its V2 mode. The verified `roles_needed` field is now included in V2 idea creation.

## Verified database contract and migration

Read-only inspection of the connected Supabase project confirmed that `studos_v2.create_content` currently allows `idea_type`, `problem_statement`, `proposed_solution`, `target_audience`, `stage`, and `collaboration_open`, but rejects `roles_needed`, even though that column exists in `idea_details` and generated types. A narrow migration, `supabase/migrations/20261214110000_idea_roles_in_create_content.sql`, extends the existing function allowlist and validates up to 30 nonempty roles (maximum 120 characters each). It does not add tables, alter RPC signatures, or change RLS. **The migration is prepared but has not been applied.** Until deployed, publishing an idea with roles may be rejected by the deployed RPC. Ideas without roles continue to use the existing V2 creation path.

No new database tables were created. No database writes or schema changes were made during implementation.

## Components and routes

- Reused: `SwipeCardDeck`, `v2IdeaHubRepository`, `v2CollaborationRepository`, `/ideahub/[id]`, `/v2-content/[id]`, `V2CommentThread`, `V2CollaborationPanel`, and the existing `/ideahub/submit` form.
- Added: `src/components/ideas/IdeasDiscovery.tsx`.
- Modified: `ServiceMarketplace`, `ConnectExperience`, `v2IdeaHubRepository`, and `/ideahub/submit`.
- No duplicate routes, detail pages, repositories, or database tables added.

## Validation

- `npx tsc --noEmit`: PASS after final changes.
- `npm run lint`: PASS with two pre-existing unused-setter warnings in `ConnectExperience.tsx`.
- `npx expo export --platform web`: PASS.
- `npx expo-doctor`: 1 check failed because the Expo config schema check could not reach the Expo API (`fetch failed`); remaining checks did not report issues.
- Authenticated interactive tests for idea reads, comments, contribution request persistence/duplicates, and owner request review: NOT RUN. No device/browser session or reachable disposable authenticated environment was available. The contribution RPC remains behind its existing write approval gate.
