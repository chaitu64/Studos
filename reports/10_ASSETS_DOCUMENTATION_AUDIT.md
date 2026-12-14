# Assets and documentation audit

## Architecture documentation update — 2026-12-14

Added `docs/STUDOS_V2_ARCHITECTURE.md` as the single architecture map. `README.md` now describes the feature-first source layout and five-tab order. No assets or historical audit files were removed.

## Cleanup execution update — 2026-12-14

No assets or standalone documentation files were deleted in this cleanup. The existing `README.md` was updated to remove obsolete Unstop/backend setup guidance. All icon and platform assets remain. The pre-existing deleted `docs/` and `report/` paths shown in the starting worktree remain untouched; they are user changes, not deletions made by this cleanup. Audit reports were retained and updated in place.

## Assets

Tracked visual assets under `assets/` include `icon.png`, `android-icon-background.png`, `android-icon-foreground.png`, `android-icon-monochrome.png`, and `favicon.png`. `app.json` explicitly references all five platform assets. No orphaned visual asset is proven. Dynamic/runtime image URLs and assets in code require actual bundler analysis before deletion. No fonts, local image galleries or static opportunity fixtures were proven from the asset listing.

## Documentation and generated artifacts

| ID | Path(s) | Evidence | Classification |
|---|---|---|---|
| AUD-0080 | `README.md` | Current setup/migrations/auth, but documents active Unstop, old schema setup and `.env.example` absent in worktree | KEEP + update candidate after feature decisions |
| AUD-0081 | `backend/migrations/README.md` | Migration operator guidance | KEEP; verify exact current SQL before execution |
| AUD-0082 | 30 tracked docs/reports currently deleted in working tree | `git status` shows deletions; previous docs include database catalog, generated types, security tests and migration audits | User/worktree change; not audit deletion. Preserve status; important type/catalog files are referenced by code/report history |
| AUD-0083 | `supabase/.temp/cli-latest` | Tracked CLI-generated cache marker | GENERATED/TRACKED anomaly; manual review, no action taken |
| AUD-0084 | `backend/drive_index_log.jsonl`, `backend/drive_index_report.json`, `backend/academic_library/import-log.jsonl`, `import-report.json` | Report/log named outputs; inspect ignore/tracking state and scripts | Generated/report artifacts may be reproducible but could be operational records; not safe to delete from name alone |
| AUD-0085 | `docs/IDEAS_DISCOVERY_IMPLEMENTATION.md` | Deleted in worktree but exists in current Git HEAD; prior commit report says it documents feature | Preserve as user state; inventory records deleted path |
| AUD-0086 | `skills-lock.json`, `.mcp.json` | Developer integration config | KEEP pending developer workflow decision |

The audit did not restore or overwrite any deleted documentation. Historical SQL and catalog evidence are not interchangeable with stale prose; preserve until an explicit documentation cleanup is approved.
