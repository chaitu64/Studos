# STUDOS Supabase Database Audit

**Status: PARTIAL — live schema and security verification is incomplete.**
**Audit date:** 2026-12-10
**Scope:** Read-only repository review plus the Supabase SQL result exports provided by the project owner.

This report separates verified repository behavior from the limited live database evidence. Checked-in migrations and frontend types are not treated as proof of the deployed schema. No migration, data write, or database change was performed.

## Executive summary

- The SQL Editor exports confirm live rows in `services`, `ideas`, `profiles`, `idea_sparks`, `idea_comments`, `idea_requests`, `idea_collaborators`, and `idea_saves`; `study_resources` has one row.
- `public.idea_actors` is absent in the live project. The current app source does not query it; it appears in the generic database type and the diagnostic target list. This is a stale diagnostic/type reference, not evidence that a current app feature is broken.
- The chat exports include indexes, but not the requested chat columns, constraints, RLS flags, policies, grants, or function definitions. Chat privacy and authorization therefore remain unverified.
- The supplied exports do not include the general relation-policy/grant outputs needed to verify public/private access for the app's other tables.
- The app uses user-scoped Supabase operations for services, resources, profiles, ideas, problems, and chat. Client-side owner filters are visible in source, but they do not replace database RLS; the deployed policies still need inspection.
- `src/types/database.ts` uses open-ended `Record` types and `any`, so it cannot validate live table columns or function signatures.

## Evidence and limits

### Live results received

The following are exact counts reported by the Supabase SQL Editor role, not counts visible to the anon client. Counts do not establish which rows are public or whether authenticated users can access them under RLS.

| Relation | Exists in supplied result | Row count |
|---|---:|---:|
| `idea_actors` | No | — |
| `idea_collaborators` | Yes | 0 |
| `idea_comments` | Yes | 2 |
| `idea_requests` | Yes | 1 |
| `idea_saves` | Yes | 2 |
| `idea_sparks` | Yes | 2 |
| `ideas` | Yes | 1 |
| `profiles` | Yes | 2 |
| `services` | Yes | 1 |
| `study_resources` | Yes | 1 |

The separate resource count export also reports `study_resources_total = 1`.

The `portfolio` export shows these columns, all nullable: `student_id uuid`, `first_name text`, `last_name text`, `college text`, `branch text`, `content_type text`, `content_id uuid`, and `content_title text`. The export does not include its primary key, foreign keys, indexes, policies, grants, or row count.

The chat index export lists indexes for `conversation_requests`, `conversations`, `messages`, and `user_blocks`. It includes:

- Two indexes on `messages(conversation_id, created_at DESC, id DESC)` with different names: `messages_chat_cursor_idx` and `messages_conversation_created_011_idx`.
- A shorter `messages(conversation_id, created_at DESC)` index, which may overlap with the longer cursor indexes.
- Both a unique constraint index and a partial unique index on `(direct_member_low, direct_member_high)` in `conversations`.
- A partial unique index allowing only one pending request per unordered user pair.

These are candidates for an index-usage review, not instructions to drop indexes. Check query plans and production workload before changing any index.

### What the live exports do not establish

The received files do not contain:

- Chat table columns, foreign keys, checks, or RLS-enabled flags.
- Chat policies or table grants.
- Chat function definitions, `SECURITY DEFINER` settings, or execute grants.
- Full schema/constraint/policy/grant results for services, profiles, ideas, resources, and related tables.
- A complete inventory of schemas, relations, or unused database objects.
- Realtime publication membership.

The REST OpenAPI metadata request made with the configured public app key returned HTTP 401 with `Secret API key required`. This blocks that metadata path; it does not prove that the app's normal authenticated PostgREST operations fail.

## Repository integration findings

These are source-code findings, not claims about deployed RLS.

| Feature | Source-side Supabase mapping | Ownership behavior visible in source |
|---|---|---|
| Services | `services` fields include `id, provider_id, title, description, category, price_from, is_active, visibility, created_at`; provider profile lookup uses `profiles.auth_user_id`; saves use `service_saves(user_id, service_id)`. | Create requires the current Auth user and writes `provider_id = user.id`. Update/delete filter by both service ID and `provider_id`. Read queries limit public discovery to public and active rows, except provider-owned views. Database policy behavior is unverified. |
| Study resources | `study_resources` with metadata, Drive URL/file ID, visibility, and uploader ID; saves use `saved_resources`; reports use `resource_reports`; author display joins `profiles`. | Create/update/delete use the current Auth user as `user_id` and owner-filter updates/deletes. The content is external Drive links, not PDF bytes uploaded by this service. Database policies are unverified. |
| Ideas | `ideas`, `idea_sparks`, `idea_comments`, `idea_requests`, `idea_collaborators`, `idea_saves`, and `profiles` appear in the idea service code. | Several mutations include the current Auth user ID or owner filters. The supplied counts confirm these relations except `idea_actors`; actual RLS and active route coverage are not established by the exports. |
| Problems | `problems` plus `problem_votes`, `problem_saves`, `problem_suggestions`, and RPC `get_problem_engagement`. | Vote/save/suggestion writes use the signed-in user and owner-filter suggestion deletion. Live table existence, RLS, and function grants were not supplied. |
| Profiles | `profiles`, `profile_private`, and RPCs `ensure_student_profile` and `save_student_profile`. | Profile updates require the current user ID to match the requested ID. Private profile fields are read separately. The live privacy policies and grants were not supplied. |
| Messaging | `conversation_members`, `conversations`, `conversation_requests`, `messages`, `user_chat_settings`, `user_blocks`, and RPCs including `request_direct_conversation`, `respond_to_conversation_request`, `send_chat_message_029`, and `mark_chat_read`. | Service methods require an authenticated user. This does not establish that database functions and policies enforce the same boundary. The provided chat export only shows indexes. |

The active runtime source under `src/` does not query `idea_actors`; the only source match is the generic database type. The audit diagnostic had treated it as a guaranteed relation, causing the original aggregate query to fail on the live project.

## Findings

### F-01 — Diagnostic assumed a legacy relation existed

**Severity: Low (diagnostic correctness).**

The original aggregate query directly referenced `public.idea_actors`, which is absent. PostgreSQL therefore aborted that query before returning the other counts. The diagnostic at [student_schema_readonly.sql](../backend/diagnostics/student_schema_readonly.sql) was updated to report missing relations and return a null count rather than failing the entire aggregate section.

No table should be created or migration applied to address this diagnostic failure. The app does not issue a runtime query to `idea_actors`.

### F-02 — Chat indexes include possible redundant structures

**Severity: Low (performance review candidate).**

The supplied index output contains duplicate message cursor index definitions and overlapping conversation/message indexes. The direct-pair unique indexes may also overlap depending on nullability and table constraints. No index changes are recommended without query-plan and workload review.

### F-03 — Deployed RLS and function authorization are not yet verified

**Severity: High (audit blocker; not a confirmed vulnerability).**

The requested policies, grants, RLS flags, and function definitions are absent from the provided exports. The chat authorization boundary and public/private access rules cannot be signed off from client code or migration files alone.

### F-04 — Client database typings cannot catch schema drift

**Severity: Medium (maintenance / regression risk).**

`src/types/database.ts` defines relation shapes using `any` and open-ended `Record` mappings. It does not provide authoritative column or RPC argument checking against the live database. This increases the chance that schema changes or migration drift surface only at runtime.

## Functional validation

No live mutation tests were run. The audit was explicitly read-only, and the supplied data was catalog metadata and aggregate counts only. This report does not claim that signup, profile isolation, service CRUD, messaging, realtime, or resource ownership was exercised against the live project.

Static inspection confirms the corresponding service calls and client-side identity filters exist. End-to-end verification still requires policy/function outputs and, if behavior tests are desired, an explicitly approved disposable staging project with dedicated test accounts.

## Required evidence to complete the audit

Please export and share the result sets from these existing read-only diagnostics:

1. `backend/diagnostics/student_schema_readonly.sql`: columns, constraints, relation/RLS flags, policies, grants, and the updated aggregate result.
2. `backend/diagnostics/student_services_schema_and_rls.sql`: service columns, foreign keys, RLS flags, policies, grants, and counts.
3. `backend/diagnostics/chat_security_audit.sql`: chat columns, function definitions/security/execute privileges, policies, RLS flags, grants, and indexes.
4. `backend/diagnostics/team_chat_schema_readonly.sql`: team/chat relation metadata, constraints, policies, grants, PostgREST schema setting, Realtime publication membership, function definitions, and resource count.

The current attachments cover the aggregate counts, `portfolio` columns, a resource count, and chat indexes. They do not include the other result sets above. Redact any personal data if it appears; these scripts are intended to return metadata and aggregate counts, not row contents.

Until those results are available, live schema inventory, relationship completeness, RLS correctness, function security, and missing-table detection outside the supplied set remain **unverified**. Do not apply migrations as part of this audit.
