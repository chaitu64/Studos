export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_]{2,29}$/;

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@+/, '').toLocaleLowerCase('en');
}

export function validateUsername(value: string): string | null {
  if (!value) return null;
  if (value.length < 3) return 'Minimum 3 characters';
  if (value.length > 30 || !USERNAME_PATTERN.test(value)) return 'Invalid username format';
  return null;
}

export function usernameSaveError(error: { code?: string; message?: string; details?: string; hint?: string }): string | null {
  const text = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`.toLowerCase();
  if (text.includes('username already taken')) return 'Username already taken';
  if (text.includes('invalid username format')) return 'Invalid username format';
  if (error.code === '23505' && text.includes('profiles_username_unique')) return 'Username already taken';
  if (error.code === '23514' && text.includes('profiles_username_format')) return 'Invalid username format';
  return null;
}
