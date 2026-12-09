import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const feed = await readFile(new URL('../src/components/home/HomeFeedItem.tsx', import.meta.url), 'utf8');
const home = await readFile(new URL('../src/app/(tabs)/index.tsx', import.meta.url), 'utf8');
const tabs = await readFile(new URL('../src/app/(tabs)/_layout.tsx', import.meta.url), 'utf8');
const icons = JSON.parse(await readFile(new URL('../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json', import.meta.url), 'utf8'));

test('feed labels use concise categories and display only persisted community records', () => {
  for (const label of ['Idea', 'Problem', 'Build', 'Help Needed', 'Post', 'Resource', 'Service', 'Poll']) assert.ok(feed.includes(`'${label}'`));
  assert.doesNotMatch(feed, /const sample|styles\.sampleLabel|DEMO/);
});

test('feed previews keep tags compact and descriptions bounded while opening full details', () => {
  assert.match(feed, /tags\.slice\(0, 3\)/);
  assert.match(feed, /<Text style=\{styles\.description\} numberOfLines=\{4\}>/);
  assert.match(feed, /longText \? <Text accessibilityRole="link" onPress=\{\(event\) => \{ stop\(event\); onOpen\(\); \}\}/);
  assert.doesNotMatch(feed, /const \[expanded, setExpanded\]/);
  assert.match(feed, /onSpark/);
  assert.match(feed, /onCollaborate/);
  assert.match(feed, /onAuthor/);
  assert.match(feed, /onOpen/);
});

test('shared feed action bar keeps fixed icon positions, compact spacing, and accessible names', () => {
  assert.match(feed, /actions: \{[^}]*flexDirection: 'row'[^}]*marginTop: 12/);
  assert.match(feed, /compactActions: \{ flexDirection: 'row', alignItems: 'center', gap: 0 \}/);
  assert.match(feed, /action: \{ minWidth: 36, minHeight: 44,[^}]*gap: 2/);
  assert.match(feed, /iconOnlyAction: \{ width: 44, minWidth: 44, maxWidth: 44/);
  assert.match(feed, /actionIconSlot: \{ width: 20/);
  assert.match(feed, /<View style=\{styles\.actionIconSlot\}><Ionicons name=\{icon\} size=\{18\}/);
  assert.match(feed, /actionCount: \{ minWidth: 18,[^}]*fontSize: 12/);
  assert.match(feed, /!showLabel && styles\.iconOnlyAction/);
  assert.match(feed, /icon=\{post\.isLiked \? 'heart' : 'heart-outline'\}/);
  assert.match(feed, /icon=\{isSaved \? 'bookmark' : 'bookmark-outline'\}/);
  assert.match(feed, /typeof value === 'number'/);
  assert.match(feed, /accessibilityLabel=\{`\$\{label\}\$\{typeof value === 'number' && value > 0 \? `, \$\{value\}` : ''\}`\}/);
  assert.match(feed, /typeof value === 'number' && value > 0 \? <Text numberOfLines=\{1\} style=\{\[styles\.actionCount/);
  assert.match(feed, /post\?\.type === 'poll' \? <FeedActionRow layout="split" left=/);
  assert.match(feed, /right=\{<Action label="View Project" icon="open-outline" primary showLabel/);
  assert.doesNotMatch(feed, /label="Like"[^>]*showLabel|label="Comment"[^>]*showLabel/);
});

test('post type badges stay subtle and secondary to the post title', () => {
  assert.match(feed, /categoryBadge: \{ width: 28, height: 28/);
  assert.match(feed, /style=\{styles\.categoryBadge\}><Ionicons name=\{categoryIcon\(entry\)\} size=\{17\}/);
  assert.match(feed, /backgroundColor: Colors\.surfaceHighlight/);
});

test('home filters and Create remain in the existing horizontally scrollable feed header', () => {
  assert.match(home, /\['All', 'Posts', 'Ideas', 'Problems', 'Builds', 'Help Needed', 'Services', 'Polls'\]/);
  assert.match(home, /<FlatList style=\{styles\.filterList\} horizontal data=\{FILTERS\}/);
  assert.match(home, /partialError/);
});

test('Connect keeps its route and uses an installed people icon at the existing size', () => {
  assert.ok(Object.hasOwn(icons, 'account-group-outline'));
  assert.match(tabs, /name="swipe"[\s\S]*?title: 'Connect'[\s\S]*?name="account-group-outline" size=\{21\}/);
  assert.doesNotMatch(tabs, /handshake-outline/);
});
