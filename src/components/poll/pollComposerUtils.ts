export const MAX_POLL_OPTIONS = 8;

export function normalizePollOptions(options: string[]) {
  return options.map((option) => option.trim()).filter(Boolean);
}

export function getPollOptionsError(options: string[], isExternalSurvey: boolean) {
  if (isExternalSurvey) return null;
  if (options.length < 2) return 'Add at least two poll options or enter a survey link.';
  if (options.length > MAX_POLL_OPTIONS) return 'A poll can have up to eight options.';
  if (options.some((option) => option.length > 240)) return 'Each poll option must be 240 characters or fewer.';
  if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
    return 'Poll options must be unique.';
  }
  return null;
}

export function isValidPollSurveyUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || !trimmed.startsWith('https://')) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function toPollCloseAt(value: string, now = new Date()) {
  const date = value.trim();
  if (!date) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error('Choose a valid future close date.');

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const closeAt = new Date(year, month - 1, day, 23, 59, 59);
  if (
    closeAt.getFullYear() !== year ||
    closeAt.getMonth() !== month - 1 ||
    closeAt.getDate() !== day ||
    closeAt <= now
  ) {
    throw new Error('Choose a valid future close date.');
  }
  return closeAt.toISOString();
}

export function formatLocalDateInput(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateInput(value: string, fallback = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate(), 12);

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate(), 12);
  }
  return date;
}

export function localStartOfToday(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
