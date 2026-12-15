# Profile persistence fix report

## Changes made

- The profile editor now initializes its “First and last name” field from `givenName` and `familyName`, keeping `middleName` in its own field.
- Saving now submits the given and family names as distinct properties. The profile repository already maps those properties to `first_name` and `last_name` and keeps middle name separate.
- Recognized Vasireddy Venkatadri Institute of Technology display text now maps explicitly to `VVIT`; the canonical college value is not changed.

## Persistence safeguards observed

`updateStudentProfile` calls `auth.getUser()` and rejects a session/user mismatch, scopes its update to `auth_user_id = user.id`, propagates Supabase errors, treats a missing returned row as failure, and refreshes the profile before returning. `AppContext.updateProfile` updates app state only after the repository returns successfully. Onboarding drafts are stored under an auth-user-specific AsyncStorage key.

## Remaining gaps / blockers

- The editor submits a broad form payload, so the repository cannot distinguish a form field the user did not touch from an intentional clear. It validates arrays but serializes them in the broad update. Implementing true changed-field semantics requires field-dirty tracking or an explicit patch contract.
- There is no concurrency/version check. A stale form can overwrite a newer value for the same field. A version column/predicate or transactional RPC is needed, with staging verification and existing RLS retained.
- A live authenticated account and isolated local test accounts were unavailable. No live writes, cross-record recovery, or identity correction were attempted.
- No isolated nonproduction database was available to verify RLS, persistence, cross-user denial, duplicate protection, and restart/login behavior. The requested end-to-end completion criterion is therefore not yet met.
- The checked-in migration sources do not include the profile bootstrap trigger or profile RLS definitions needed to verify duplicate creation and write authorization. No migration was created or applied.

## Test status

Passed: `npx.cmd tsc --noEmit`; targeted ESLint for `ProfileScreen.tsx`, `profileService.ts`, and `institutionDisplay.ts`; Expo Doctor (20/20 checks); and `npx.cmd expo export --platform web`.

Backend tests were attempted with `python -m pytest backend/tests backend/academic_library/test_import_academic_pdfs.py` but could not start because `pytest` is not installed (`No module named pytest`). No authenticated profile read/write, cross-user authorization, concurrency, logout/login, persistence, or mobile/desktop visual tests were run. Validation success is not a substitute for database confirmation. Production identity changes and cross-record data recovery remain blocked pending authenticated ownership evidence and explicit approval.
