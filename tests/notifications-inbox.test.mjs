import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatNotificationTimestamp } from '../src/utils/notificationTime.ts';

const screen = await readFile(new URL('../src/app/notifications/index.tsx', import.meta.url), 'utf8');
const appContext = await readFile(new URL('../src/context/AppContext.tsx', import.meta.url), 'utf8');
const safeBack = await readFile(new URL('../src/navigation/safeBack.ts', import.meta.url), 'utf8');

function localIso(year, month, day, hour, minute) {
  return new Date(year, month, day, hour, minute).toISOString();
}

test('notification timestamps use local calendar labels and handle invalid values', () => {
  const now = new Date(2026, 11, 9, 12, 0);
  assert.equal(formatNotificationTimestamp(localIso(2026, 11, 9, 10, 10), now), 'Today · 10:10 AM');
  assert.equal(formatNotificationTimestamp(localIso(2026, 11, 8, 7, 52), now), 'Yesterday · 7:52 AM');
  assert.equal(formatNotificationTimestamp(localIso(2026, 11, 7, 16, 30), now), 'Dec 7 · 4:30 PM');
  assert.equal(formatNotificationTimestamp(localIso(2025, 11, 7, 16, 30), now), 'Dec 7, 2025 · 4:30 PM');
  assert.equal(formatNotificationTimestamp('not-a-date', now), 'Time unavailable');
  assert.equal(formatNotificationTimestamp(undefined, now), 'Time unavailable');
});

test('activity inbox formats timestamps and preserves API-backed notification actions', () => {
  assert.match(screen, /formatNotificationTimestamp\(item\.timestamp\)/);
  assert.doesNotMatch(screen, /styles\.notificationTime\}>\{item\.timestamp\}/);
  assert.match(screen, /if \(!item\.read\) await markNotificationRead\(item\.id\);\s*openAllowedTarget\(item\.actionUrl\);/);
  assert.match(screen, /await markAllNotificationsRead\(\)/);
  assert.match(screen, /disabled=\{markAllLoading\}/);
  assert.match(screen, /loading=\{markAllLoading\}/);
  assert.match(screen, /notificationsLoading \|\| isLoading \?/);
  assert.match(screen, /notificationsError \?/);
  assert.match(screen, /notifications\.length > 0 \?/);
  assert.match(screen, /!item\.read && styles\.notificationTitleUnread/);
  assert.match(screen, /!item\.read \? <View accessibilityLabel="Unread"/);
  assert.match(screen, /case 'message':\s*return <Ionicons name="chatbubble-ellipses-outline"/);
});

test('activity header provides safe back navigation and only shows the bulk action for unread items', () => {
  assert.match(screen, /accessibilityLabel="Go back"[\s\S]*onPress=\{\(\) => safeBack\(\)\}/);
  assert.match(safeBack, /if \(router\.canGoBack\(\)\)\s*\{\s*router\.back\(\);\s*return;\s*\}\s*router\.replace\(fallback/);
  assert.match(screen, /\{hasUnreadNotifications \? \([\s\S]*title="Mark all as read"[\s\S]*\) : null\}/);
  assert.match(screen, /if \(!hasUnreadNotifications \|\| markAllInFlight\.current\) return;/);
});

test('read notifications stay visible and the empty state means no notifications exist', () => {
  assert.match(screen, /notifications\.length > 0 \?/);
  assert.match(screen, /notifications\.map\(\(item\) =>/);
  assert.match(screen, /!hasUnreadNotifications \? \([\s\S]*styles\.allReadMessage/);
  assert.match(screen, /<Text style=\{styles\.emptyTitle\}>Nothing here yet\.<\/Text>/);
  assert.match(appContext, /await notificationService\.markAllRead\(\);\s*setNotifications\(\(rows\) => rows\.map/);
  assert.match(appContext, /await notificationService\.markRead\(id\);\s*setNotifications/);
});
