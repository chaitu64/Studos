# StudOS V2 publishing fix

Date: 2026-12-13

## Root causes

- The Share Study PDF form used the generic `content` write authority. That authority is intentionally hard-disabled, so academic resource publishing showed the generic V2 write warning even though Service publishing already had an independent gate.
- The Semester field placed its clear `Pressable` inside the open-selector `Pressable`. The semester modal also wrapped its panel and panel controls in a backdrop `Pressable`. Expo Web can render those controls as nested buttons, which causes React's DOM nesting warning.
- The Drive URL normalizer accepted Drive folders as valid Drive URLs. A study PDF needs a file URL.
- The app had no automated regression coverage for the Share screen hierarchy or resource payload mapping.

## Changes

- `src/app/share-resource.tsx`: separated the semester open and clear actions into sibling controls; changed the modal backdrop to a sibling backdrop control and panel `View`; retained labeled controls, the existing dark styling, and the modal close behavior. Submission now uses the shared single-flight guard, displays server errors, preserves form values on error, and retains the existing success route to the refreshed Academic Library.
- `src/services/v2/core/v2WriteAuthority.ts`: added an independent `resource` write domain and a hard-disabled `V2_ACADEMIC_RESOURCE_DATABASE_WRITES_APPROVED` approval. The generic content, interaction, collaboration, and service approvals remain unchanged; Service publishing remains separately gated and disabled.
- `src/services/v2/academic/v2AcademicResourceWriteRepository.ts`: routes create, publish, edit, remove, and attachment operations through the resource approval domain; resource payload construction is centralized; only Google Drive file links are accepted.
- `src/services/shared/storage/driveUrl.mjs`, `driveUrl.d.mts`, and `driveUrl.ts`: moved the existing Drive URL normalizer into a directly testable JavaScript module while retaining the TypeScript import path used by the app.
- `src/services/v2/academic/v2AcademicResourcePayload.mjs` and `.d.mts`: maps the form to the existing `create_content` resource fields, including title, resource category, subject, semester, year, degree, Drive URL and file ID, optional learning links, and public/private visibility.
- `tests/resource-publishing.test.mjs`: added checks for nested interactive controls, Drive link shape, required resource fields, resource payload mapping, server-confirmed submission behavior, errors, and duplicate taps.

Service form validation, payload mapping, service single-flight submission, successful result handling, feed refresh, error preservation, and form close/success notification were already present in the current checkout and were not rewritten. Service writes remain controlled by `V2_SERVICE_DATABASE_WRITES_APPROVED`.

## Database contract review

The generated types at `report/database.generated.ts` and the exported catalog at `docs/audits/V2_LATEST_DATABASE_CATALOG.txt` describe these contracts (the catalog snapshot is dated 2026-12-12):

- `studos_v2.create_content(p_kind content_kind, p_title text, p_description text, p_visibility visibility_kind, p_institution_id uuid, p_details jsonb, p_options text[]) returns uuid`. The catalog reports `SECURITY DEFINER`, authenticated `EXECUTE`, no anonymous `EXECUTE`, and an `auth.uid()` requirement. The resource details allowlist includes `resource_type`, `subject`, `semester`, `study_year`, `degree`, `institution_id`, `external_url`, `external_file_id`, `youtube_link`, and `chatgpt_link`.
- `studos_v2.publish_content(p_id uuid) returns uuid`. The catalog reports authenticated `EXECUTE`, no anonymous `EXECUTE`, and owner checks against `auth.uid()`, including a row lock, deleted-content check, and institution-membership check when visibility is institution-only.
- `studos_v2.edit_content(p_id uuid, p_title text, p_description text, p_category_id uuid default null) returns uuid`. Its catalog body updates only content rows owned by `auth.uid()` that are not deleted and are draft or published.
- `studos_v2.add_external_attachment(p_id uuid, p_url text, p_name text default null) returns uuid`. Its catalog body checks content ownership and accepts HTTPS URLs before inserting an attachment. The PDF URL is stored in `resource_details.external_url` and `external_file_id`; optional YouTube and ChatGPT links use their resource detail fields.
- Service publishing uses the same `create_content` / `edit_content` / `publish_content` workflow with `service_details` fields. The existing service repository uses the canonical V2 category row and reloads the resulting service before reporting success.

This is contract evidence from the checked-in export, not proof that the database still matches that snapshot or that the UI has completed authenticated persistence tests. No database writes were attempted.

## Remaining Supabase blockers

- Both Service and Study PDF write approvals remain **disabled**. No authenticated nonproduction persistence, owner-authorization, or RLS test was run. The warning cannot safely be removed yet; attempting to publish continues to fail closed with a domain-specific message.
- The Share Study PDF form has a free-text College field, but the current `create_content` resource allowlist does **not** accept `legacy_college`, even though the resource detail table has that column. The form currently saves degree and study year but cannot safely persist the free-text college value. The backend needs a reviewed RPC allowlist/update contract for `legacy_college`, or the UI must collect a verified institution UUID through an existing supported relationship. No direct table write was added.
- Drive URL validation proves HTTPS host and file-ID shape and rejects folders. The current publishing workflow has no Drive API or backend access-check operation to verify that the file exists or that its owner has enabled sharing for the intended audience. The form advises public publishers to check Drive sharing settings, but end-to-end file accessibility remains unverified.
- The catalog shows only the `resource_details.content_id` primary key; it does not show a uniqueness rule for `external_file_id`. Rapid duplicate taps and same-account in-flight retries are guarded, but the database does not establish a policy preventing a later or cross-account re-share of the same Drive file. A deduplication policy needs review before adding a database constraint.
- Database signatures and grants are available in the catalog snapshot; live behavior and persistence are not authenticated-tested. The linked Supabase environment was not used for writes or destructive tests.

## Requested architecture files unavailable

The following requested report exports were not present in this checkout and were not replaced with placeholders:

- `report/studos_v2_schema.sql`
- `report/studos_public_schema.sql`
- `report/V2_PHASE_5B_IMPLEMENTATION.md`
- `report/V2_PHASE_5C_STUDY_HUB_IMPLEMENTATION.md`
- `report/V2_PHASE_5D_IDEA_HUB_SWIPE_IMPLEMENTATION.md`
- `report/V2_PHASE_5E_INTERACTIONS_IMPLEMENTATION.md`
- `report/V2_DATABASE_REQUIREMENTS.md`
- `report/V2_REMAINING_INTEGRATION_MATRIX.md`
- `report/V2_PRODUCTION_CUTOVER_PLAN.md`

`report/database.generated.ts`, the catalog snapshot, and other audit reports were available and used for the limited contract review above.

## Verification

- `node --test tests/service-publishing.test.mjs tests/resource-publishing.test.mjs tests/profile-private-identity.test.mjs`: **passed, 12 tests**.
- `npx.cmd expo-doctor`: **passed, 20/20 checks**.
- `npm.cmd run lint`: **completed with 0 errors**; five pre-existing warnings remain in `src/services/ideasService.ts` and `src/services/resourceApi.ts`.
- `npx.cmd tsc --noEmit -p tsconfig.json`: **passed** on the final run.
- No authenticated Supabase write or destructive test was run.
