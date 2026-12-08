import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const home = readFileSync(new URL('../src/app/(tabs)/index.tsx', import.meta.url), 'utf8');
const loader = readFileSync(new URL('../src/components/home/FeedLoadingState.tsx', import.meta.url), 'utf8');

test('initial loading renders exactly two post-shaped skeleton cards with no branding or loading copy', () => {
  assert.match(home, /ListEmptyComponent=\{loading \? <FeedLoadingState\/>/);
  assert.match(loader, /\[0, 1\]\.map/);
  assert.doesNotMatch(loader, /STUDOS|Finding your community|Connecting students|ActivityIndicator|setTimeout/);
  assert.match(loader, /titleSlot/);
  assert.match(loader, /contentSlot/);
  assert.match(loader, /category: \{ width: 28, height: 28/);
  assert.match(loader, /actionIcon: \{ width: 18, height: 18/);
});

test('skeleton shimmer uses one shared motion value, respects reduced motion, and has no overlay layer', () => {
  assert.match(loader, /useReducedMotion\(\)/);
  assert.match(loader, /if \(reduceMotion\) return/);
  assert.match(loader, /const shimmerProgress = useSharedValue\(0\)/);
  assert.match(loader, /progress\.value \+ phase/);
  assert.doesNotMatch(loader, /position: 'absolute'|opacity: 0\.0[0-9]|gradient/i);
  assert.match(home, /ListFooterComponent=\{loading \? <View \/> : loadingMore \?/);
  assert.match(home, /loadingMore \? <FeedLoadingState\/>/);
  assert.doesNotMatch(home, /ActivityIndicator/);
});

test('category reloads clear stale loading-more state and empty/error states are actionable', () => {
  assert.match(home, /else \{\s*setLoading\(true\);\s*loadingMoreRef\.current = false;\s*setLoadingMore\(false\);/);
  assert.match(home, /We couldn’t load this feed/);
  assert.match(home, /Your community starts here/);
  assert.match(home, /Create your first post/);
  assert.match(home, /onPress=\{retryLoad\}/);
});

