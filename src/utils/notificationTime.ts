function isSameLocalDay(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

export function formatNotificationTimestamp(timestamp: string | null | undefined, now = new Date()) {
  if (!timestamp) return 'Time unavailable';

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';

  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);

  if (isSameLocalDay(date, today)) return `Today · ${time}`;
  if (isSameLocalDay(date, yesterday)) return `Yesterday · ${time}`;

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' as const }),
  }).format(date);

  return `${dateLabel} · ${time}`;
}
