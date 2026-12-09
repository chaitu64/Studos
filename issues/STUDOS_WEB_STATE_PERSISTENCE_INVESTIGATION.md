# STUDOS Web State Persistence Investigation

## 1. Executive Summary

The strongest source-confirmed cause of the profile-restoration screen, lost in-memory UI state, and subsequent data reloads is in `AuthProvider`: every Supabase auth event replaces the session, and a changed `session.user` object schedules profile restoration. While that profile request is pending, `AuthProvider` returns a loading view **instead of its children**, unmounting `AppProvider`, the root Expo Router stack, and the active screen.

This sequence is a strong match for returning to a browser tab. The configured Supabase client has `autoRefreshToken: true`; Supabase documents that browser token refresh pauses while a tab is hidden and resumes with a session check when visible. A resulting `TOKEN_REFRESHED` event can therefore enter the app's profile-restoration path. The source establishes the app-side consequence; no live browser event log was captured for this report, so the exact event emitted during the user's reported occurrence is not proven.

The Home reset has a related, separately confirmed route fallback: when the current route is `/` (the `index` route), the auth guard replaces it with `/(tabs)`, whose default screen is the Home `index` tab. This explains a return to Home if the browser reloads or restores the app at `/`. It does **not**, by itself, explain a Home reset if the browser remains at `/swipe`; that distinction requires observing the URL and route segments during the reported event.

**Conclusion:** the app currently treats a routine profile re-check as a reason to tear down the whole authenticated application. That destroys transient screen and provider state and causes refetches/skeletons. Browser token refresh is the likely trigger; a root-path route fallback explains Home only when the route is at `/` or another auth route.

## 2. Detailed Problem Description

The reported sequence is successful sign-in, navigation and interaction, browser tab/background switch, then a return to a profile-restoration screen followed by a login/welcome flash, skeletons, and sometimes Home instead of the prior tab.

The code distinguishes three different things that can look like a restart:

1. **Authentication restoration:** `getSession()` runs during the `AuthProvider` effect on mount. It is not called by an application-owned browser focus handler.
2. **Profile-route restoration:** a session user change triggers `getStudentProfile()`, and the entire authenticated child tree is withheld until the request finishes.
3. **Screen-data loading:** after a remount or refocus, screen effects issue requests and initialize loading states again.

These are not evidence that Supabase has necessarily signed the user out. A valid session can remain persisted while the app temporarily replaces its UI with the profile-restoration view.

## 3. Reproduction Steps

The following are the user's reported steps, not an independently replayed browser session:

1. Open STUDOS in Chrome at a mobile-sized viewport and sign in.
2. Navigate to Connect (`/swipe`) or another tab; interact with the page.
3. Switch to another Chrome tab, minimize the browser, or leave STUDOS in the background.
4. Return after enough time for the access token to approach or pass its refresh point.
5. Observe whether `Restoring your STUDOS profile...` appears, whether the page content reloads, and whether the app returns to Home.

For a conclusive reproduction, capture the browser URL, `useSegments()` result, auth event name, and provider mount/unmount transitions at step 4. Do not log access tokens, refresh tokens, or profile data.

## 4. Root Cause Analysis

### Confirmed application-side state-loss chain

1. [`supabase.ts`](../src/services/supabase.ts#L26) configures persistent sessions and automatic token refresh. On web, it omits custom storage, leaving Supabase's browser storage implementation in use.
2. [`AuthContext.tsx`](../src/context/AuthContext.tsx#L47) handles every auth event by calling `setSession(nextSession)`. It does not distinguish `TOKEN_REFRESHED` from a user sign-in, compare user identity, or avoid profile restoration for a same-user token update.
3. [`AuthContext.tsx`](../src/context/AuthContext.tsx#L91) derives `currentUser` from the session object. `refreshProfileRouteState` depends on that object at line 92; the effect at line 112 reruns whenever the callback changes.
4. [`AuthContext.tsx`](../src/context/AuthContext.tsx#L101) sets the profile state to `loading` before it fetches the profile. The profile-state effect is triggered by a changed user object even if the authenticated user's ID has not changed.
5. [`AuthContext.tsx`](../src/context/AuthContext.tsx#L150) returns a standalone loading view while profile state is `loading` or `unloaded`. Since the return replaces the `children`, it unmounts the whole subtree shown in [`_layout.tsx`](../src/app/_layout.tsx#L15): `AppProvider`, `ChatPush`, the root `Stack`, the tab navigator, and the active screen.
6. When the request completes, the authenticated tree mounts again. In-memory provider and screen state starts over, and screen effects fetch data again.

The profile request is a real network-backed operation, not a local route check: [`getStudentProfile`](../src/services/profileService.ts#L37) calls `auth.getUser()`, `ensure_student_profile`, profile queries, and avatar resolution. A slow response therefore extends the time the authenticated UI is absent.

### Home route fallback

[`AuthContext.tsx`](../src/context/AuthContext.tsx#L117) treats `index` as an auth route. After profile restoration, when the first route segment is `index` or another auth route, it calls `router.replace('/(tabs)')` at line 136. The tab navigator in [`_layout.tsx`](../src/app/(tabs)/_layout.tsx#L12) declares `index` as its Home screen at line 36. Therefore, a browser reload or restored route at `/` is redirected to Home.

This proves the root-path-to-Home fallback. It does not prove that the user's browser returned to `/`; if it remained at `/swipe`, the current source contains no explicit redirect from that route to Home.

### Trigger assessment

Supabase's session guide says browser auto-refresh pauses while a tab is hidden and resumes with a session check when visible. It also documents `TOKEN_REFRESHED` as an `onAuthStateChange` event. With the app's auto-refresh setting, a token refresh on return is a well-supported trigger for the confirmed app-side chain, but the exact event from the user's session was not observed in this investigation.

## 5. Authentication Lifecycle Findings

- **Client initialization:** [`supabase.ts`](../src/services/supabase.ts#L26) sets `autoRefreshToken: true`, `persistSession: true`, and `detectSessionInUrl: false`; it uses `flowType: 'pkce'`. For web it does not pass AsyncStorage, so the Supabase JS client's browser storage is used. The package lock resolves `@supabase/auth-js` to `2.118.0`.
- **Initial restoration:** [`AuthContext.tsx`](../src/context/AuthContext.tsx#L64) calls `getSession()` in the provider's mount effect. The `receivedAuthEvent` guard prevents that result from overwriting a session after a non-initial auth event has arrived. This call is not attached to browser focus.
- **Auth listener:** [`AuthContext.tsx`](../src/context/AuthContext.tsx#L47) stores the session and clears initial auth loading for every event. It does not preserve the current profile-route state when a same-user session refresh changes the session/user object.
- **Profile restoration:** [`AuthContext.tsx`](../src/context/AuthContext.tsx#L92) reruns profile restoration based on the `currentUser` object reference, not only a meaningful user identity or profile change. It sets `profileRouteState` to `loading` for each such run.
- **Unauthenticated transitions:** `getSession()` only sets the session to null in its error path when no auth event has been received (lines 73-77). The route guard sends a null session to `/login` when the current route is not an auth route (lines 121-124). A normal successful token refresh is not itself a sign-out, but invalid/expired sessions must still be handled as unauthenticated.
- **Profile update path:** `AppContext` also explicitly calls `refreshProfileRouteState()` after profile updates at [`AppContext.tsx`](../src/context/AppContext.tsx#L243). That can invoke the same blocking state transition by design; it is not the browser-tab trigger.

## 6. Browser Lifecycle Findings

- A source search under `src/` found no app-owned `visibilitychange`, `pageshow`, `pagehide`, browser focus/blur, or `location.reload()` handler that resets the root app.
- The auth provider's `AppState` listener is deliberately omitted on web: [`AuthContext.tsx`](../src/context/AuthContext.tsx#L54) exits for `Platform.OS === 'web'`, and lines 60-62 register the listener only for non-web platforms.
- The other app `AppState` listener is inside [`chat/[id].tsx`](../src/app/chat/[id].tsx#L69) and updates that chat screen's foreground state; it is not an app-wide auth or navigation reset.
- Supabase handles browser token refresh separately. Its [session documentation](https://supabase.com/docs/guides/auth/sessions) says auto-refresh pauses while the tab is hidden and resumes with a session check when visible. The app listens to auth events at [`AuthContext.tsx`](../src/context/AuthContext.tsx#L47), so a refresh event can reach the profile-restoration chain above.
- No source evidence shows Chrome tab visibility directly reloading the document. Whether the reported instance had a full page reload, or only an auth refresh and provider teardown, remains unverified without runtime URL/event evidence.

## 7. Navigation State Findings

- The root stack is rendered inside `AuthProvider` and `AppProvider` in [`_layout.tsx`](../src/app/_layout.tsx#L15). The profile-loading return removes that stack from the React tree.
- The tab navigator in [`_layout.tsx`](../src/app/(tabs)/_layout.tsx#L12) declares Home as `index`, alongside Study, Explore, Connect (`swipe`), and Profile. There is no app-level persisted navigation-state storage or restoration logic in this layout.
- The web URL is important evidence: a direct reload at `/swipe` is different from a reload at `/`. The auth guard's `router.replace('/(tabs)')` targets the tab group default (`index`/Home) only when it considers the current route an auth/index route.
- Connect's route component is [`swipe.tsx`](../src/app/(tabs)/swipe.tsx#L1), which delegates to `ConnectExperience`. Local section, search, filters, and action state are held inside that component, not stored as a durable navigation snapshot.
- **Confirmed:** a root/index route redirects to Home after an authenticated profile check. **Not confirmed:** why the user's route becomes root/index if Chrome remains at `/swipe`; no current source explicitly replaces `/swipe` with Home.

## 8. React Component Lifecycle Findings

- `AuthProvider` remains mounted above the gated subtree, but returns a different element while profile restoration runs. This is a true child-tree unmount, not merely an overlay or hidden loading indicator.
- `AppProvider` state is held in React state and initialized in memory. Examples include its collections initialized empty in [`AppContext.tsx`](../src/context/AppContext.tsx#L77). Those values are not persisted across its unmount.
- Connect's [`ConnectExperience`](../src/components/connect/ConnectExperience.tsx#L40) initializes service rows, section, search, filters, skipped/requested cards, and modal state locally. A remount resets these values to their initial defaults or route parameters.
- Connect also starts its data loading states as `loading` (lines 46-53) and schedules a discovery fetch at line 106. Its render shows skeleton results while loading at line 451. This directly matches the user's Connect skeleton/reload symptom after remount.
- Home's `useFocusEffect` invokes `loadPage(true)` at [`index.tsx`](../src/app/(tabs)/index.tsx#L144). That reset path sets `loading` to true at line 81, and the empty-list render uses `FeedLoadingState` at line 419. A remount/refocus can therefore show Home skeletons while data is fetched.

## 9. Data Fetching and Skeleton Loading Findings

- `AppProvider.loadData` sets its global loading flag and clears data errors at [`AppContext.tsx`](../src/context/AppContext.tsx#L98). The callback depends on both `session` and `pathname` (line 186), and an effect calls it whenever that callback changes (line 188). Thus route changes and new session objects can initiate provider fetches.
- `loadData` clears its arrays when there is no session or when the session owner changes (lines 102-115). For a same-user session update without an `AuthProvider` unmount, the owner-ID guard does not intentionally clear the arrays, although the request still runs and loading is set. In the confirmed profile-gating path, however, `AppProvider` itself unmounts, so its arrays are recreated empty on remount.
- Home always performs a reset fetch on focus. Connect starts with empty local data/loading states and fetches services and team openings on mount. These are separate from auth restoration and explain why skeletons appear after the authenticated tree has been removed.
- This is **unnecessary UI reinitialization**, not proof of server-side data loss. The data is fetched again; transient local filters, scroll position, and component state are not retained.

## 10. Files and Functions Responsible

| File and location | Responsibility | Finding |
|---|---|---|
| [`src/services/supabase.ts`](../src/services/supabase.ts#L26) | Supabase client setup | Persistent browser session and automatic token refresh are enabled. |
| [`src/context/AuthContext.tsx`](../src/context/AuthContext.tsx#L47) | `onAuthStateChange` handler | Replaces the session for every auth event, including refresh events. |
| [`src/context/AuthContext.tsx`](../src/context/AuthContext.tsx#L91) | `currentUser` / `refreshProfileRouteState` | A new user object changes the callback dependency and schedules profile restoration. |
| [`src/context/AuthContext.tsx`](../src/context/AuthContext.tsx#L101) | Profile loading transition | Sets global profile state to loading before its network-backed lookup. |
| [`src/context/AuthContext.tsx`](../src/context/AuthContext.tsx#L150) | Auth provider render gate | Replaces `children`, unmounting the application tree while profile state is loading. |
| [`src/context/AuthContext.tsx`](../src/context/AuthContext.tsx#L136) | Auth route redirect | Sends root/auth route to `/(tabs)`, whose default tab is Home. |
| [`src/app/_layout.tsx`](../src/app/_layout.tsx#L15) | Root provider and navigation hierarchy | Places `AppProvider` and the root `Stack` under the auth gate. |
| [`src/context/AppContext.tsx`](../src/context/AppContext.tsx#L98) | `loadData` | Sets loading and refetches when session or route changes; provider remount also resets its state. |
| [`src/components/connect/ConnectExperience.tsx`](../src/components/connect/ConnectExperience.tsx#L42) | Connect component state | Holds discovery data and user interactions only in component state. |
| [`src/components/connect/ConnectExperience.tsx`](../src/components/connect/ConnectExperience.tsx#L106) | `loadDiscoveryRecords` effect | Refetches discovery records on mount; loading UI is rendered at line 451. |
| [`src/app/(tabs)/index.tsx`](../src/app/(tabs)/index.tsx#L144) | Home `useFocusEffect` | Resets and refetches the feed whenever Home gains focus. |

## 11. Confirmed Bugs vs Potential Issues

### Confirmed by source

- The authenticated app subtree is unmounted whenever `profileRouteState` is `loading` or `unloaded` while a session exists.
- Profile restoration is keyed to the `session.user` object reference, and the auth listener calls `setSession` on every event without filtering routine same-user token refreshes.
- Provider and screen state is in-memory and therefore resets after that subtree unmounts.
- Connect and Home perform loading/refetch work on mount/focus, which accounts for visible skeletons.
- If the route is `/`/`index` after restoration, the auth guard redirects to `/(tabs)`, whose default screen is Home.
- App source has no global web visibility/focus/reload listener causing this behavior.

### Strongly supported but not confirmed for the user's exact occurrence

- A hidden-tab Supabase token refresh is the likely event that starts the profile reload when the user returns. Supabase documents this browser behavior, and the app's handler accepts `TOKEN_REFRESHED`; no browser event trace from the user's session was supplied.
- The Home fallback explains the observed Home screen if the browser URL/route is `/` or `index`. It is not enough to explain a reset from `/swipe` without knowing whether the URL changed or how the router state was reconstructed.

### Not supported by current evidence

- That Chrome tab switching alone reloads the document.
- That the Supabase session is being lost or invalidated on every return.
- That persisted backend data is deleted. The observed empty/skeleton states are consistent with remounting and refetching.

## 12. Recommended Fixes

No source changes were made. Recommended implementation work, pending authorization:

1. Do not use a routine profile refresh as a reason to replace the entire authenticated app tree. Keep the existing authenticated subtree mounted while a same-user profile check runs; show a non-blocking refresh state if needed.
2. Separate session identity changes from token changes. Re-run onboarding/profile-route decisions when the authenticated user ID changes or after a profile update that can affect onboarding, not solely because `session.user` has a new object reference.
3. Preserve security behavior: a genuinely signed-out, expired, revoked, or invalid session must still be rejected and routed to authentication. Do not keep protected UI accessible based only on stale local state.
4. Preserve route and screen state across temporary profile checks. On web, verify the current route remains represented by the URL and avoid redirecting a valid non-auth route to the tab-group root.
5. Avoid resetting data loading UI when cached same-user data is already available. Home and Connect can retain previously loaded content while background refreshes complete, then show an error/retry state only if refresh fails.
6. Add regression coverage for `TOKEN_REFRESHED` with the same user ID, genuine `SIGNED_OUT`/invalid session, profile changes that affect onboarding, and a refresh while Connect is active.

## 13. Expected Behaviour After Fixes

- Returning to Chrome with a still-valid session should not replace the authenticated application tree or discard its in-memory state solely because a token refreshed.
- The active URL/tab and Connect search, section, filters, and scroll position should remain stable through routine token refresh.
- Data refresh may occur in the background, but previously loaded content should remain available rather than being replaced by avoidable full-page restoration and skeleton states.
- A genuinely invalid or expired session must still transition to sign-in; cached data must not bypass authentication.
- A reload at `/` may still correctly resolve to Home. A reload at `/swipe` should resolve to Connect if that URL is the current route and the app's routing configuration supports it.

## 14. Testing Checklist

The following checklist is for confirming the diagnosis and validating an authorized fix. It was **not run** as part of this investigation-only report.

- [ ] With Connect open at `/swipe`, record the URL and route segments before switching tabs.
- [ ] Return while a session token is near refresh; record only the auth event name and timestamp. Confirm whether `TOKEN_REFRESHED` precedes profile loading.
- [ ] Observe whether `AuthProvider` replaces its children and whether `AppProvider`/`ConnectExperience` unmount and remount.
- [ ] Verify `profileRouteState` transitions and the timing of `getStudentProfile()`; do not capture credentials or profile contents.
- [ ] Repeat with Home, Study, Explore, Profile, Connect Services, and Connect Teammates; check active route, local filters/search, scroll position, and loading UI.
- [ ] Compare switching away and back with a deliberate full page reload at `/swipe` and at `/`; record whether the URL changes.
- [ ] Test a valid session refresh and a genuinely revoked/expired session separately. The former should preserve the app; the latter must still require authentication.
- [ ] Test slow/offline profile lookup and failed data refresh so the app does not silently present protected content as authenticated or discard usable cached content.
- [ ] Confirm there is no overlap or race between the initial `getSession()` result and auth listener events.

### References

- Supabase [User sessions](https://supabase.com/docs/guides/auth/sessions): documents browser auto-refresh pause/resume behavior and the `TOKEN_REFRESHED` event.
- Supabase [`onAuthStateChange`](https://supabase.com/docs/reference/javascript/auth-onauthstatechange): documents auth event notifications, including `TOKEN_REFRESHED`.
