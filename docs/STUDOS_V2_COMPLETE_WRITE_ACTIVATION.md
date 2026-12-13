# StudOS V2 write activation status

This file records the actual state of the current checkout. A frontend gate is a user interface safeguard, not a database permission. No production write activation or database migration was performed in this work.

## Team openings and Teams

Connect's Add Teammate Role form now requires an owned `public.teams.id`. The proposed V2 lifecycle uses `create_content`, `set_content_metadata`, `bind_team_opening`, and `publish_content`, then reloads the published row before reporting success. The draft ID survives a failed binding or publishing step. `bind_team_opening`, `update_team_opening`, and `close_team_opening` are **proposals only** in `backend/migrations/035_v2_team_opening_lifecycle.sql`; they are not in the generated deployed contract. The `team_opening` gate remains false.

Connect's Open roles view contains published V2 team openings and collaboration-open ideas/projects. It is not the Teams directory. The Teammates area now links to Teams, and its plus button opens team creation while Open to Teams is selected; while Open roles is selected, it opens the role form. The Teams directory cards and team detail page now read published, open V2 roles linked by `team_opening_details.team_id`; detail roles route to `/v2-content/[id]`. The owner can see their existing team in the Teams directory even when their personal Open to Teams discovery preference is off. Historical team `payload.openRoles` remains separate, so a V2 role is never submitted through a legacy team application path.

The formal team creation screen still writes to retained `public.teams` through shared infrastructure. Existing `public.teams` remains the team record referenced by V2 `team_opening_details.team_id`; the current V2 catalog has no reviewed formal team creation RPC. The Teams screen must not treat a V2 content UUID as a team UUID.

## Current gate values

| Domain | Gate | Status |
|---|---|---|
| Generic content | `V2_CONTENT_DATABASE_WRITES_APPROVED=false` | Blocked |
| Team openings | `V2_TEAM_OPENING_DATABASE_WRITES_APPROVED=false` | Blocked pending migration and tests |
| Reactions, comments, bookmarks | `V2_INTERACTION_DATABASE_WRITES_APPROVED=false` | Blocked |
| Collaboration | `V2_COLLABORATION_DATABASE_WRITES_APPROVED=false` | Blocked |
| Student services | `V2_SERVICE_DATABASE_WRITES_APPROVED=false` | Blocked |
| Academic resources | `V2_ACADEMIC_RESOURCE_DATABASE_WRITES_APPROVED=false` | Blocked |
| Profile | `V2_PROFILE_DATABASE_WRITES_APPROVED=true` | Existing value; this work did not audit or change it |
| Notifications | `V2_NOTIFICATION_DATABASE_WRITES_APPROVED=true` | Existing value; this work did not audit or change it |

Read feature flags do not enable these write domains. The exact deployed RPC grants and RLS rules remain the security boundary.

## Feature status

| Feature | Read | Create/update/delete or lifecycle | Verified runtime |
|---|---|---|---|
| Stories, achievements, projects, ideas | Existing V2 repositories | Generic content gate false | No |
| Polls, problems, help requests | Existing V2 repositories | Generic/interaction gates false | No |
| Team openings | V2 discovery and team detail reads | Proposed scoped RPC lifecycle; gate false | No |
| Formal teams and membership | Retained `public.teams`; V2 membership reads | Existing shared team path; V2 team administration unavailable | No new verification |
| Student services | Existing V2 repository | Service gate false | No |
| Study PDFs and resources | Existing V2 repository | Resource gate false; Storage authorization also required | No |
| Toolkit tools, offers, reviews, bookmarks | Existing Toolkit implementation | Concurrent Toolkit work; assess its separate gates and grants | No new verification |
| Profiles and work experience | Existing V2 profile implementation | Existing profile gate true; not activated by this work | No new verification |
| Likes, comments, votes, bookmarks | Existing V2 interaction repository | Interaction gate false | No |
| Chat, notifications, collaboration | Existing shared services and V2 collaboration repository | Messaging remains shared; collaboration gate false | No new verification |

The chat thread no longer calls `chatService.markRead` automatically. That method intentionally rejects because the generated V2 contract has no verified `studos_v2` read-status RPC. The previous automatic call displayed “Read status could not be saved. Retry to sync.” on every received-message thread even when message loading succeeded. Read status persistence remains blocked pending a reviewed, membership-checked V2 mutation contract and two-account tests. The retained public `mark_chat_read` RPC must not receive V2 conversation or message IDs.

## Verification and staging prerequisites

The read-only staging preflight authenticated two distinct synthetic accounts and saw 390 visible content rows and no visible teams. The user confirmed that the project data is disposable. The local test configuration still reports `STUDOS_TEST_ALLOW_WRITES=false`, so the write test was **not run** and no persistence or cross-account mutation result can be claimed. The test uses `create_content`, `set_content_metadata`, `publish_content`, `edit_content`, and `remove_content`; it does not cover the proposed binding/edit/close RPCs yet. It cleans up its own synthetic rows after a successful run, but tests must be run only in the confirmed disposable staging project.

Executed static checks: `npx.cmd tsc --noEmit -p tsconfig.json` passed; `npm.cmd run lint` passed; `npx.cmd expo-doctor` passed 20/20 checks; Expo web export to a separate temporary directory passed; `git diff --check` passed. The staging test runner reported one skipped test and zero passes. No mobile runtime check was performed.

Before activation: review and apply migration 035 manually in disposable staging; regenerate official database types; run two-account tests for bind, publish, edit, close, private visibility, and unauthorized attempts; verify Connect and Teams on web and mobile; then review the exact production SQL grants and a narrowly scoped gate change. Applying authenticated `EXECUTE` grants makes RPCs callable independently of the frontend, so the approval and test sequence must precede production grants. No global write gate should be enabled based only on compilation.

Other V2 write domains need their own deployed contract and authenticated persistence, ownership, privacy, and regression tests before their gates change. Concurrent Toolkit and Home edits were preserved.
