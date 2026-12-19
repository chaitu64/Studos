export const PROFILE_BIO_MAX_LENGTH = 160;

/** Count Unicode code points, matching PostgreSQL char_length for UTF-8 text. */
export function profileBioLength(value: string): number {
  return Array.from(value).length;
}

/** Enforce the bio limit without splitting UTF-16 surrogate pairs. */
export function limitProfileBioInput(value: string, maxLength = PROFILE_BIO_MAX_LENGTH): string {
  return Array.from(value).slice(0, maxLength).join('');
}

/** Existing over-limit text may be retained unchanged while other fields are edited. */
export function isProfileBioValidForUpdate(value: string, original: string): boolean {
  return profileBioLength(value) <= PROFILE_BIO_MAX_LENGTH || value.trim() === original.trim();
}
