export type ResourceSearchFilters = {
  content: string;
  details: string;
};

export function buildResourceSearchFilters(raw: string): ResourceSearchFilters | null {
  const normalized = raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const term = normalized.replace(/[\\%*_(),]/g, ' ').split(/\s+/).filter(Boolean).join('%');
  if (!term) return null;

  const pattern = `%${term}%`;
  return {
    content: `title.ilike.${pattern},description.ilike.${pattern}`,
    details: `subject.ilike.${pattern},resource_type.ilike.${pattern},degree.ilike.${pattern},legacy_college.ilike.${pattern}`,
  };
}
