# StudOS Discovery and Routing Cleanup Report

Date: 2026-12-14

## Routing audit

The canonical discovery route is `/(tabs)/swipe` (`/swipe`), rendered by `ConnectExperience` and the active `ServiceMarketplace`. That component owns the Services, Open Roles, and Find Talent tabs. Open Roles delegates to `TeamMatchExperience`; Find Talent delegates to `FindTalentExperience`. The active discovery features use V2 repositories and share `SwipeCardDeck`.

`/teams` already redirects to `/swipe` with the Open Roles section selected. `/teams/create` is the form-only canonical Create Team route. `/teams/create-v2` now redirects to `/teams/create` to preserve links without maintaining a second form route. My Teams, service management, profile editing, details, invitations, messaging, and other feature routes are retained.

The route-by-route ownership inventory and read-only database observations are in [DISCOVERY_ROUTE_OWNERSHIP_AUDIT.md](./DISCOVERY_ROUTE_OWNERSHIP_AUDIT.md).

## Changes made

- Removed the unreachable legacy discovery markup and old candidate renderer from `ConnectExperience`; it no longer renders a second discovery layout.
- Connected `/swipe` deep-link section/search parameters to the canonical marketplace component.
- Service deck “Start Again” clears only local passed-card state and reruns discovery. It does not remove persisted interactions.
- Changed the generic service empty-state wording to identify the successful zero-published-listings case.
- Corrected Open Roles card labels for role-specific seats, singular/plural member count, equal weekly-hour ranges, optional responsibilities, and duplicate leader display.
- Corrected team-opening owner attribution in the V2 discovery repository by resolving the owner profile from `teams.owner_id`.
- Fixed Find Talent’s Refresh control sizing.
- Added the `create-v2` route alias redirect.

No source files or folders were deleted. V2 team, service, and talent repositories and management routes were preserved.

## Discovery findings

Read-only inspection of project `vkdviiwejdthsrgaxtsg` found the two reported service records. Both are published, public, available services owned by the same account. The discovery repository excludes the authenticated owner, so those rows should not appear to their owner; they should remain visible in that account’s service management view. I could not verify their appearance to another signed-in student because an authenticated nonproduction session was unavailable.

The database had one discoverable Open to Teams profile. The deployed discovery RPC excludes the current viewer and honors profile and block rules. If that row belongs to the viewer, an empty Find Talent deck is expected. Cross-account confirmation was unavailable. No data was written or changed.

## Duplicate and remaining code

There is one remaining cleanup item: `ConnectExperience` still contains unreachable role-form state/markup from the older parent implementation. The active Open Roles plus action uses `/teams/create`, so that code is not the canonical team creation flow. ESLint identifies two unused setters associated with it. It should be removed in a focused follow-up after confirming the remaining branch boundaries; it was not removed here because the form markup and state remain interleaved with the active service editor.

No active parallel discovery route or second rendered swipe deck was found. `/teams/create-v2` is retained only as a redirect alias. No database objects or migrations were changed.

## Validation

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| `npm run lint` | PASS with two unused-setter warnings in `ConnectExperience` |
| `npx expo-doctor` | PASS, 20/20 checks |
| `npx expo export --platform web` | PASS |
| Production database inspection | Read-only PASS for schema/data/RPC inspection; no writes |
| Authenticated cross-account discovery and route interaction | BLOCKED; no authenticated nonproduction session or interactive device/browser run was available |
| Automated route/component/navigation tests | NOT RUN; no route-specific test command was identified in the existing project setup |

The bundle proves the app compiles for web; it does not prove authenticated cards render at runtime. The cleanup report does not claim cross-account discovery or production readiness.
