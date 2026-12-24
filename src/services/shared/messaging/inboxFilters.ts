import type { ChatConversation } from '../../../types/index';

export type InboxFilter = 'all' | 'unread' | 'direct' | 'groups' | 'hub' | 'requests';
type RequestSide = 'received' | 'sent';

export function filterInboxConversations(conversations: ChatConversation[], filter: InboxFilter, search: string): ChatConversation[] {
  const query = search.trim().toLocaleLowerCase();
  return conversations.filter((conversation) => {
    const isGroup = conversation.type === 'team';
    const matchesFilter = filter === 'all'
      || (filter === 'unread' && (conversation.unreadCount ?? 0) > 0)
      || (filter === 'direct' && !isGroup)
      || (filter === 'groups' && isGroup)
      || (filter === 'hub' && false);
    const matchesSearch = !query || `${conversation.name} ${conversation.lastMessage} ${conversation.subtitle || ''}`.toLocaleLowerCase().includes(query);
    return matchesFilter && matchesSearch;
  });
}

export function requestsForSide<T extends { status: string }>(rows: { received: T[]; sent: T[] }, side: RequestSide): T[] {
  return rows[side].filter((request) => request.status === 'pending');
}
