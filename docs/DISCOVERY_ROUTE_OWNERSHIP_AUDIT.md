# StudOS Route and Discovery Ownership Audit

Audit performed before cleanup on 2026-12-14. This maps all Expo Router files currently under `src/app` and the discovery/navigation references found under `src`. No files were deleted during the audit.

## Canonical discovery ownership

| Route | Screen / entry | Entry points | Repository path | Status |
|---|---|---|---|---|
| `/(tabs)/swipe` (public path `/swipe`) | `ConnectExperience`, which renders `ServiceMarketplace` and the Open Roles / Find Talent feature components | Bottom Connect tab; profile/search/service edit links; deep links | V2 services repository; V2 swipe/team opening repository; V2 Open to Teams repository | Canonical discovery route. Keep. |
| `/teams/create` | `V2TeammatesExperience` with Create Team opened | Open Roles + action | V2 team repository and community adapter | Form-only when `autoOpenCreate` is true. Keep as canonical Create Team form route. |
| `/teams/create-v2` | Same `V2TeammatesExperience` and same form | Direct route only; no in-repository navigation caller found | Same V2 path as `/teams/create` | Duplicate route alias. Redirect to `/teams/create` to preserve existing links. |
| `/teams` / `/teams/index` | Redirect to canonical `/swipe` Open Roles tab, preserving a search query | Generic `/teams` links and direct navigation | Redirect only; destination uses V2 opening repository | Already canonicalized. Keep redirect and preserve `/teams/mine` and `/teams/[id]`. |
| `/teams/mine` | V2 owned/joined team management | Profile and team management links | V2 team repository | Management route. Keep. |
| `/teams/[id]` | Team detail | Search and direct team links | Route-specific inspection required for the selected team | Detail/deep-link route. Keep. |
| `/team-opening/[id]` | Opening detail/application | Direct opening links | Route-specific inspection required | Feature detail route. Keep. |
| `/service/[id]` | Service detail, edit, requests context | Service cards, search, profile | V2 service repository for V2 IDs; retains compatibility for historical IDs | Detail/management route. Keep. |
| `/open-to-teams` | Open to Teams profile editor | Find Talent + action and profile | V2 Open to Teams repository | Profile editor. Keep; distinct from Open Roles. |

## Other route inventory

| Route(s) | Ownership / purpose | Decision |
|---|---|---|
| `/(tabs)`, `/(tabs)/index`, `/(tabs)/study`, `/(tabs)/explore`, `/(tabs)/chat`, `/(tabs)/profile` | Required tab layout and Home, Study, Explore, Chat, Profile screens | Preserve Expo layouts and tab screens. Connect is `/(tabs)/swipe`. |
| `/`, `/login`, `/signup`, `/onboarding`, `/verify-email`, `/auth-callback`, `/forgot-password`, `/reset-password` | Welcome and authentication/onboarding flow | Preserve. |
| `/search`, `/notifications`, `/messages`, `/chat/[id]`, `/chat/room/[id]`, `/chat-rooms` | Search, notifications, inbox, private conversation and room routes | Preserve shared infrastructure and direct links. |
| `/academic-library`, `/academic-library/[id]`, `/academic-library/viewer/[id]`, `/resource/[id]`, `/share-resource` | Academic library and resource details/viewer/share | Preserve. |
| `/ideahub/[id]`, `/ideahub/submit`, `/community/[kind]/[id]`, `/post/[id]`, `/v2-content/[id]`, `/poll/create` | Ideas, community content, post and poll detail/create | Preserve feature-specific screens. |
| `/opportunities/[id]` | Opportunity detail | Preserve. |
| `/student/[type]/[id]`, `/profile/add-work` | Student public profile and portfolio editor | Preserve. |
| `/toolkit`, `/toolkit/[id]`, `/toolkit/saved`, `/toolkit/submit` | Toolkit browse, detail, saved and submission flows | Preserve. |
| `/settings` | Settings/privacy | Preserve. |

## Duplicate/dead implementation findings

- `ServiceMarketplace` is the sole rendered three-category toolbar on `/swipe`. It delegates Open Roles to `TeamMatchExperience` and Find Talent to `FindTalentExperience`; these use V2 repositories. The shared `SwipeCardDeck` is already used by Services and Find Talent. Open Roles also uses it.
- `ConnectExperience` contained an unreachable `{false ? ...}` block with an older second discovery toolbar, vertical/paged results list, filters and service cards, plus its unused candidate pipeline and renderer. These were removed. The active implementation remains `ServiceMarketplace`.
- `V2TeammatesExperience` is used only by the two team-create routes. Its current `autoOpenCreate` branch hides the navigation shell and shows only the form; keep this behavior and make `create-v2` a redirect alias.
- The visible discovery toolbar already has only Services, Open Roles, and Find Talent. My Services and Requests are internal management states in `ServiceMarketplace`, reached contextually; they are not toolbar categories. Keep those management capabilities.
- No duplicate service repository or alternate active discovery route was found. `studentServicesService` delegates to `v2StudentServicesRepository`.
- No files/folders are declared safe to delete at this audit stage. Existing routes and repositories are retained unless a redirect is sufficient.

## Database-backed findings (read-only)

- The two reported service IDs exist in `studos_v2.contents` with `content_type=service`, `status=published`, `visibility=public`, and no deletion timestamp. Their `service_details` rows are available, fixed INR 2499, delivery 5–14 days. Both records have the same owner.
- The V2 service query selects `studos_v2.contents` with `service_details!inner`, filters published/nondeleted service content, and for discovery adds public visibility and `service_details.is_available=true`. The UI intentionally excludes the authenticated owner and services with a pending request, and maintains local passed IDs per search/filter scope.
- Therefore, the two records are not eligible to their owner by design. Whether they should appear to a different authenticated student cannot be proven from an administrative read; authenticated cross-account discovery was not available in a nonproduction environment.
- Production has one discoverable `open_to_teams_profiles` row at audit time. The deployed `list_open_to_teams_discovery` RPC requires authentication, excludes the viewer, requires a profile row, and excludes blocks in both directions. If the sole discoverable row belongs to the viewer, Find Talent correctly returns no other student. Cross-account confirmation was not run.
- Production reads only were performed. No database writes or policy changes were made.

## Planned safe changes

1. Keep `/swipe` as the one discovery page.
2. Remove the dead unreachable Connect discovery markup.
3. Keep the three toolbar categories and existing V2 feature cards.
4. Keep `/teams/create` form-only and redirect `/teams/create-v2` to it.
5. Keep the existing `/teams` redirect to canonical Open Roles and keep My Teams and details routes.
6. Fix misleading service deck states/reset behavior, Open Role labels/metadata formatting, and Find Talent empty-state control sizing.
7. Preserve current owner exclusion and management routes; report authenticated nonproduction verification as blocked if no test environment is available.
