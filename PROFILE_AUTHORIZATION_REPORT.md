# Profile Authorization and GitHub Analytics Blockers

## Outcome

Phase 3B corrected the V2 block lookup and centralized the profile access decision. Public profile analytics remain deliberately unavailable: the live schema does not establish a profile visibility contract, and `user_settings.preferences` is an opaque JSONB object with a `{}` default. No setting key or default-public behavior was inferred. No migration was applied and migration `20261214190221` was not rerun.

## Identity and schema findings

- Profile identities are `studos_v2.profiles.auth_user_id`, which references the Supabase Auth user identity used by API sessions and cache `user_id`. Backend profile reads filter by `auth_user_id`; a `profiles.id` value must not be used as the authenticated actor identity.
- The block relation is `studos_v2.user_blocks(blocker_id, blocked_id, created_at)`. The former backend code incorrectly queried `public.user_blocks`.
- `profiles` has no explicit visibility field. Live policy `v2_profiles_read` permits authenticated reads (`USING (true)`), which explains profile lookup behavior but does not establish whether public profile surfaces, institution members, or analytics may be viewed.
- `user_settings.preferences` is JSONB, default `{}`. Its `update_user_settings` function validates only that the supplied JSON is an object and merges it. No privacy/visibility key is specified by its contract.
- `studos_v2.institution_memberships` exists with `(user_id, institution_id, verified_at)` and only an owner-read policy. Profiles have no institution ID; `profiles.college` is free text, not an identity key. Institution-only access needs an authoritative profile-to-institution association and a rule based on verified membership.
- No V1 repository is used by the corrected analytics authorization path. V2 PostgREST calls send `Accept-Profile`/`Content-Profile: studos_v2` through `SupabaseGateway`.

## Live policies and grants inspected

Read-only catalog inspection of project `STUDOS` on 2026-12-15 found RLS enabled on `user_blocks`, `profiles`, `user_settings`, and `github_portfolio_cache` (FORCE RLS is false). `authenticated` has SELECT on the cache; the cache policy limits reads to `user_id = auth.uid()`. Authenticated users have SELECT/INSERT/DELETE on `user_blocks`; the SELECT policy exposes only rows where `blocker_id = auth.uid()`, so a viewer-token empty query cannot prove the reverse relationship is absent. The gateway therefore performs a single constrained, two-direction block query using its backend credential only after verifying the viewer session. It returns only a boolean. Authenticated profiles can SELECT all profile rows; profile UPDATE is owner scoped. `user_settings` has an owner SELECT policy. No `anon` table grants were returned for these relations. Direct authenticated cache INSERT/UPDATE/DELETE grants are absent.

The privileged block lookup accepts only viewer and target UUIDs, checks `viewer -> target OR target -> viewer`, has a fixed table/schema/query, and returns only an authorization decision. It does not expose block rows or accept arbitrary table names. The central profile authorization service denies external profile access after the block check because visibility/institution policy is not yet defined. GitHub analytics are checked only after that gate; therefore publication never bypasses profile privacy.

## GitHub cache behavior and write authority

- Owner reads continue using their bearer token and the owner-only RLS policy.
- Public cache reads remain unreachable until an explicit visibility contract exists. Unpublished analytics and blocked viewers cannot be read by another student.
- Refresh, publication, and disconnect use narrowly scoped backend-only cache operations with session revalidation. Direct client writes remain denied by the live grant set.
- Changed account URL invalidates the stale cache; refresh preserves publication only for the same GitHub account ID and username. A changed account begins unpublished. Disconnect clears the profile URL and cache.
- `GITHUB_ANALYTICS_WRITES_ENABLED` defaults false. Production settings now force the flag off even if an environment variable is set. Nonproduction may enable it only after the mandatory authenticated persistence suite passes.
- `.env` labels the test environment `disposable-staging` and has test-user credentials, but its `STUDOS_TEST_SUPABASE_URL` resolves to the same project as the app's configured Supabase URL (`vkdviiwejdthsrgaxtsg`), which is the live `STUDOS` production project identified by Supabase. It also has no `SUPABASE_SERVICE_ROLE_KEY` or backend `SUPABASE_URL`. This is not an isolated staging setup; no test credentials were used and no destructive checks were run. Owner refresh/publish/disconnect persistence is **NOT RUN** against a nonproduction database.

## Missing product contract and minimal proposal

Product must decide whether profiles are `public`, `institution`, or `private`, and define how institution membership affects cross-institution access. The smallest schema proposal is a nullable-free `visibility` column on `studos_v2.profiles` using the existing `studos_v2.visibility_kind` enum (`public`, `institution`, `private`), with a conservative default of `private`. Also define an authoritative profile institution link or explicitly specify how institution visibility can be decided without one. Add only after product approval and a reviewed migration. Until then all public profile analytics are closed. No schema change is proposed as applied in this phase.

## Tests and unresolved checks

`python -m unittest discover -s backend -t . -p "test_*.py" -v` — **PASS, 36 tests**. The tests cover mocked authentication, identity spoofing, owner read, writes-disabled behavior, the V2 block gateway selection, fail-closed profile visibility, account invalidation and in-process refresh concurrency. These are mocked/unit tests, not authenticated database tests. Authenticated database tests 1–20, including owner persistence, direct write denial, persistence concurrency and regression on real profiles, are **NOT RUN** because no isolated nonproduction project and A/B/C test accounts were configured.

### Mandatory test matrix

| # | Authorization case | Result |
|---|---|---|
| 1 | Owner reads own unpublished analytics | Mocked owner-read path exists; authenticated DB **NOT RUN** |
| 2 | Other student denied unpublished analytics | Owner-only cache RLS confirmed by catalog; authenticated request **NOT RUN** |
| 3 | Eligible visitor reads published analytics | **NOT RUN**; no established visibility eligibility contract; public route intentionally denies |
| 4 | Blocked visitor denied published analytics | Mocked gate denies; authenticated DB **NOT RUN** |
| 5 | Reverse-direction block denies | Both directions are in the fixed gateway OR query; authenticated DB **NOT RUN** |
| 6 | Invalid authentication rejected | Mocked API tests **PASS**; live Auth **NOT RUN** |
| 7 | User identity spoofing rejected | Mocked API test **PASS**; live Auth **NOT RUN** |
| 8 | Owner refreshes own analytics | Mocked refresh flow **PASS**; persistence **NOT RUN** |
| 9 | Other student cannot refresh owner analytics | **NOT RUN** against authenticated staging |
| 10 | Owner publishes or hides analytics | **NOT RUN** against authenticated staging |
| 11 | Other student cannot alter publication | **NOT RUN** against authenticated staging |
| 12 | Owner disconnects GitHub | Mocked cache lifecycle coverage; authenticated persistence **NOT RUN** |
| 13 | Other student cannot delete owner's cache | **NOT RUN** against authenticated staging |
| 14 | Direct authenticated table writes denied | Cache grants show no authenticated mutations; live write probe **NOT RUN** |
| 15 | Anonymous protected-table access denied | No anon grants found; live anon probe **NOT RUN** |
| 16 | Cache persists after refresh | Mocked repository flow only; database persistence **NOT RUN** |
| 17 | Account changes invalidate stale analytics | Mocked account-change coverage **PASS**; database invalidation **NOT RUN** |
| 18 | Concurrent refresh stays consistent | In-process mocked lock coverage **PASS**; database/concurrent replica persistence **NOT RUN** |
| 19 | Authorization lookup failure denies public access | Gateway maps errors to fail-closed response; no live failure injection **NOT RUN** |
| 20 | Existing profile functionality unaffected | Backend regression suite **PASS**; authenticated profile regression **NOT RUN** |

Additional local validation: TypeScript **PASS** (`tsc --noEmit`); targeted ESLint **PASS**; Python dependency check **PASS** (`pip check`); Expo Doctor **20/20 PASS**; Expo Web export **PASS**. Local API smoke: `/api/v1/health` returned healthy and unauthenticated GitHub analytics returned 401; `/api/v1/ready` returned 503 because this local process had no backend Supabase configuration, as expected. Mobile/desktop screenshots **NOT RUN**.

To provision staging without creating a paid project, repoint `STUDOS_TEST_SUPABASE_URL` to an existing isolated Supabase nonproduction project and configure its backend environment with `ENVIRONMENT=development`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GITHUB_ANALYTICS_WRITES_ENABLED=false` initially. Supply three staging-only authenticated users A/B/C and synthetic cache fixtures through a reviewed staging-only setup. Then run authorization/persistence tests and enable writes only in that nonproduction deployment. Never set the service key in Expo or `EXPO_PUBLIC_*`.

## Dependency advisories

The previous report recorded 14 npm advisories. A fresh `npm audit --json` attempt failed because the npm registry audit endpoint returned an error; therefore current severity, dependency path, production/development scope, affected functionality, and compatible fixes could not be verified. No dependency was changed and `npm audit fix --force` was not run. Advisory classification is **NOT VERIFIED** and remains a release check.

## Remaining blockers

1. Product must define profile visibility and institution access; add the minimal migration only after approval.
2. Provision an existing isolated nonproduction Supabase environment and A/B/C test identities, then run the 20 authenticated tests.
3. Verify authenticated cache persistence, refresh concurrency, and lifecycle invalidation before enabling writes in nonproduction.
4. Re-run dependency audit when registry access is available; classify all advisories and remediate compatible issues.
5. Complete remaining Phase 3B validation and capture mobile/desktop Stats screenshots where a device/browser session is available.

Phase 4 / Work portfolio redesign must not start until these authorization blockers and required staging checks are resolved.
