# StudOS V2 Authentication and Security Test Report

Date: 2026-12-14
Project: `STUDOS`
Project ref: `vkdviiwejdthsrgaxtsg`
Branch: `cleanup/v2-only-codebase`

## Final verdict

**NOT VERIFIED**

The connected Supabase project was inspected successfully and both configured accounts authenticated through genuine Supabase Auth sessions. The supported isolated content/team tests ran, but a deployed function defect prevents a full verification verdict.

No schema, migration, policy, or existing-record changes were made. Test fixtures were uniquely marked and soft-removed by their owner RPCs.

## Environment and connection

| Check | Result | Evidence |
|---|---|---|
| Supabase MCP connection | PASS | Project metadata returned successfully |
| Project identity | PASS | `STUDOS`, ref `vkdviiwejdthsrgaxtsg` |
| Project health | PASS | `ACTIVE_HEALTHY` |
| Region/database | PASS | `eu-west-1`, PostgreSQL 17.11 |
| Frontend URL alignment | PASS | `.env` points to `https://vkdviiwejdthsrgaxtsg.supabase.co` |
| `public` schema | PASS | 42 tables discovered |
| `studos_v2` schema | PASS | 53 tables discovered |
| Migration inspection | PASS | Deployed migration list returned, including formal-team and Connect migrations |
| Production/staging classification | REVIEW REQUIRED | The test configuration explicitly permits this STUDOS project; tests were restricted to uniquely marked fixtures |

## Authentication

| Test | Result | Evidence/blocker |
|---|---|---|
| Account A exists | PASS | `leelachaitanya6@gmail.com` exists, confirmed, with prior sign-in |
| Account B exists | PASS | `studosorganization@gmail.com` exists, confirmed, with prior sign-in |
| Account A genuine login | PASS | Authenticated by the local preflight without printing credentials |
| Account B genuine login | PASS | Authenticated by the local preflight without printing credentials |
| Session validation | PASS | Two distinct Supabase user IDs were returned |
| Cross-account isolation | PASS in completed isolated suites | Account B was distinct and unauthorized operations were checked |

The existing test harness uses these local-only variables; all six were present in `.env.test.local` and their values were not printed:

```text
STUDOS_TEST_SUPABASE_URL
STUDOS_TEST_SUPABASE_ANON_KEY
STUDOS_TEST_USER_A_EMAIL
STUDOS_TEST_USER_A_PASSWORD
STUDOS_TEST_USER_B_EMAIL
STUDOS_TEST_USER_B_PASSWORD
```

Executed command:

```text
node --test tests/v2-staging-preflight.mjs
```

Result: **BLOCKED/SKIPPED** — `Disposable staging credentials are required.`

## Feature test matrix

The following results are based on authenticated executions. The expanded rerun also exposed the missing `public.user_blocks` dependency described below.

| Module | Authorized operation | Unauthorized/isolation operation | Result |
|---|---|---|---|
| Authentication | Login/session validation | Account isolation | PASS |
| Profiles | Own-profile update/privacy | Account B edits Account A | FAIL — expanded run hit missing `public.user_blocks` before profile checks completed |
| Content | Create/read/edit/delete | Cross-owner mutation | PASS in isolated harness; expanded rerun FAIL due missing `public.user_blocks` |
| Comments | Create/update/delete | Cross-owner mutation | PASS |
| Reactions | Add/remove/duplicate prevention | Cross-account effect | PASS |
| Bookmarks | Save/unsave/private visibility | Cross-account visibility | PASS |
| Polls | Vote/duplicate/expiration/results | Cross-account vote effect | PASS — duplicate call remained one persisted vote |
| Ideas | Create/edit/visibility/collaboration | Cross-owner mutation | PASS |
| Problems | Solutions/reviews/permissions | Unauthorized review/action | BLOCKED — no safe cleanup path was available |
| Teams | Opening persistence and unauthorized edit/remove | Private visibility and anonymous denial | PASS — existing team-opening suite |
| Teams | Formal team creation/membership/applications | Unauthorized membership/action | BLOCKED — frontend does not call deployed `create_formal_team` |
| Connect | Team openings and recruitment | Unauthorized recruitment write | PASS for team-opening coverage; recruitment write BLOCKED |
| Toolkit | Submission/review/offer/moderation | Unauthorized owner/moderator action | BLOCKED — mutation cleanup contract not verified |
| Academic resources | Synthetic resource persistence/read/removal | Cross-owner mutation | PASS in isolated harness; expanded rerun affected by missing `public.user_blocks` |
| Messaging | Conversation/message access | Non-member visibility/send | BLOCKED — no disposable conversation fixture was created |
| Portfolio | Achievements/projects/work experience | Cross-account mutation | BLOCKED — no isolated cleanup-safe fixture completed |

## Deployed contract inspection

The deployed V2 contract includes the expected formal-team RPC:

```text
studos_v2.create_formal_team(p_title text, p_visibility text, p_payload jsonb)
```

This is a frontend contract gap: `src/services/v2/teams/v2TeamRepository.ts` still intentionally throws `V2 team creation is unavailable` and does not call the deployed RPC. That was preserved because authenticated ownership, membership, and persistence tests have not been completed; the repository must not begin using the RPC based on metadata alone.

The deployed V2 schema also exposes functions for content, comments, reactions, bookmarks, polls, Connect availability/invitations/recruitment, collaboration requests, problems, profile links/skills/work experience, toolkit submissions/reviews/offers, and messaging. Function signatures must still be exercised through the frontend repositories with real user sessions before compatibility can be declared verified.

The inspected frontend RPC names for content, interactions, comments, polls, collaboration, academic bookmarks, Connect, and Toolkit were present in the deployed `studos_v2` function inventory. This confirms name-level availability only; argument/response and authorization compatibility remain unverified without authenticated calls.

### Blocking runtime defect

The authenticated expanded harness failed while reading an owner-owned published content row because `studos_v2.can_read_content()` references `public.user_blocks`, but the deployed database returned `to_regclass('public.user_blocks') = NULL`. The observed error was:

```text
42P01: relation "public.user_blocks" does not exist
```

This function dependency must be repaired through an approved migration or corrected deployed contract. No table or function was created or modified during testing.

The deployed V2 RLS policy inspection showed authenticated policies for private profiles, conversations, messages, bookmarks, votes, team members, tool ownership, offers, reviews, and content visibility. These policy definitions are evidence of configured controls, not proof that every runtime path behaves correctly; runtime verification remains blocked.

## Security inspection

| Check | Result | Finding |
|---|---|---|
| RLS enabled on discovered tables | PASS for inspected metadata | Supabase table inspection reports RLS enabled on the application tables |
| Anonymous execution of security-definer functions | PASS | No security-definer function in `public` or `studos_v2` was executable by `anon` in the inspected grant query |
| Explicit search path on security-definer functions | PASS | 0 inspected security-definer functions lacked an explicit `search_path` configuration |
| Authenticated execution grants | REVIEW REQUIRED | 21 `public` and 51 `studos_v2` security-definer functions are executable by `authenticated`; authorization behavior requires session tests and function-body review |
| Security advisor | FAIL/REVIEW REQUIRED | Advisor reports broad security-definer exposure warnings for authenticated RPCs |
| Leaked-password protection | FAIL/REVIEW REQUIRED | Supabase advisor reports leaked-password protection disabled |
| Missing `public.user_blocks` dependency | FAIL | Authenticated `can_read_content()` execution raises PostgreSQL `42P01` |
| Storage policies | BLOCKED | No isolated storage fixture was created |
| Concurrent duplicate prevention | BLOCKED | Not exercised beyond idempotent poll vote behavior |

The security advisor findings are not automatically confirmed exploitable vulnerabilities. They are actionable review findings because many authenticated RPCs are `SECURITY DEFINER`; each function must enforce `auth.uid()` ownership or membership internally and use least-privilege grants.

## Frontend compatibility review

The repository already contains V2 repositories and RPC adapters for the inspected domains. The following cannot be declared runtime-compatible until authenticated calls are executed:

- `create_formal_team` and team membership/application flows.
- Connect availability, invitations, recruitment, and opening updates.
- Toolkit submission, review, offer, and moderation paths.
- Content creation/edit/removal and interactions.
- Academic resource submission/edit/privacy behavior.
- Private profile, portfolio, conversation, and message access.

No RPC was invented, renamed, modified, or enabled by this test run.

## Cleanup

| Cleanup item | Result |
|---|---|
| Test fixtures created | Yes — uniquely marked V2 content, comments, reactions, bookmarks, polls, and academic resource records |
| Test fixtures cleaned | Yes — owner RPC soft-removed content; comment/reaction/bookmark state was removed |
| Existing records modified | No |
| Existing records deleted | No; cleanup used soft-removal where supported |
| Historical migrations changed | None |
| Production schema changed | None |

Cleanup verification found the created fixture rows in `removed` state with `deleted_at` set; no active synthetic fixture remained.

## Required next step

Repair or explicitly migrate the missing `public.user_blocks` dependency after reviewing the deployed contract, then rerun the failed profile/content visibility tests. Separately verify formal-team, Toolkit, messaging, portfolio, storage, and recruitment-write contracts with cleanup-safe fixtures. Do not place passwords, access tokens, or service-role keys in chat or Git.

## Summary

- Total tests executed: 2 authenticated integration suites plus preflight; 1 broad suite passed, 1 expanded suite failed on the missing relation
- Passed: authentication, preflight, team-opening suite, core content/interactions/comments/bookmarks/reactions/poll/resource checks, and cleanup
- Failed: expanded content/profile visibility run due PostgreSQL `42P01` missing `public.user_blocks`; leaked-password protection remains disabled
- Blocked: formal teams, Toolkit mutations, problem solutions, messaging writes, portfolio writes, storage, and recruitment writes
- Security vulnerabilities discovered: missing RLS function dependency causing runtime failure; security-definer exposure and disabled leaked-password protection require remediation/review
- Database changes made: isolated test fixtures only; no schema changes or existing-record deletions
- Final verdict: **NOT VERIFIED**
