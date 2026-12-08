export function formatStudentName(profile: { first_name?: unknown; middle_name?: unknown; last_name?: unknown } | null | undefined): string {
  const name = [profile?.first_name, profile?.middle_name, profile?.last_name]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .map((part) => part.trim())
    .join(' ');
  return name || 'STUDOS member';
}
