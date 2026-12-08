const VERIFIED_INSTITUTION_SHORT_NAMES: Record<string, string> = {
  'vasireddy venkatadri institute of technology': 'Vasireddy Venkatadri Institute of Technology',
};

/** Keep stored institution text intact; shorten recognizable address suffixes for display. */
export function formatInstitutionName(value?: string | null): string {
  const name = value?.trim();
  if (!name) return '';
  const lower = name.toLocaleLowerCase();
  const verified = VERIFIED_INSTITUTION_SHORT_NAMES[lower]
    || Object.entries(VERIFIED_INSTITUTION_SHORT_NAMES).find(([key]) => lower.startsWith(`${key},`))?.[1];
  if (verified) return verified;
  return name
    .replace(/\s*,\s*(?:[^,]*(?:\(V\)|\bVillage\b|\bMandal\b|\bPIN\s*[-:]?\s*\d{5,}|\bPINCODE\b|\bCC\s*[-:]?\s*[A-Z0-9-]+)[^,]*)+.*$/i, '')
    .replace(/\s*\([^)]*\b(?:V|M|PIN|CC)[^)]*\).*$/i, '')
    .trim();
}
