# StudOS V2-only cleanup report

## Outcome

Cleanup completed on the dedicated local branch `cleanup/v2-only-codebase`.
The repository is now V2-by-default for read domains, has no Next.js runtime
documentation, no local Supabase CLI state, no machine-specific modernize hook
files, and passes TypeScript, ESLint, Expo Doctor, web export, and the available
Node tests.

This report does **not** claim that the repository is fully V2-only. The source
still contains deliberately retained compatibility paths for historical records
and for feature areas whose deployed V2 mutation contract is not verified. The
remaining gaps are listed below rather than hidden behind a flag change.

## Branch and safety

- Branch: `cleanup/v2-only-codebase`
- Base branch: `main`
- No remote push was performed.
- No production Supabase database, storage bucket, migration, or user data was
  changed.
- No Git history was rewritten.
- `.env` was not added, read into this report, or committed.

## Files deleted

- `README.nextjs.local.md` — obsolete Next.js App Router documentation; the
  package uses `expo-router/entry` and contains no Next.js dependency or script.
- `report/SRC_FILE_INVENTORY.md` — path-only inventory superseded by
  `PROJECT_FILE_STRUCTURE.md` and this audit/report pair.
- `supabase/.temp/cli-latest` — local Supabase CLI cache/version state.
- `supabase/.temp/linked-project.json` — local linked-project state.
- `.github/modernize/.runtime/**` — untracked, ignored machine-specific
  migration-agent hooks and telemetry path; not used by Expo, CI, or package
  scripts.

## Files moved or renamed

None. Expo Router route locations were preserved.

## Files consolidated

No runtime components were consolidated based on filename alone. The apparent
duplicate `ConnectExperience.tsx` and `V2TeammatesExperience.tsx` are not
duplicates: the former is the service-side Connect experience and the latter is
the V2 teammate availability/open-roles experience. Both remain imported by
active routes.

## Files changed

- `.gitignore` now ignores `supabase/.temp/`.
- `src/services/v2/core/v2FeatureFlags.ts` now defaults V2 reads on. Only an
  explicit `EXPO_PUBLIC_V2_*='false'` selects the temporary rollback path;
  diagnostics remain development-only and opt-in.
- `src/components/connect/V2TeammatesExperience.tsx` fixed the missing
  `invitationHeader` style, the invalid nullable `ListHeaderComponent`, and the
  React effect lint issue. The Connect V2 UI still includes Open to Teams, Open
  Roles, invitations, recruitment, availability, and application review.
- `tests/v2-staging-preflight.mjs` now skips cleanly when disposable staging
  credentials are absent instead of crashing on a missing `.env.test.local`.
- `PROJECT_FILE_STRUCTURE.md` was updated to remove deleted artifacts.
- `docs/V2_ONLY_CLEANUP_INVENTORY.md` records the pre-deletion classification
  and dependency findings.

## V1 runtime dependencies removed

No V1 feature service was deleted because the audit found active callers and/or
historical-record handling. The important runtime behavior change is that V2 is
now the default read path for Home, academic resources, Idea Hub, Swipe,
interactions, profile, and toolkit. The explicit false rollback remains while
the remaining V1 branches are migrated and verified feature by feature.

## V1 dependencies still required and why

1. Home's legacy feed services remain available for an explicit rollback and
   historical content paths. The V2 feed is active by default.
2. `studentDirectoryService` still assembles some profile sections through
   older services when V2 sections are unavailable. Removing those readers now
   would silently drop posts, problems, help requests, services, resources, or
   historical teams.
3. Shared `public` team identity/application operations remain in `AppContext`.
   The current V2 catalog supports team-opening/connect reads, but the checked-in
   audit states that a complete V2 formal-team/application write contract is not
   available.
4. Resource and service source handling retains `legacy` values so existing
   records can still open and display. New service operations already route
   through the V2 adapter.
5. Auth, Storage, notifications, chat, opportunities, Drive URL handling, and
   academic import/index services are shared infrastructure, not V1 feature
   implementations, and were retained.

## Generated and historical artifacts retained

- `report/database.generated.ts` is imported by V2 repositories and is required
  for the current TypeScript build.
- `docs/audits/database.generated.ts` and the audit catalog remain as historical
  contract evidence; they are not runtime imports.
- Academic/Drive import logs and reports remain because the importer documents
  and writes those paths during operations.
- All `backend/migrations/001–036.sql` files remain. Migration history is not
  deleted based on old naming, and no SQL was executed.
- `skills-lock.json` and `.mcp.json` remain as developer workflow configuration.

## V2 implementation gaps

- The repository still contains compatibility branches and cannot honestly be
  labeled fully V2-only yet.
- Formal team creation, editing, archival, applications, decisions, roster
  authorization, and transactional capacity enforcement need a reviewed V2
  schema/RPC contract before the remaining public-path operations can be
  removed.
- Some toolkit submission/edit/review/offer mutation gates are still governed
  by explicit authorization-test gates. Those gates were not removed.
- V2 Idea Hub submission currently rejects required roles because the reviewed
  V2 content contract does not yet persist them.
- Live two-account staging verification was not run because no disposable
  staging credentials were supplied.
- A fresh deployed Supabase contract check is still required before deleting
  compatibility readers or changing migration behavior.

## Dependencies removed from `package.json`

None. The dependency audit found no Next.js dependency, Next.js script, or
unused dependency that could be removed with sufficient evidence during this
pass. Expo web support and cross-platform packages were preserved.

## Validation results

| Command | Result |
|---|---|
| `& .\\node_modules\\.bin\\tsc.cmd --noEmit` | PASS |
| `& .\\node_modules\\.bin\\eslint.cmd src` | PASS |
| `npx.cmd expo-doctor` | PASS — 20/20 checks |
| `node --test tests/*.mjs` | PASS — 13 passed, 2 skipped because staging credentials are absent |
| `npm.cmd test --if-present` | PASS/no configured npm test script |
| `npx.cmd expo export --platform web` | PASS — exported `dist/` |
| `git diff --check` | PASS; Git emitted only line-ending/global-ignore warnings |
| `npm.cmd run lint` | Expo wrapper did not complete in the available run; direct ESLint passed |

## Final relevant structure

```text
src/
├── app/                         Expo Router routes; unchanged route locations
├── components/                  Shared and feature UI, including V2 Connect
├── context/                     Auth and app state shared by V2 routes
├── hooks/v2/                    V2 feature hooks
├── services/
│   ├── shared/                  Auth, Supabase, chat, storage, notifications
│   └── v2/                      V2 repositories/adapters/write authority
├── types/                       Shared and database types
└── utils/                       Shared formatting/validation helpers
backend/
├── academic_library/            Academic PDF importer and test
├── migrations/                  Historical database migration history
├── server.py                    Optional opportunity API
├── resource_service.py          Resource backend service
├── unstop_extractor.py          Opportunity extraction
└── index_study_resources.py     Study-resource indexing
docs/
├── audits/                      Contract and migration evidence
├── V2_ONLY_CLEANUP_INVENTORY.md Pre-deletion classification
└── V2_ONLY_CLEANUP_REPORT.md    This final report
tests/                           Unit/static and optional staging tests
assets/                          Expo icons and favicon
```

## Recommended next stage

Define and verify the missing V2 formal-team/application contract in disposable
staging. Once two-account persistence, authorization, capacity, and realtime
tests pass, migrate the remaining `AppContext` team operations and then remove
the explicit rollback selector and the now-unreachable V1 branches in separate,
validated commits.
