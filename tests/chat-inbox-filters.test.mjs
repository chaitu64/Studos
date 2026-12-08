import test from 'node:test';
import assert from 'node:assert/strict';
import { filterInboxConversations, requestsForSide } from '../src/services/inboxFilters.ts';

const conversations = [
  { id: 'd1', name: 'Asha', avatar: '', type: 'direct', lastMessage: 'Project notes', lastMessageTime: '', unreadCount: 2 },
  { id: 'd2', name: 'Ravi', avatar: '', type: 'match', lastMessage: 'Thanks', lastMessageTime: '', unreadCount: 0 },
  { id: 'g1', name: 'Robotics team', avatar: '', type: 'team', lastMessage: 'Meeting', lastMessageTime: '', unreadCount: 1 },
];

test('inbox filters preserve All, Unread, Direct and Groups selection semantics', () => {
  assert.deepEqual(filterInboxConversations(conversations, 'all', '').map((row) => row.id), ['d1', 'd2', 'g1']);
  assert.deepEqual(filterInboxConversations(conversations, 'unread', '').map((row) => row.id), ['d1', 'g1']);
  assert.deepEqual(filterInboxConversations(conversations, 'direct', '').map((row) => row.id), ['d1', 'd2']);
  assert.deepEqual(filterInboxConversations(conversations, 'groups', '').map((row) => row.id), ['g1']);
  assert.deepEqual(filterInboxConversations(conversations, 'requests', ''), []);
});

test('conversation search composes with the selected inbox filter', () => {
  assert.deepEqual(filterInboxConversations(conversations, 'all', '  PROJECT ' ).map((row) => row.id), ['d1']);
  assert.deepEqual(filterInboxConversations(conversations, 'groups', 'meeting').map((row) => row.id), ['g1']);
  assert.deepEqual(filterInboxConversations(conversations, 'direct', 'meeting'), []);
});

test('Received and Sent show only pending requests for the selected side', () => {
  const rows = {
    received: [{ id: 'r1', status: 'pending' }, { id: 'r2', status: 'accepted' }],
    sent: [{ id: 's1', status: 'pending' }, { id: 's2', status: 'cancelled' }],
  };
  assert.deepEqual(requestsForSide(rows, 'received').map((row) => row.id), ['r1']);
  assert.deepEqual(requestsForSide(rows, 'sent').map((row) => row.id), ['s1']);
});
