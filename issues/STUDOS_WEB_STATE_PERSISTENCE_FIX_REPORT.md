# STUDOS Web State Persistence Fix Report

## Executive Summary

The authenticated app tree could be removed during profile restoration. A same-user Supabase auth event updated the session object, and the auth flow could mark the profile as loading. `AuthProvider` then rendered its restoration screen instead of its children, unmounting `AppProvider`, the root navigator, and the active route. When the tree mounted again, route-local state and loaded screen data were lost.

The fix distinguishes user identity changes from same-user session updates. Token refreshes no longer restart profile restoration or replace the authenticated tree. Profile refreshes for an already-resolved user run in the background, and app data is cached per authenticated user and resource so returning to a route does not immediately discard its loaded content.

## Root Cause

The confirmed state-loss mechanism was the conditional render in `AuthProvider`: while authentication was loading or the current user’s profile had not been resolved, it returned a restoration view instead of rendering `children`. That view replaced the entire app subtree, not just a loading indicator inside the current screen.

The auth transition logic did not consistently preserve the distinction between:

- **Identity changes**, which must clear user-owned state and resolve the new user’s profile before exposing the app.
- **Same-user session updates**, such as `TOKEN_REFRESHED`, which should update credentials without resetting profile or navigation state.
- **Same-user profile updates**, which may refresh profile data without unmounting an already-authenticated app.

The previous app data flow also depended on the session object and fetched the profile independently from auth restoration. A refreshed session object could therefore trigger route data loading again, and the duplicate profile request could reset loading state unnecessarily.

The code confirms the unmount/reset mechanism. A live Supabase `TOKEN_REFRESHED` event caused by a Chrome visibility change was not captured during this verification, so that exact browser trigger remains unconfirmed.

## Implementation

### Auth lifecycle

[authLifecycle.ts](../src/context/authLifecycle.ts) now classifies auth events using user IDs:

- `SIGNED_OUT` and missing sessions clear authenticated state.
- A changed user ID starts restoration for the new account.
- A same-user `TOKEN_REFRESHED` is a session update, not a profile reload.
- A same-user `USER_UPDATED` refreshes profile data without blocking the existing app tree.
- Initial session resolution still restores profile state before the authenticated tree is shown.

[AuthContext.tsx](../src/context/AuthContext.tsx) keeps the resolved profile identity separate from the current session object. It coalesces duplicate profile requests, ignores stale responses after account changes or newer requests, and does not clear an already-resolved profile while a same-user refresh runs. Profile load failures remain visible as an error; they do not weaken session validation or silently turn into a successful profile result.

### App data and route state

[AppContext.tsx](../src/context/AppContext.tsx) now consumes the resolved profile from `AuthContext` rather than issuing a duplicate profile lookup as part of every route load. Data loading uses the authenticated user ID and route, not session-object identity.

Successful route resources are retained for the current user, and duplicate in-flight requests are coalesced. Explicit `refreshAll()` still forces a data refresh and retries profile restoration. Sign-out and account changes clear cached user data, and owner-version checks prevent older requests from writing into a newer user’s state. Profile lookup errors continue to reach `dataErrors.profile` and the existing retry flow.

### Regression coverage

[auth-lifecycle-regression.test.mjs](../tests/auth-lifecycle-regression.test.mjs) covers token refresh, initial restoration, account switching, profile updates, sign-out, tree gating, and stale profile responses. Existing route-feed and profile RPC assertions were updated to verify the new ownership of those responsibilities in [demo-idea-home.test.mjs](../tests/demo-idea-home.test.mjs) and [profile-rpc-and-connect-card.test.mjs](../tests/profile-rpc-and-connect-card.test.mjs).

## Security and Behavior Preserved

- Supabase session persistence, token refresh, and authentication checks were not weakened or bypassed.
- Initial restoration and account changes still require the correct authenticated user identity.
- A signed-out user does not retain the previous user’s cached app data.
- Stale profile and data responses cannot overwrite state after an account switch.
- Existing Supabase queries and route-specific data ownership remain intact.

## Validation Results

| Check | Result |
|---|---|
| `npm test` | Passed: 173 tests, 168 passed, 5 skipped, 0 failed |
| `npm run lint` | Passed |
| `npx tsc --noEmit` | Passed |
| `git diff --check` | Passed |
| Integrated browser observation | The app remained on `/swipe` after opening another app page. The Services view and its Save/Contact/View details actions rendered after the list data loaded. |

The browser check verifies route retention during that interaction, but it does not simulate Chrome actually hiding and restoring the same tab or force a live Supabase token refresh. The inspected browser session also logged a failed resource request with HTTP 400, so this check is not a clean end-to-end Supabase validation.

## Expected Behavior

For a same-user token refresh, the session updates while `AuthProvider`, `AppProvider`, the navigator, and the active screen remain mounted. Previously loaded route data remains available and is not reset solely because the session object changed. A genuine sign-out or account switch still clears the old user’s data and follows the normal authentication/profile restoration path.

## Remaining Verification

For full production confidence, repeat the scenario in Chrome with a valid Supabase session: open Connect, wait for the service or teammate list to load, hide the browser tab until token refresh resumes, then return and confirm the URL, selected tab, rendered content, and absence of an auth restoration screen. The automated tests cover the transition rules and stale-request handling; the current browser run did not exercise a real visibility-driven token refresh.

The app-data cache is in memory. It preserves content while the authenticated provider tree remains mounted; it is not durable across a hard page reload or browser process eviction. This change also does not serialize navigation state across a full document reload. If the observed Chrome behavior is a true reload rather than an auth-driven subtree remount, reload-level route and data persistence needs a separate implementation.
