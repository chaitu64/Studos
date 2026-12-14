# StudOS frontend architecture refactor report

Date: 2026-12-14
Branch: `cleanup/v2-only-codebase`

## Status

The frontend architecture audit is complete and the first feature migration is
complete. Toolkit is now organized under `src/features/toolkit` while its Expo
Router URLs remain unchanged.

This is an incremental refactor, not a claim that every route has already been
migrated. V1 compatibility files were not deleted where the audit found active
callers, historical IDs, or an unverified V2 replacement.

## Completed migration: Toolkit

Moved Toolkit presentation and state ownership into:

```text
src/features/toolkit/
├── components/
│   └── ToolkitToolCard.tsx
├── hooks/
│   └── useV2Toolkit.ts
└── screens/
    ├── SavedToolkitScreen.tsx
    ├── ToolkitDetailScreen.tsx
    ├── ToolkitScreen.tsx
    └── ToolkitSubmitScreen.tsx
```

The original route files remain as thin Expo Router wrappers:

```text
src/app/toolkit/index.tsx
src/app/toolkit/saved.tsx
src/app/toolkit/submit.tsx
src/app/toolkit/[id].tsx
```

The V2 data layer remains authoritative under:

```text
src/services/v2/toolkit/
├── v2ToolkitAdapter.ts
├── v2ToolkitFlags.ts
├── v2ToolkitMutationContract.ts
└── v2ToolkitRepository.ts
```

No screen behavior, route URL, deep link, RPC name, RPC argument, write gate,
or visual token was changed. Relative imports were updated to reflect the new
feature location.

## Files deleted or removed in this refactor stage

No V1 runtime source was deleted. The earlier cleanup already removed obsolete
Next.js documentation, local Supabase CLI state, and local modernize hook state.

Toolkit files were moved from their previous locations; they were not duplicated
or rewritten as a second implementation.

## Architecture decisions

- `src/app/` remains the route boundary and now has thin Toolkit route shells.
- Feature screens, feature hooks, and feature components live together under
  `src/features/toolkit`.
- V2 repositories remain under `src/services/v2` until a later migration can
  move data access without creating duplicate authority.
- Auth context remains shared infrastructure; Toolkit's hook consumes it but does
  not move auth state into the feature.
- Shared design tokens remain in `src/constants/theme.ts` during this stage to
  avoid a broad visual diff. Moving them to `src/shared/constants` is a later
  mechanical step once all consumers are mapped.

## Remaining migration plan

1. Migrate shared UI primitives and theme imports into `src/shared` with
   compatibility exports.
2. Migrate Academic and Notifications, which have clear V2/shared boundaries.
3. Split Connect into feature-owned service and teammate components while
   preserving Open to Teams, Open Roles, invitations, and recruitment.
4. Migrate Chat and Profile hooks/state out of broad route/context files.
5. Migrate Home, Community, Idea Hub, and Swipe after their V2/legacy route
   boundaries are covered by tests.
6. Reduce `AppContext` to genuinely global state.
7. Delete V1 files only after import scans show no callers and the V2 route flow
   is verified.

## V1 files not deleted

The audit found active dependencies on `AppContext`, `ideasService`,
`studentCommunityService`, `postService`, `sharedContentService`, and legacy
source handling in resource/service/profile routes. These remain until their
V2 replacements are verified for historical records, writes, ownership, and
route behavior.

The remaining V1 branches are not being used as the default V2 read path after
the previous cleanup's V2-default change, but they are still reachable through
explicit rollback values and historical IDs. Removing them now would break
compatibility rather than simplify the architecture.

## Validation

| Check | Result |
|---|---|
| TypeScript | PASS: `& .\\node_modules\\.bin\\tsc.cmd --noEmit` |
| ESLint | PASS: `& .\\node_modules\\.bin\\eslint.cmd src` |
| Existing Node tests | PASS: 13 passed, 2 staging tests skipped without credentials |
| RPC signatures | Unchanged; no database calls were edited |
| Route URLs/deep links | Preserved through route wrappers |
| Production database | Not accessed or modified |
| Expo Doctor | PASS: 20/20 checks |
| Web export | PASS: `npx.cmd expo export --platform web` |

## Remaining risks

- Large route files still contain business logic outside Toolkit.
- `AppContext` remains a broad feature state container.
- Direct Supabase access remains in several route/context files and needs
  repository extraction.
- Formal V2 team/application mutation coverage remains incomplete and must not
  be replaced by guessed RPCs.
- No automated import-cycle check is configured yet.
