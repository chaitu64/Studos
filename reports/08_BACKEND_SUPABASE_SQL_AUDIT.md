# Backend, Supabase and SQL audit (read-only)

## Backend inventory and dependencies

`npm run start:backend` → `python backend/server.py` serves the Unstop opportunities API and imports `backend/unstop_extractor.py`. Academic PDF operations are separately located under `backend/academic_library/import_academic_pdfs.py`; study-resource indexing uses `backend/index_study_resources.py` and `backend/resource_service.py`. Test modules exist for the indexer/importer. These are distinct workflows; the academic importer must not be removed with the Unstop extractor.

| ID | Path | Classification | Evidence / action |
|---|---|---|---|
| AUD-0060 | `backend/server.py`, `backend/unstop_extractor.py` | OBSOLETE FEATURE / ACTIVE | Runtime command and frontend URL use exist; blocked until full Opportunities retirement is approved |
| AUD-0061 | `backend/academic_library/import_academic_pdfs.py`, `backend/academic_library/*` | KEEP | PDF importing/audit/report workflow; requirements and operator docs reference it |
| AUD-0062 | `backend/index_study_resources.py`, `backend/resource_service.py` | KEEP / REVIEW | Referenced by scripts/tests and academic resource indexing; inspect operator invocation before changes |
| AUD-0063 | `backend/migrations/001_studos_social.sql` | HISTORICAL MIGRATION — PRESERVE | README says it conflicts and must not be run. That is not permission to delete applied/history SQL |
| AUD-0064 | `backend/migrations/002`–`039` | HISTORICAL/PENDING STATUS UNKNOWN — PRESERVE | Ordered migrations define schema, triggers, RLS, RPCs and constraints; applied status cannot be inferred from filenames |
| AUD-0065 | `supabase/migrations/20261213213513_services_write_and_accepted_chat.sql`, `20261213214051_team_match_application_lifecycle.sql`, `20261214065132_fix_create_formal_team_schema.sql`, `20261214070000_fix_service_create_content_contract.sql`, `20261214110000_idea_roles_in_create_content.sql` | PENDING/DEPLOYMENT UNKNOWN — PRESERVE | Local migration files; no live database comparison/application was performed |
| AUD-0066 | `supabase/migrations/20261214083633_populate_team_opening_details_from_team.sql`, `supabase/previews/*`, `supabase/backfills/*` | UNTRACKED user work — REVIEW | Worktree contains proposed migration/backfill/preview artifacts; do not apply or alter them during audit |
| AUD-0067 | `supabase/.temp/cli-latest` | GENERATED ARTIFACT TRACKED | `git ls-files -ci --exclude-standard` confirms it is tracked despite ignore rule; inspect git history and local workflow before untracking |
| AUD-0068 | `report/database.generated.ts`; `src/types/v2Database.generated.ts` | Old generated type path is deleted; untracked replacement currently satisfies compile | 13 V2 imports now resolve through `src/types/v2Database.generated.ts`; current TypeScript passes. File provenance and parity with deployed schema were not verified; do not treat compile success as contract verification |

## Database access conclusions

Code refers to V2 schema through `v2ReadRepository`/`.schema('studos_v2')` and shared client infrastructure. `public` usage is not inherently V1: Auth-linked profiles, institutions, storage helpers, chat and shared infrastructure remain valid categories. SQL migrations include historical `public` objects, auth triggers, RLS, RPCs and deployment safeguards. This audit did not connect to Supabase or inspect current live schemas, policies, grants or applied migration history; no claim about deployed schema parity is made.

## Security and secrets

`.env` and `.env.test.local` exist locally; values were not read into reports or printed. `.gitignore` excludes `.env`/`.env.*` but re-includes `.env.example`; that example file is absent in this worktree. No service-role key exposure was confirmed by this audit. Credential scanning was not performed by printing or exporting secret values.

## Cleanup execution update — 2026-12-14

Removed `backend/unstop_extractor.py` and the Unstop cache/categories/opportunity endpoint from `backend/server.py`. The resource API server, academic PDF importer, indexer and resource service remain. No backend dependency was removed; `backend/requirements.txt` still contains the academic PDF dependency.

**SQL files removed: 0.** Historical migrations 001–039, local Supabase migrations, previews, backfills and generated database types were preserved because applied state and deployed-schema parity are not established. The untracked migration/backfill/preview files and generated type provenance remain review items. No migration was applied and no database was accessed or modified. Academic resource tests passed (11 across the indexer and importer suites); this does not verify a deployed resource service.
