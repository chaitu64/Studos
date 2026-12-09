export function addUniqueStrings(existing: string[], incoming: string[]): string[] {
  const result = [...existing];
  const seen = new Set(existing.map((value) => value.trim().toLowerCase()));

  for (const value of incoming) {
    const trimmed = value.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      result.push(trimmed);
      seen.add(key);
    }
  }

  return result;
}

export function splitCommittedValues(value: string): { committed: string[]; draft: string } {
  const parts = value.split(',');
  return {
    committed: parts.length > 1 ? parts.slice(0, -1).map((part) => part.trim()).filter(Boolean) : [],
    draft: (parts[parts.length - 1] || '').trimStart(),
  };
}

export function parseIdeaLinks(value: string): { links: string[]; invalidLinks: string[] } {
  const values = value.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean);
  const links: string[] = [];
  const invalidLinks: string[] = [];

  for (const item of values) {
    try {
      const url = new URL(item);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
        invalidLinks.push(item);
      } else {
        links.push(item);
      }
    } catch {
      invalidLinks.push(item);
    }
  }

  return { links, invalidLinks };
}

export function adjustTeamSize(size: number, change: -1 | 1): number {
  return Math.min(6, Math.max(2, size + change));
}
