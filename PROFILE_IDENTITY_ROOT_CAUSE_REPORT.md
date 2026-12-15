# Profile identity root cause report

## Scope and identity result

The app’s owner profile read calls `supabase.auth.getUser()` and selects `studos_v2.profiles` with `.eq('auth_user_id', user.id)` in `src/services/shared/profiles/profileService.ts`. It does not resolve the owner by `profiles.id`. Public directory and activity reads generally key their maps by `auth_user_id`; `studentDirectoryService.ts` explicitly preserves `profiles.id` separately as `profileId` and auth UUID as `authUserId`.

The current device’s authenticated Supabase session is not available in this workspace. Therefore the authenticated user ID, matched profile ID, exact stored identity fields, arrays, timestamps, onboarding state, duplicate count for that auth user, and relation of either supplied record to that user cannot be verified here. No private rows or credentials were queried or included. The two supplied records remain separate and untouched. No ownership-based recovery conclusion can be made.

## Code evidence

- `src/services/shared/profiles/profileService.ts`: `getStudentProfile` confirms the session with `auth.getUser()` and reads by `auth_user_id`; query errors propagate. This is the canonical owner mapping observed in the client.
- `src/services/shared/profiles/profileService.ts`: the joined display name is composed from stored first, middle, and last name. With a single matching row, this cannot itself append last name twice unless the stored fields contain repeated text or another layer duplicates it.
- `src/features/profile/screens/ProfileScreen.tsx`: the edit control was labeled “First and last name” but initialized with the full display name, including middle name. Save logic also submitted middle name separately and reconstructed a combined name. This was a concrete path for name parts to be duplicated or shifted on edit.
- `src/context/AuthContext.tsx`: profile loads are keyed by session user ID and guarded against stale requests/session switches. `src/context/AppContext.tsx` stores the refreshed profile only after update success.
- `src/services/shared/profiles/profileService.ts`: V2 writes are owner-scoped by `auth_user_id`; zero returned rows throw. However, the update sends a broad field payload and does not use a version predicate, so concurrent edits to the same field can overwrite each other.
- `src/services/shared/auth/authService.ts`: sign-in performs no profile-row write; account initialization is documented as a database trigger. The trigger/migration definition was not present in the checked-in migration sources, so duplicate-creation behavior cannot be established from this checkout.
- `src/services/sharedContentService.ts` and `src/services/studentDirectoryService.ts`: public profile mappings use auth ownership IDs for content identity and profile row ID separately. No evidence was found that the owner profile screen directly selects another row by `profiles.id`.

## Conclusion

The observed duplicate name can be explained by the full-name/middle-name edit mapping and/or repeated stored name parts. The code inspected does not establish whether Record A or Record B belongs to the currently signed-in account. Likewise, there is no evidence that skills or interests were deleted: the owner read uses the authenticated `auth_user_id` and returns that row’s arrays, but its live row was unavailable. A wrong-account selection, duplicate row for one auth user, or data loss is not confirmed.

Do not change identity fields or copy arrays between the supplied rows until an authenticated owner session or another trustworthy ownership link establishes the canonical record. Required verification fields are auth user ID; matching profile ID and auth_user_id; first/middle/last name; skills/interests; onboarding flag; created/updated timestamps; and count of rows for that auth_user_id.
