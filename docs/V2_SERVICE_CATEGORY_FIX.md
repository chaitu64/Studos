# StudOS V2 Service Category Fix

## Findings

The error is produced when the picker query returns no rows beneath the exact `student-services` parent. The picker was intentionally scoped to that taxonomy, but the seed SQL that creates this parent and its children had only been proposed, not applied. The form also previously hardcoded six generic values (`tutoring`, `design`, `development`, `writing`, `documentation`, `other`) and the repository treated the selection as an exact global slug. V2 requires the canonical category UUID on `contents.category_id`.

The local live-catalog export confirms that `studos_v2.categories` has `id`, `name`, `slug`, and `parent_id`, a unique slug, and authenticated SELECT RLS. It does not include category rows. A live REST read was attempted with the configured public key and returned HTTP 401 / SQLSTATE 42501, `permission denied for schema studos_v2`. Thus I cannot identify which individual listed slug exists or is missing in the live directory. The exact failed option is not inferable from the catalog schema alone.

## Frontend correction

- The shared Add Service category picker is now a dropdown. It loads category records from `studos_v2.categories`, displays actual database names, stores canonical IDs, and includes a retry action for request failures.
- The query prefers children of the `student-services` taxonomy root. If that root is absent or has no children, it recognizes only the explicit `service-` slug namespace. Academic resource categories and general content categories are not fuzzy-matched or presented as services.
- Service creation and editing resolve the selected ID from that scoped directory. The selected database slug is used only for payload validation; the category UUID remains the relationship value.
- V2 service reads now expose the category's display name and canonical `categoryId`. Editing a service uses that ID rather than trying to convert its display name back into a hardcoded slug.
- The same picker is used by the Home service composer, so that entry path also supplies canonical V2 IDs.
- If service categories are absent or inaccessible, the form shows a real loading/error/empty state and cannot submit a guessed category.

Academic resources use the existing `resource_details` fields and their own Study Hub workflow. No PDF metadata, file, service, post, category ID, or existing content relationship was changed by this work.

## Additive SQL proposal

`report/V2_SERVICE_CATEGORIES_SETUP.sql` is a transactional, additive proposal for eleven service choices under a dedicated `student-services` parent. It uses stable slugs for Web Development, App Development, UI/UX Design, Graphic Design, Video Editing, AI & Machine Learning, Data Science, Tutoring, Content Writing, Digital Marketing, and Other Services. It preserves existing IDs through `ON CONFLICT DO NOTHING`, and aborts if a conflicting slug is already attached elsewhere. It adds rows only; it does not rename, delete, or reparent existing categories or alter content.

The proposal was not executed. Because the live category rows could not be read, the owner must run the authenticated preflight described below and review conflicts before applying it. Applying this seed is only necessary for choices confirmed missing from the service taxonomy.

Authenticated read-only preflight:

```sql
select child.id, child.name, child.slug, child.parent_id, parent.slug as parent_slug
from studos_v2.categories child
left join studos_v2.categories parent on parent.id = child.parent_id
where child.slug = 'student-services'
   or child.parent_id = (select id from studos_v2.categories where slug = 'student-services')
   or child.slug in (
     'service-web-development', 'service-app-development', 'service-ui-ux-design',
     'service-graphic-design', 'service-video-editing', 'service-ai-machine-learning',
     'service-data-science', 'service-tutoring', 'service-content-writing',
     'service-digital-marketing', 'service-other'
   )
order by parent_slug nulls first, child.name, child.slug;
```

Review the rows and execute the SQL proposal through the approved database review workflow only if options are genuinely missing and slug/parent preconditions are satisfied.

## Verification

- Static source review confirms the form now renders every returned service child category and returns its canonical ID. It no longer uses the six hardcoded values for database lookup.
- A focused regression test checks ID resolution for all eleven proposed choices and confirms slug-like text is not accepted as an ID.
- Service payload tests continue to verify field mapping and INR price validation.
- `node --test tests/service-publishing.test.mjs`: PASS, 5 tests / 0 failures.
- `npx.cmd tsc --noEmit -p tsconfig.json`: PASS, exit code 0.
- `npm.cmd run lint`: PASS, exit code 0.
- `npx.cmd expo-doctor`: PASS, 20/20 checks.
- `git diff --check`: PASS, exit code 0; only existing Git LF/CRLF normalization warnings were printed.
- No authenticated category query, service creation/publish, cleanup, ownership test, or PDF runtime test was performed. The available API key could not read `studos_v2`; no separate authenticated nonproduction session was available. No database writes were attempted.

## Service publishing readiness

The category lookup defect is corrected in source, and the dropdown will work after the reviewed taxonomy seed is applied. The seed has not been applied and live categories could not be inspected. Authenticated persistence/authorization tests have not been run. The current checkout has `V2_SERVICE_DATABASE_WRITES_APPROVED = true`; this task did not change it. The service write path may therefore attempt writes when a user submits, but successful persistence and ownership security are **not verified**. The current write-authority source also contains other enabled approvals; this task did not change any write gates.
