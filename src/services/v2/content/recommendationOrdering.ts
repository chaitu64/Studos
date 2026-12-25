/** Keep the server's ranked ID order while dropping missing and duplicate rows. */
export function preserveRecommendationOrder<T>(rankedIds: string[], rows: T[], getId: (row: T) => string): T[] {
  const byId = new Map<string, T>();
  for (const row of rows) {
    const id = getId(row);
    if (!byId.has(id)) byId.set(id, row);
  }
  const seen = new Set<string>();
  return rankedIds.flatMap((id) => {
    const row = byId.get(id);
    if (!row || seen.has(id)) return [];
    seen.add(id);
    return [row];
  });
}
