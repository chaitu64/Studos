import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const service = await readFile(new URL('../src/services/postService.ts', import.meta.url), 'utf8');
const detail = await readFile(new URL('../src/app/post/[id].tsx', import.meta.url), 'utf8');
const card = await readFile(new URL('../src/components/cards/CommunityPostCard.tsx', import.meta.url), 'utf8');
const safeBack = await readFile(new URL('../src/navigation/safeBack.ts', import.meta.url), 'utf8');
const migration = await readFile(new URL('../backend/migrations/008_post_engagement.sql', import.meta.url), 'utf8');

test('post engagement uses current relations and the verified post/comment fields', () => {
  assert.match(service, /from\('post_likes'\)/);
  assert.match(service, /from\('saved_posts'\)/);
  assert.match(service, /select\('id,user_id,body,created_at,updated_at'\)/);
  assert.match(service, /user_id: user\.id, body: value/);
  assert.match(service, /row\.post_type \|\| row\.category/);
  assert.match(service, /query\.eq\('post_type', type\)/);
  assert.doesNotMatch(service, /post_comments'\)\.insert\(\{[^}]*content:/);
});

test('comment update and delete are scoped to the authenticated owner', () => {
  assert.match(service, /update\(\{ body: value, updated_at:/);
  assert.match(service, /eq\('id', commentId\)\.eq\('user_id', user\.id\)/);
  assert.match(service, /async deleteComment/);
  assert.match(detail, /comment\.isOwn \? .*Edit/s);
  assert.match(detail, /postService\.updateComment/);
  assert.match(detail, /postService\.deleteComment/);
});

test('post detail prioritizes content and keeps engagement and comments functional', () => {
  const contentStart = detail.indexOf('<View style={styles.postContent}>');
  const contentEnd = detail.indexOf('<View style={styles.commentsHeader}>', contentStart);
  assert.notEqual(contentStart, -1);
  assert.notEqual(contentEnd, -1);
  const content = detail.slice(contentStart, contentEnd);
  const contentOrder = [
    'styles.authorRow',
    'styles.postTitle',
    'styles.postBody',
    'post.tags?.length',
    "post.type === 'poll' && typeof post.metadata?.pollId === 'string'",
    'post.technologies?.length',
    'styles.actions',
  ];
  let previousIndex = -1;
  for (const marker of contentOrder) {
    const index = content.indexOf(marker);
    assert.ok(index > previousIndex, `expected ${marker} after the previous post section`);
    previousIndex = index;
  }
  assert.match(content, /Ionicons name="code-slash-outline"/);
  assert.match(content, /CommunityPollCard pollId=\{post\.metadata\.pollId\} variant="detail"/);
  assert.match(content, /post\.isLiked \? 'Unlike' : 'Like'\} post,/);
  assert.match(content, /accessibilityLabel=\{post\.isSaved \? 'Remove from saved posts'/);
  const actionStart = detail.indexOf('<View style={styles.actions}>');
  const actionEnd = detail.indexOf('</View>', actionStart);
  const actions = detail.slice(actionStart, actionEnd);
  assert.equal((actions.match(/<TouchableOpacity/g) || []).length, 2);
  assert.match(actions, /handleLike/);
  assert.match(actions, /handleSave/);
  assert.doesNotMatch(actions, /comment|chatbubble/i);
  assert.match(detail, /Comments \(\{commentCount\}\)/);
  const commentsHeader = detail.indexOf('<View style={styles.commentsHeader}>');
  const composer = detail.indexOf('<View style={styles.composer}>');
  const commentList = detail.indexOf('comments.length ? comments.map');
  assert.ok(commentsHeader < composer && composer < commentList);
  assert.equal((detail.match(/placeholder="Share your thoughts\.\.\."/g) || []).length, 1);
  assert.match(detail, /accessibilityLabel="Write a comment"/);
  assert.match(detail, /No comments yet/);
  assert.match(detail, /Be the first to share your thoughts/);
  assert.match(detail, /post\.commentsAvailable === false \?/);
  assert.match(detail, /placeholder="Share your thoughts\.\.\."/);
  assert.match(detail, /accessibilityLabel="Send comment"/);
  assert.match(detail, /Ionicons name="arrow-up"/);
  assert.doesNotMatch(detail, /styles\.(?:postCard|commentCountBadge|commentCard|emptyIcon)/);
});

test('post owners can open a cross-platform edit menu and engagement labels remain icon-only', () => {
  assert.match(detail, /\{own \? <View style=\{styles\.ownerActions\}>[\s\S]*?accessibilityLabel="Edit post"[\s\S]*?setEditing\(true\)/);
  assert.match(detail, /accessibilityLabel="More post options"[\s\S]*?setPostActionsOpen\(true\)/);
  assert.match(detail, /Modal visible=\{postActionsOpen\}/);
  assert.match(detail, /Edit post[\s\S]*?Delete post/);
  assert.doesNotMatch(detail, /Alert\.alert\('Post options'/);
  assert.match(service, /eq\('id', postId\)\.eq\('author_id', user\.id\)/);

  const actionStart = detail.indexOf('<View style={styles.actions}>');
  const actionEnd = detail.indexOf('</View>', actionStart);
  const actions = detail.slice(actionStart, actionEnd);
  assert.doesNotMatch(actions, /<Text[^>]*>(?:Like|Unlike|Save|Saved)<\/Text>/);
  assert.match(actions, /accessibilityLabel=\{`\$\{post\.isLiked \? 'Unlike' : 'Like'\} post,/);
  assert.match(actions, /accessibilityLabel=\{post\.isSaved \? 'Remove from saved posts' : 'Save post'\}/);
});

test('post save state comes from the persistence event instead of being inverted twice', () => {
  assert.match(detail, /subscribeSavedContentChanges\(\(change\) => \{[\s\S]*?isSaved: change\.saved/);
  const saveHandlerStart = detail.indexOf('const handleSave = async () => {');
  const saveHandlerEnd = detail.indexOf('const handleComment = async () => {', saveHandlerStart);
  const saveHandler = detail.slice(saveHandlerStart, saveHandlerEnd);
  assert.match(saveHandler, /await toggleSavePost\(post\.id\)/);
  assert.doesNotMatch(saveHandler, /setPost/);
});

test('post cards render actual interaction counts and unavailable relations are deduplicated', () => {
  assert.match(card, /post\.likesCount !== undefined/);
  assert.match(card, /post\.commentsCount !== undefined/);
  assert.match(service, /reportedMissingRelations\.has\(relation\)/);
  assert.match(service, /optionalRelationRequests\.get\(requestKey\)/);
  assert.match(service, /from\('saved_posts'\)\.upsert\(\{ post_id: postId, user_id: user\.id \}/);
  assert.match(service, /from\('saved_posts'\)\.delete\(\)\.eq\('post_id', postId\)\.eq\('user_id', user\.id\)/);
});

test('post editor labels fields and keeps actions outside the scrolling form', () => {
  const editorStart = detail.indexOf('<Modal visible={editing}');
  const editor = detail.slice(editorStart);
  const scrollStart = editor.indexOf('<ScrollView style={styles.editFormScroll}');
  const scrollEnd = editor.indexOf('</ScrollView>', scrollStart);
  const footerStart = editor.indexOf('<View style={styles.editFooter}>');
  assert.ok(scrollStart >= 0 && scrollEnd > scrollStart && footerStart > scrollEnd);
  assert.match(editor, /<Text style=\{styles\.fieldLabel\}>Title/);
  assert.match(editor, /<Text style=\{styles\.fieldLabel\}>Description/);
  assert.match(editor, /<Text style=\{styles\.fieldLabel\}>Tags/);
  assert.match(editor, /<Text style=\{styles\.fieldLabel\}>Links/);
  assert.match(editor, /<Text style=\{styles\.fieldLabel\}>Visibility/);
  assert.match(editor, /title="Save changes"/);
  assert.match(editor, /cancelEditButtonText}>Cancel/);
  assert.match(editor, /showsVerticalScrollIndicator=\{false\}/);
  assert.match(editor, /nativeID="post-edit-description"/);
  assert.match(editor, /scrollEnabled\s+style=\{\[styles\.input, styles\.bodyTextArea\]\}/);
  assert.match(detail, /#post-edit-description::-webkit-scrollbar \{ display: none; width: 0; height: 0; \}/);
  assert.match(detail, /bodyTextArea: \{[^}]*overflow: 'scroll'/);
  assert.match(editor, /accessibilityLabel="Links"[\s\S]*?placeholder="Links, comma-separated"[\s\S]*?style=\{styles\.input\}/);
  assert.match(detail, /input: \{[^}]*backgroundColor: 'transparent'[^}]*borderWidth: 0/);
});

test('detail back actions have a safe fallback when there is no navigation history', () => {
  assert.match(safeBack, /router\.canGoBack\(\)/);
  assert.match(safeBack, /router\.replace\(fallback/);
  assert.match(detail, /safeBack\(\)/);
});

test('post engagement migration is additive and enforces Auth-owned mutations', () => {
  assert.match(migration, /alter table public\.post_comments enable row level security/i);
  assert.match(migration, /post_comments_update_self[\s\S]*?using \(user_id = \(select auth\.uid\(\)\)\)[\s\S]*?with check \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(migration, /create unique index post_likes_post_user_key/i);
  assert.match(migration, /create unique index saved_posts_post_user_key/i);
  assert.match(migration, /notify pgrst, 'reload schema'/i);
  assert.doesNotMatch(migration, /^\s*(?:create\s+table|drop\s+table|truncate|delete\s+from\s+public\.(?:posts|post_likes|post_comments|saved_posts))/im);
});
