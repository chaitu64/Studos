# StudOS V2-only cleanup inventory

## Audit status

Audit performed on 2026-12-13 on branch `cleanup/v2-only-codebase`.

This is the pre-deletion inventory required by the cleanup plan. It is based on
the checked-in import graph, Expo Router routes, package scripts, environment
flags, Supabase schema/RPC calls, tests, and the existing V1/V2 audit reports.
No Supabase database or remote Git repository was changed.

The repository is **not yet V2-only**. Several V2 paths are implemented, but
some V2 feature reads are opt-in, some V2 writes remain safety-gated, and the
formal team/application mutation contract is explicitly documented as missing.
Deleting every file containing `legacy`, `public`, or `V1` would therefore
remove active compatibility and shared infrastructure.

## Classification summary

| Classification | Current scope |
|---|---|
| Active V2 implementation | `src/services/v2/**`, V2 routes/adapters/repositories, V2 hooks, V2 collaboration/connect/toolkit/academic/content flows, migrations 035–036 where they define deployed V2 objects. |
| Shared infrastructure required by V2 | `src/context/**`, `src/services/shared/**`, Supabase client/auth/storage/notifications/chat, common UI, route layouts, types, theme, utilities, backend opportunity/PDF/index services. |
| Legacy V1 implementation | V1 branches in Home, profile, directory, Idea Hub, Study Hub/resource routes, service/detail flows, and shared `public`-schema content operations. These are still reachable when flags are false or when historical rows are opened. |
| Duplicate/superseded implementation | `README.nextjs.local.md` is an obsolete Next.js description; the current package entry is Expo Router. Some root service files are compatibility facades rather than duplicates and must remain until their callers are migrated. |
| Generated/temporary artifact | `supabase/.temp/**`, Python `__pycache__/**`, import/index JSONL/JSON reports, generated database type snapshots, and `.github/modernize/.runtime/**`. |
| Unused/orphaned | No source file is safe to classify as orphaned solely by filename. The current TypeScript build already has two errors in `V2TeammatesExperience.tsx`; those must be fixed before import-graph conclusions are trusted. |
| Historical migration to preserve | `backend/migrations/001–036.sql` and migration README. Applied/deployed history cannot be inferred from filenames, and migration 015 is destructive. |

## Runtime dependency findings

### Active V2 routes and feature domains

- `src/app/(tabs)/index.tsx` has a complete V2 feed path through
  `v2FeedRepository`, `v2FeedAdapter`, and `V2ContentDraft`, but still contains
  a complete V1 feed branch and V1 interaction handlers.
- `src/app/academic-library/**` uses the V2 academic repository when the
  academic flag is enabled and still has a legacy Study Hub branch.
- `src/app/ideahub/submit.tsx` has a V2 content-draft path and a V1
  `AppContext.submitIdea` path. The V2 path currently rejects required roles
  because that V2 contract is not implemented.
- `src/app/(tabs)/profile.tsx` and `src/app/student/[type]/[id].tsx` load V2
  portfolio/collaboration pages but retain legacy reads for unsupported or
  historical sections.
- `src/app/teams/**`, `src/app/team-opening/[id].tsx`, and
  `src/components/connect/V2TeammatesExperience.tsx` consume V2 team-opening,
  connect, and collaboration repositories. Formal team creation/application
  writes are not fully represented by a verified V2 contract.
- `src/app/toolkit/**` uses V2 repositories and hooks. Submission, edit, offer,
  bookmark, and review mutation gates must not be removed until the documented
  authenticated staging tests are complete.
- Chat, auth, notifications, storage, opportunity extraction, academic PDF
  importing, and Drive indexing are shared/active infrastructure, not V1 code.

### V1/runtime dependencies still present

| Area | Evidence | Safe action now |
|---|---|---|
| Home feed | `index.tsx` calls `getIdeas`, `studentCommunityService`, `postService`, and `studentServicesService` when `V2_HOME_FEED` is false. | Do not delete these services until the V2 feed covers all active create/read/detail/interactions and the default is changed. |
| Idea Hub/Swipe | `V2_IDEA_HUB` and `V2_SWIPE` are environment-controlled; the local `.env` does not define both, so they default false. | Make the verified V2 read path the code default only after checking its empty/error behavior; preserve V1 routes for historical IDs until route migration is complete. |
| Interactions | `V2_INTERACTIONS` gates resource/content interaction UI. | Preserve the gate if it is still a safety/readiness gate; it is not a V1 fallback by itself. |
| Profile/directory | `studentDirectoryService` combines V2 profile data with legacy reads for posts, ideas, services, resources, problems, help, and teams. | Migrate section-by-section; do not remove the facade or legacy readers yet. |
| Teams | Existing app context uses shared `public.teams` team identity and legacy application operations; V2 listing/openings exist but the formal V2 mutation model is documented as absent. | Preserve current reads/writes and migration history; report this as a V2 gap. |
| Services/resources | Root names are partly compatibility boundaries: `studentServicesService.ts` re-exports the V2 service adapter, while `resourceApi.ts` still supports both source types. | Keep until all callers and historical resource handling are V2-normalized. |

## Flags and safety gates

`src/services/v2/core/v2FeatureFlags.ts` currently controls:

`V2_HOME_FEED`, `V2_ACADEMIC_RESOURCES`, `V2_IDEA_HUB`, `V2_SWIPE`,
`V2_INTERACTIONS`, `V2_PROFILE`, `V2_TOOLKIT`, and development-only
`V2_DIAGNOSTICS`.

`src/services/v2/core/v2WriteAuthority.ts` and
`src/services/v2/toolkit/v2ToolkitFlags.ts` control mutation approval. These
must not be deleted merely because their current constants are true/false;
they protect database writes and are referenced by active UI and repositories.

The cleanup can remove a selector flag only when its V2 path is the unconditional
verified path and all false-branch imports disappear. The current source does
not meet that condition for Home, Idea Hub, Swipe, interactions, profile, or
academic resources.

## Files approved for cleanup after inventory

These files/directories have no application import or package-script dependency
and describe obsolete tooling or local state:

1. `README.nextjs.local.md` — obsolete Next.js documentation; no Next.js
   dependency, config, route, or script exists in `package.json`.
2. `supabase/.temp/cli-latest` — local CLI version state.
3. `supabase/.temp/linked-project.json` — local linked-project state; the
   project ref is already represented by local MCP tooling and the file is not
   application source.
4. `.github/modernize/.runtime/**` — untracked, ignored migration-agent hooks
   pointing at a machine-specific VS Code extension path; not CI or Expo code.

`skills-lock.json` and `.mcp.json` are retained: they are developer-tool
configuration and are not proven dead. Generated import/index reports and
database snapshots are retained during cleanup because they support audit
review; removal can be proposed separately after the final report is accepted.

## Baseline validation

`& .\\node_modules\\.bin\\tsc.cmd --noEmit` passes after fixing the active V2
Connect component. The fix uses an optional header component, adds the missing
`invitationHeader` style, and avoids direct state updates in the effect body.

## Planned safe sequence

1. Remove only the approved obsolete docs/local artifacts and add
   `supabase/.temp/` to `.gitignore`.
2. Fix the active V2 Connect TypeScript errors.
3. Re-run TypeScript and inspect the complete remaining V1 import graph.
4. Normalize verified V2 defaults and remove only unreachable V1 branches in
   small feature-specific changes.
5. Re-run TypeScript, lint, tests, Expo Doctor, web export, and diff checks.
6. Write `docs/V2_ONLY_CLEANUP_REPORT.md` with exact deletions, moves,
   consolidations, remaining gaps, and validation results.
