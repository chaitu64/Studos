# V1 / V2 architecture and runtime-path audit

## Feature-first implementation update — 2026-12-14

Moved 45 existing screen/component modules into `src/features/` ownership folders or shared `src/components/discovery/`; preserved 26 Expo Router route wrappers at existing paths. Home, Connect, Ideas, Teams, Services, Study, Profile, Messaging, Notifications, Search, Auth and Toolkit now have feature-owned screen paths. V2 repositories and the single shared Supabase client remain under `src/services/`; the V2 repo layer is cross-consumed and contains pre-existing user edits. `AppContext` still contains multiple feature datasets and is a known staged-migration item. No queries, schema, RLS contracts, or database types were changed.

## Summary

V2 is an active implementation, but V2-only status is **not proven**. `src/services/v2/core/v2FeatureFlags.ts` sets read flags on by default unless the corresponding `EXPO_PUBLIC_*` variable equals `false`; the same source explicitly describes rollback switches. Local `.env` values are not reproduced here. Auth, storage, chat, notifications, and profile infrastructure span shared code and must not be mislabeled V1 merely because they use Supabase `public` relations.

| Feature | Active implementation / source | Legacy or mixed dependency | Classification and next step |
|---|---|---|---|
| Auth/onboarding | `AuthContext`, `authService`, `profileService`, Supabase client | Shared Auth and profile schemas are not V1 by name | KEEP; distinguish shared infrastructure from application data |
| Home/feed | `src/app/(tabs)/index.tsx`; V2 feed/content repositories when flags on | `postService`, AppContext and source-aware detail/composer paths | LEGACY V1 / BLOCKED; confirm production flags and all kind parity |
| Ideas | `v2IdeaHubRepository`, `IdeasDiscovery`, V2 collaboration; `ideahub` routes | `ideasService`, bookmarks, `AppContext`, V1 detail branch | MIXED; migrate each reachable detail/comment/save/request path before removal |
| Services | `studentServicesService` delegates V2 listing repository; Connect and service detail | Source `legacy` branches, Home/profile and contact/save logic | MIXED; retain historical-record compatibility until old IDs and behavior verified |
| Open Roles/Teams | V2 `v2TeamRepository`, opening repository and Connect screens | `sharedContentService`, `TeamListing`, `AppContext`, older `teams/create` route | MIXED; verify all management/apply paths and exact route ownership |
| Find Talent/Open to Teams | V2 `v2OpenToTeamsRepository`; V2 profile directory | Shared profile types/context and message request flow | V2 reads with shared infra; preserve privacy and invitation contracts |
| Projects/profile | V2 profile/content repositories | `postService`, legacy `add-work`, `UserProfile` model and source dispatch | BLOCKED pending work CRUD parity |
| Interactions | V2 interaction repository and V2 card/thread components | legacy likes/comments/bookmarks and gated UI fallbacks | MIXED; verify each mutation and data source before deletion |
| Polls | V2 content/feed paths plus poll UI | `pollService`, legacy routes/contract branches | BLOCKED until poll detail, vote and result contracts all match |
| Problems/help | V2 problem components/repositories are emerging; latest files are untracked in this worktree | Legacy `community/[kind]/[id]`, context and service operations | NEEDS REVIEW; untracked implementation is not evidence of complete migration |
| Academic resources | V2 academic resource repositories and feature flags | `resourceApi`, local/legacy Study Hub records, shared storage | MIXED; migration and PDF access require separate compatibility verification |
| Toolkit | `src/features/toolkit`, V2 repository/flags | read-only/approval gates and shared profiles/auth | KEEP; do not infer unused from hidden feature settings |
| Messaging/notifications | shared chat services, notification service, Auth/Storage | `AppContext` and mixed database generations | KEEP shared infrastructure; schema use alone does not mean V1 |
| Opportunities | Explore, context/data service and Unstop backend | External legacy source and cache | OBSOLETE FEATURE by product intent but actively wired; blocked from safe deletion |

## Concrete compatibility indicators

- `src/app/(tabs)/index.tsx` branches on `V2_HOME_FEED` and `V2_IDEA_HUB`, calls V2 publish paths, and retains service/legacy source handling.
- `src/app/(tabs)/profile.tsx` aggregates V2 saved content alongside legacy idea/service/help/resource sources and switches rendering based on V2 flags.
- `src/app/search/index.tsx` aggregates multiple source repositories and routes by `source`/content kind.
- `src/context/AppContext.tsx` owns legacy-shaped arrays and dispatches route-conditioned loads; V2 home is skipped only when the home flag is enabled, while ideas/teams/opportunities still have compatibility service loads.
- `src/services/v2/core/v2FeatureFlags.ts` rollback flags default on but remain public env controlled. Removing switches requires a verified production configuration and parity evidence, not naming inference.
- `src/services/v2/core/v2WriteAuthority.ts` contains per-domain approvals; preserve these safeguards until authenticated authorization tests are documented.

## Safe migration sequence

1. Restore/verify authoritative generated DB types and get a clean typecheck.
2. Record production flag values without exposing secrets; trace real shipped branches.
3. For each feature, enumerate read/create/edit/delete/comment/bookmark/request and detail routes; test persistence and negative authorization with two users.
4. Move UI callers to the verified V2 repository, retaining source-aware handling for historical records.
5. Remove a compatibility branch only when no route/deep link or stored record depends on it.
6. Remove unused repository modules after import, runtime/reflection, test, and script analysis.

No V1 service or repository is identified here as a safe immediate deletion.
