# Navigation, route ownership and orphan audit

## Architecture implementation update — 2026-12-14

The authenticated tab order is now Connect (`swipe`), Home (`index`), Toolkit (`toolkit`), Study (`study`), Profile (`profile`). `unstable_settings.initialRouteName` points the tabs group at Connect; auth redirects still target the group, while specific deep links retain their original route paths. `/toolkit` redirects to the existing Toolkit feature screen in the tab navigator. The `/explore` retirement redirect remains. Primary detail, profile, auth, search, notification, messaging, academic-resource and feature tab routes now delegate to screens in `src/features/`. Expo Doctor and web export pass; authenticated device deep-link interactions were not manually exercised.

**Evidence:** 49 TypeScript route/layout files enumerated beneath `src/app`; root `package.json` main is `expo-router/entry`; route declarations in `src/app/_layout.tsx` and `src/app/(tabs)/_layout.tsx`; route calls scanned throughout `src/` including `router.push/replace/navigate`, `Link`, notification targets and dynamic path builders.

## Entry and shell

`expo-router/entry` → `src/app/_layout.tsx` → `GestureHandlerRootView` → `SafeAreaProvider` → `AuthProvider` → `AppProvider` → root `Stack`. `src/app/(tabs)/_layout.tsx` declares Home, Study, Connect (`swipe`), Profile; `explore` and `chat` are registered with `href: null`, so they are hidden from the tab bar but remain routable. Root auth routing is handled in `AuthContext` and route screens.

## Route inventory and ownership

All files below are active Expo Router route candidates unless stated. “Reachable” distinguishes visible navigation from file/deep-link reachability; Expo Router registration itself makes paths addressable.

| Route | File | Ownership / evidence | Classification |
|---|---|---|---|
| `/` | `src/app/index.tsx` | Welcome links to `/signup`, `/login`; root Stack entry | KEEP |
| `/login`, `/signup` | `login.tsx`, `signup.tsx` | Auth screen; links and auth redirects | KEEP |
| `/onboarding`, `/verify-email`, `/auth-callback`, `/forgot-password`, `/reset-password` | Corresponding root files | AuthContext/AuthScreen redirects, email and OAuth callbacks | KEEP; deep-link-sensitive |
| `/(tabs)` and `/(tabs)/index` | `(tabs)/_layout.tsx`, `(tabs)/index.tsx` | Main visible Home tab and feed | KEEP |
| `/(tabs)/study` | `(tabs)/study.tsx` | Visible Study tab | KEEP |
| `/(tabs)/swipe` (URL `/swipe`) | `(tabs)/swipe.tsx` | Visible Connect tab; `ConnectExperience`; selected by service/profile/search/team flows | KEEP canonical discovery |
| `/(tabs)/profile` | `(tabs)/profile.tsx` | Visible profile tab and settings/profile links | KEEP |
| `/(tabs)/chat` | `(tabs)/chat.tsx` | Hidden tab (`href: null`); chat navigation and tab stack | KEEP; hidden is not orphaned |
| `/(tabs)/explore` | `(tabs)/explore.tsx` | Hidden tab; AppContext explicitly loads opportunity data for `/explore`; Explore feature and its details/search still exist | REVIEW / BLOCKED for deletion; product says retired but code is live |
| `/messages` | `messages.tsx` | Recipient/message deep links and chat workflows | KEEP |
| `/chat/[id]`, `/chat/room/[id]`, `/chat-rooms` | Dynamic chat files | Inbox, push notification and room actions | KEEP; dynamic/deep-link routes |
| `/notifications` | `notifications/index.tsx` | Root Stack; notification destination parsing/links | KEEP |
| `/search` | `search/index.tsx` | Header/search destinations; links to students, content, teams, opportunities and resources | KEEP |
| `/ideahub/submit`, `/ideahub/[id]` | `ideahub/submit.tsx`, `ideahub/[id].tsx` | Create action, idea card/detail and V2 redirects | KEEP; detail contains V1/V2 source dispatch |
| `/v2-content/[id]` | `v2-content/[id].tsx` | Home/search/idea/post routes and source dispatch | KEEP |
| `/post/[id]` | `post/[id].tsx` | Home feed legacy/source-aware links; `v2` redirects | KEEP until all callers verified |
| `/community/[kind]/[id]` | `community/[kind]/[id].tsx` | Home/search/profile problem and help links; param is dynamic | KEEP |
| `/poll/create` | `poll/create.tsx` | Home create menu | KEEP |
| `/service/[id]` | `service/[id].tsx` | Connect, Home, profile and global search | KEEP; V2 and legacy source param |
| `/teams` | `teams/index.tsx` | Team tab/action and links; current route redirects/canonicalizes | KEEP redirect |
| `/teams/mine` | `teams/mine.tsx` | My Teams management path | KEEP |
| `/teams/[id]` | `teams/[id].tsx` | Team cards/search/notifications | KEEP |
| `/teams/create` | `teams/create.tsx` | Existing Create Team form route | KEEP pending source audit |
| `/teams/create-v2` | `teams/create-v2.tsx` | Current source renders Expo Router `<Redirect href="/teams/create" />`; Stack also registers alias | KEEP redirect for backward-compatible deep links; no duplicate form |
| `/team-opening/[id]` | `team-opening/[id].tsx` | Detail/application path from opening discovery | KEEP |
| `/open-to-teams` | `open-to-teams.tsx` | Find Talent and profile editing/invitation management | KEEP; distinct from Open Roles |
| `/student/[type]/[id]` | `student/[type]/[id].tsx` | Dynamic public profile routes from idea/team/service/search | KEEP; `real` and `demo` compatibility branches |
| `/profile/add-work` | `profile/add-work.tsx` | Profile legacy work editing path | BLOCKED until V2 work contract verified |
| `/share-resource`, `/resource/[id]` | Root share and resource detail | Study Hub and academic resource links, source-aware route | KEEP |
| `/academic-library`, `/academic-library/[id]`, `/academic-library/viewer/[id]` | Academic routes | Study Hub/library and redirect/viewer flows | KEEP |
| `/toolkit`, `/toolkit/[id]`, `/toolkit/saved`, `/toolkit/submit` | Toolkit routes/screens | Toolkit screen links and feature modules | KEEP; gates/DB status require separate verification |
| `/settings` | `settings/index.tsx` | Profile and auth management links | KEEP |
| `/opportunities/[id]` | `opportunities/[id].tsx` | Explore cards, global search, notification allow-list | ACTIVE BUT RETIREMENT-BLOCKED (AUD-0002) |

## Duplicate and broken destination candidates

- **AUD-0010 - `/teams/create-v2`:** confirmed compatibility redirect to `/teams/create`, not a duplicate form. Keep it for old direct links.
- **AUD-0011 — Hidden `/explore`:** hidden from tabs, not unreachable. AppContext has a path-based loader and Explore screen is fully implemented; cards/search route to its detail page. It is specifically a candidate only after product retirement is confirmed and inbound deep links are handled.
- Dynamic URLs produced by route values, notification payloads, external OAuth/reset links, native push messages, and persisted user links cannot be exhaustively inferred from import/reference search. No route with those entry points is marked safe to delete.

## Navigation count

49 route source files were found, including layouts; 47 leaf route files are addressable through Expo Router file-based routing. One hidden leaf route (`/explore`) is a product-retirement review candidate, not a proven orphan. The `/teams/create-v2` route is a compatibility redirect. Each discovered source file is represented in `01_COMPLETE_FILE_INVENTORY.csv`; validate exact route mappings with the Expo Router route manifest before any deletion batch.
