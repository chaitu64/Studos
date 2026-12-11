type SavedContentError = {
  code?: unknown;
  message?: unknown;
};

const missingSchemaCodes = new Set(['42P01', 'PGRST202', 'PGRST204', 'PGRST205']);

export function formatSavedContentLoadError(source: string, cause: unknown, migrationHint: string): string {
  const error = typeof cause === 'object' && cause !== null ? cause as SavedContentError : undefined;
  const code = typeof error?.code === 'string' ? error.code : undefined;
  const message = cause instanceof Error
    ? cause.message
    : typeof cause === 'string'
      ? cause
    : typeof error?.message === 'string'
      ? error.message
      : '';

  if (code === '42501') {
    return `${source}: database permission denied. Check the authenticated user's RLS policies and grants.${message ? ` ${message}` : ''}`;
  }

  if (code && missingSchemaCodes.has(code)) {
    return `${source}: database relation or API schema unavailable (${code}). Verify ${migrationHint} and the Supabase API schema cache.${message ? ` ${message}` : ''}`;
  }

  return `${source}: ${message || 'request failed'}${code ? ` (${code})` : ''}`;
}
