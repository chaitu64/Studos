/**
 * Hashtags are stored and routed as one token.  In particular, whitespace in
 * a tag is presentation/input noise, not the end of the tag: "Machine
 * Learning" becomes "MachineLearning".
 */
export function normalizeHashtag(value: string): string {
  return value.trim().replace(/^#+/, '').replace(/\s+/g, '');
}

export function normalizeHashtagList(values: string[]): string[] {
  const seen = new Set<string>();
  return values.reduce<string[]>((result, value) => {
    const tag = normalizeHashtag(value);
    const key = tag.toLocaleLowerCase();
    if (!tag || seen.has(key)) return result;
    seen.add(key);
    result.push(tag);
    return result;
  }, []);
}

export function hashtagLabel(value: string): string {
  const tag = normalizeHashtag(value);
  return tag ? `#${tag}` : '';
}
