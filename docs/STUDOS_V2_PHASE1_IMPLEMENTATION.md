# StudOS V2 Phase 1 — Profile, Messaging, and Notification Integration

## Summary

The authenticated application now reads profile, private-profile, conversation, message, request, and notification records through the existing Supabase client with explicit `studos_v2` schema selection. The Auth provider continues to use Supabase Auth and keys V2 profile reads by `auth_user_id`; private rows are queried by the V2 profile row ID. No public profile fallback remains in the migrated profile service, messaging service, notification service, or V2 author lookups inspected here.

Secure mutation contracts are incomplete or were not verifiable in this environment. Profile writes, notification read-state changes, message send, chat request changes, blocking, read receipts, push-token registration, and V2 Realtime subscriptions therefore remain unavailable. They do not fall back to public/V1 operations. No authenticated mutation test was run: the generated type command identified the configured Supabase project as production, and no nonproduction authenticated test accounts were provided.

## Evidence and deployed-contract limits

- `report/database.generated.ts` contains official Supabase CLI generated types for `public` and `studos_v2`, including the V2 profile, conversation, membership, request, message, and notification relations. This file is generated contract evidence, not proof that a particular RLS policy permits an operation.
- The catalog at `docs/audits/V2_LATEST_DATABASE_CATALOG.txt` is a dated snapshot and does not include the newer V2 profile/messaging relation inventory present in the generated type file. Treat it as stale for these relations.
- The CLI identified the configured project as production. A linked database dump could not be obtained because the local Supabase CLI project link was unavailable. No policy/grant/Storage/Realtime catalog inspection and no database mutation were performed in this task.
- The task context reports that V2 profile/chat/notification tables, authenticated RLS policies, and a signup initializer were installed. This report records that as supplied context, not as a runtime-verified result.

## Implementation details

### Authentication and profiles

- `AuthContext` and the existing single Supabase client remain the authentication/session owners.
- `profileService.ts` now reads `studos_v2.profiles` by `auth_user_id`. It no longer calls `public.ensure_student_profile`, reads `public.profiles`, or silently ignores private-profile schema errors.
- The authenticated user's private data is read from `studos_v2.profile_private` using `auth.users.id`; this is deliberately independent of `studos_v2.profiles.id`. Private fields are never included in public directory selections.
- The owner lookup was corrected after live verification showed all four existing V2 profiles have distinct `profiles.id` values while `profile_private.id` matches `profiles.auth_user_id`. The query uses the already session-validated `user.id`; it does not copy or rewrite identifiers.
- A missing V2 profile returns an incomplete onboarding model based only on the current user's Auth metadata; it does not fetch or copy a public profile.
- Profile edit inputs are validated, but persistence is hard-gated. The available generated contract has no general V2 profile update RPC, and owner-only update privileges/policies could not be verified. The gated implementation only targets the authenticated V2 profile row and excludes private fields. No change is reported as saved while the gate is false.
- Onboarding therefore surfaces the repository's explicit unavailable error until a V2 profile update contract and authorization are verified. Signup itself remains Supabase Auth; profile initialization is expected from the supplied database-side initializer and was not runtime-tested.

### Messaging

- Inbox membership and conversation reads, recipient lookup, request reads, conversation-member lists, message history, and read-receipt reads now use `studos_v2` relations.
- Message history is limited to 50 rows, ordered by `(created_at, id)` and checks current-user membership before returning messages. Recipient and member/profile batches are bounded.
- V2 profile lookup selects only directory fields; no phone number or private profile row is exposed through chat enrichment.
- Unread counts are left unknown because no verified V2 unread aggregate was present. The UI no longer fabricates zero as a known count.
- Existing conversation navigation remains available when the signed-in user has a V2 membership row.
- New chat/request actions are disabled. Send, request creation/review/cancel, blocking, read-state updates, and chat preference changes return clear unavailable errors; no direct inserts or public RPC calls remain in this service.
- Push notification navigation verifies V2 conversation membership. Device-token registration was removed because no V2 registration contract was present.
- Inbox, request, and message Realtime subscription methods are no-ops until V2 publication and authorization configuration is verified. Screens continue their existing manual/focus refresh behavior.

### Notifications

- Notification listing uses `studos_v2.notifications`, filters on the authenticated recipient, selects only notification display/navigation fields, and is bounded to the newest 100 records.
- Mark-one and mark-all operations are scoped to the current recipient but guarded by a separate default-false approval constant pending verification of V2 update authorization. They do not call public notification relations.
- V2 Realtime subscription is disabled. Existing notification navigation remains based on the stored `target_path`.

### Feature flags and write authority

- V2 read flags are now explicit environment selections and are no longer forced off by `__DEV__`; they remain false unless the corresponding `EXPO_PUBLIC_V2_*` value is `true` in the build environment.
- Collaboration preview follows the same explicit environment selection.
- Diagnostics remain development-only.
- Existing global interaction/content/collaboration write approval remains false. Profile and notification mutations have independent default-false approvals. No production flag or write approval was enabled.

## Changed files

- `report/database.generated.ts` — official generated database contract was present/updated from CLI generation before this implementation; contains the V2 relation types used by the code.
- `src/services/v2/profile/v2ProfileDirectoryRepository.ts` — added safe V2 directory profile reads.
- `src/services/shared/profiles/profileService.ts` — V2 profile/private reads; no public profile fallback; gated V2 editing path.
- `src/app/onboarding.tsx` — avoids avatar upload when V2 profile persistence is blocked and preserves the entered form with an explanatory error.
- `src/services/shared/profiles/profilePrivateIdentity.mjs` and `.d.mts` — typed key-selection helper for the Auth UUID contract.
- `tests/profile-private-identity.test.mjs` — synthetic regression test with distinct Auth and V2 profile UUIDs.
- `src/services/shared/messaging/chatService.ts` — V2 reads; unavailable V2 mutations; disabled Realtime.
- `src/services/shared/notifications/notificationService.ts` — V2 reads; gated read-state writes; disabled Realtime.
- `src/services/v2/core/v2FeatureFlags.ts` — production-capable, explicit read flags.
- `src/services/v2/core/v2WriteAuthority.ts` — independent default-false profile and notification write approvals.
- `src/services/v2/collaboration/v2CollaborationFlags.ts` — production-capable explicit collaboration read flag.
- `src/services/v2/content/v2FeedRepository.ts` — V2 author profile reads.
- `src/services/v2/content/v2PostService.ts` — V2 comment author profile reads.
- `src/services/v2/discovery/v2IdeaHubRepository.ts` — V2 author profile reads.
- `src/services/v2/discovery/v2SwipeRepository.ts` — V2 author profile reads.
- `src/services/v2/collaboration/v2CollaborationRepository.ts` — V2 applicant profile reads.
- `src/services/v2/services/v2StudentServicesRepository.ts` — V2 service-provider profile reads.
- `src/services/v2/core/v2Diagnostics.ts` — profile diagnostic targets V2.
- `src/services/studentDirectoryService.ts` — directory and public portfolio identity/profile reads target V2 profiles.
- `src/components/chat/ChatPush.tsx` — V2 membership validation; removed public device registration.
- `src/types/index.ts` — unread count can be unknown.
- `src/components/messaging/InboxComponents.tsx` — safely renders unknown unread counts.
- `src/components/navigation/Header.tsx` — aggregates only known unread counts.
- `src/services/shared/messaging/inboxFilters.ts` — handles unknown unread count.

The worktree already contained many unrelated modified and untracked files before this task. They were preserved; this list identifies files touched for Phase 1, not the entire repository status.

## Validation

| Check | Result | Evidence / limitation |
|---|---|---|
| Official Supabase type generation | PASS (read-only) | CLI generated `public,studos_v2` types and identified target project as production. |
| Private-profile identity regression test | PASS | `node --test tests/profile-private-identity.test.mjs`; synthetic fixture gives the profile and Auth different UUIDs and confirms the Auth UUID selects the private row. |
| `npx.cmd tsc --noEmit -p tsconfig.json` | PASS | Completed after profile/chat/notification integration. |
| `npm.cmd run lint` | PASS | `expo lint` exited successfully. |
| `npx.cmd expo-doctor` | PASS | 20/20 checks passed. The initial sandbox attempt could not fetch the CLI; the retry with registry access completed. |
| Final requested Expo Doctor rerun | PASS | 20/20 checks passed after the identity fix. |
| `git diff --check` | PASS | No whitespace errors. Git printed existing LF-to-CRLF working-copy notices. |
| Authenticated login/profile test | NOT RUN | No synthetic accounts/nonproduction environment supplied. |
| Signup initializer/profile persistence | NOT RUN | Production mutation tests were not run. |
| Profile edit and private-field authorization | BLOCKED | No verified V2 general profile write contract/policy evidence. |
| V2 chat read/membership API behavior | NOT RUN | Source and generated types inspected; no authenticated test session. |
| Send/receive, request lifecycle, block, read receipts | BLOCKED | Secure V2 mutation contracts absent from generated RPC types; do not use direct writes. |
| Notification read/mark-read | BLOCKED | V2 owner-only update grant/RLS and RPC contract not verified. |
| V2 Realtime | BLOCKED | Publication and Realtime authorization not verified. |
| Storage avatar access | NOT RUN | Bucket/policies could not be inspected from a nonproduction connected environment. |

## Remaining backend and test requirements

1. Provide a nonproduction Supabase project and two synthetic authenticated accounts.
2. Verify deployed `studos_v2.profiles` and `profile_private` RLS policies and authenticated table grants. Add/use an owner-scoped profile update RPC (or explicitly verify a narrow owner-only update policy) before opening the profile gate. Provide a safe V2 initialization path for any existing Auth account whose V2 row is missing.
3. Provide authenticated secure RPCs for sending messages with idempotency, creating/reviewing/cancelling requests, blocking, and marking conversation read state. Verify membership checks, pair authorization, duplicate prevention, and transaction behavior. Until then, only read-only existing V2 conversation data is supported.
4. Verify V2 notification read-state authorization or supply owner-scoped read/mark RPCs before opening the notification gate.
5. Verify V2 Realtime publication membership and row authorization before implementing subscriptions.
6. Verify profile avatar Storage bucket policies and signed URL access separately.
7. Run authenticated two-account tests for profile isolation, conversation membership isolation, persistence, and notification ownership.

## Current `public` dependency status

The Phase 1 paths changed here no longer query `public.profiles`, `public.profile_private`, public conversations/messages, or public notifications. The student directory and V2 service/profile/discovery author lookups were also moved to explicit V2 profile reads. The broader portfolio still has legacy-backed activity sections when the V2 portfolio feature is disabled, and the app still has unrelated active dependencies on retained public infrastructure and legacy feature services elsewhere (including institutions, teams, and other content services). This phase does not claim the entire application is public-free; remaining modules require independent migration.

## Readiness

V2 profile, conversation, message, request, and notification **read code** is implemented. Actual authenticated RLS visibility is not runtime-verified. Profile edits, notification read-state mutations, message send/request/block/read-state mutations, V2 Realtime, and device registration remain blocked. This phase is not a full messaging or production cutover.
