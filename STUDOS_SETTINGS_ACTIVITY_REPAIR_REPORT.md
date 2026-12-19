# StudOS Settings & Activity Repair Report

This implementation report is separate from `README.md`; the existing README was read and left unchanged. The README describes the app architecture, routes, Supabase/RLS boundaries, and staging safety, but does not enumerate individual Settings rows. The screen audit therefore used the actual Settings screen, its route components, generated V2 types, repositories, and read-only live V2 view definitions.

## Findings and repairs

- **Profile editing:** Both **Edit Profile** and **Personal Information** previously navigated to the Profile tab without opening the editor. They now request the existing Edit Profile modal. Profile section and filter route parameters also select **Contributions → My PDFs** for Study Resource Contributions.
- **Toolkit reviews:** **My Toolkit Reviews** previously opened all activity. It now opens the existing `my_activity` list filtered to `tool_review` records.
- **Saved AI tools:** This row previously opened all saved records. It now uses `my_saved_items` filtered to `item_kind = tool`.
- **Service requests:** This row previously opened generic collaboration activity. It now filters the V2 `my_collaboration_activity` view to its `service_request` records, resolves each request to its service content, and opens the service detail. It is labeled as requests the student submitted. The live view currently exposes only requests where the signed-in user is `requester_id`; it does not expose a received-service-request inbox.
- **Workspace history links:** Collaboration requests now resolve through their actual `content_id`; team invitations open the existing Open to Teams invitation tab; team/member records open their existing team/content detail routes. Activity types without a matching detail destination remain non-navigable instead of using an unrelated or invalid route. Toolkit reviews now open the linked tool rather than using the review row ID as a content ID.
- **Log out:** The confirmation modal previously opened a second confirmation prompt, and its busy/error styles referenced undefined properties. The existing modal now performs sign-out once, blocks repeat taps, and displays a safe retry message on failure.
- **Settings read failures:** Preference/privacy/chat-preference loading now shows a retryable message if any read fails. Preference and privacy write failures roll back the optimistic value and show a student-safe error instead of raw database text.
- **Unsupported preferences:** Appearance accurately says the app currently uses dark mode. Language accurately says selection is not available. The policy/terms row already states that no verified policy URLs are configured instead of linking to an invented destination.

## Items audited

| Settings area | Existing V2 route or operation | Result |
| --- | --- | --- |
| Edit Profile / Personal Information | `/(tabs)/profile` with `edit=1`; existing Edit Profile modal | Repaired to open the editor directly |
| Account Security / Change Password | `/forgot-password` Supabase recovery flow | Existing supported flow |
| Login Sessions | `auth.signOut({ scope: 'others' })` | Existing supported action; current device remains signed in |
| Liked, upvoted, comments, poll votes, solutions, toolkit reviews, all activity | `studos_v2.my_activity` | Existing owner-scoped history; toolkit reviews now have a specific filter |
| Recently Viewed / Search History | `my_recently_viewed` / `search_history`; history service checks preferences before recording | Existing private history; both disabled in default preferences |
| Saved items / AI tools / collections | `my_saved_items`, `bookmark_collections`, `my_collection_items`; owner operations through V2 repository/RLS | Existing functions; saved AI tools now filtered to tools |
| Published, drafts, archived, deleted | `my_content`, `list_my_recoverable_content`, `change_own_content_state` | Existing owner-scoped read and RPC actions |
| Privacy and safety | `my_profile_privacy`, `set_profile_privacy`; chat request preference service; existing block/mute/hide/report routes | Existing authorized operations retained |
| Teams / collaboration activity | `/teams/mine`, `my_collaboration_activity`, authorized request/content records | Existing destinations; supported records open their matching detail; service-interest activity is separated |
| Toolkit submissions | `/toolkit/submissions` | Existing destination |
| Study resource contributions | Profile Contributions → My PDFs | Repaired from the generic Profile landing page |
| Support and reports | `submitIssueReport`, `my_reports` | Existing report submission and history |
| Policy, appearance, language | No verified policy URL; dark appearance only; language selector absent | Clearly identified as unavailable/static |

## Privacy defaults verified

Read-only inspection of the configured Supabase project showed:

- `studos_v2.my_profile_privacy` uses `COALESCE(profile_visibility, 'public')`; this makes profiles public when no individual choice exists, without updating existing account choices.
- `studos_v2.my_profile_preferences` supplies `history_enabled = false`, `search_history_enabled = false`, and `notify_message_previews = false` when no saved preference overrides those defaults.
- The existing history service records views/searches only when the corresponding preference is explicitly `true`.
- Privacy changes continue through the owner-authorized `set_profile_privacy` RPC. No client-side direct writes, RLS changes, service-role credentials, or database modifications were made.
- Private profile fields, resumes, messages, and saved/private activity retain their existing owner-scoped routes and V2 access policies.

## Files changed

- `src/features/profile/screens/SettingsScreen.tsx`
- `src/features/profile/screens/ProfileScreen.tsx`
- `src/features/profile/screens/ProfileRecordsScreen.tsx`
- `src/services/v2/profile/v2ProfileManagementRepository.ts`
- `src/app/open-to-teams.tsx`

## Verification

| Check | Result |
| --- | --- |
| Targeted ESLint on the five changed TypeScript files | Passed |
| Expo Web export (`npx expo export --platform web`) | Passed; 1,769 modules bundled |
| Full lint (`npm run lint`) | Fails only on existing `src/context/AuthContext.tsx:258` (`Pressable` missing); no lint warnings remain in Settings |
| Full TypeScript (`npx tsc --noEmit`) | Fails on pre-existing errors in `AuthContext.tsx`, `FindTalentExperience.tsx`, and `ProblemSwipeExperience.tsx`; no errors remain in the changed files |
| V2 privacy/default inspection | Read-only Supabase catalog/view query passed; confirmed public profile and disabled history/search/message-preview defaults |
| Backend mutation/RLS tests | Not run: no backend code or database policy was changed. No authenticated two-account mutation test was performed, so this report does not claim end-to-end RLS verification. |

The full-project TypeScript and lint failures are outside the Settings/Profile repair files and were left untouched to avoid unrelated changes. No database migration or data write was made.
