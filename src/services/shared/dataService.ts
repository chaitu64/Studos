import type { ChatConversation, ChatMessage, UserProfile } from '../../types/index';
import { sharedContentService } from '../sharedContentService';
import { chatService } from './messaging/chatService';

class DataService {
  async getStudents(): Promise<UserProfile[]> { return sharedContentService.students(); }

  async getConversations(): Promise<ChatConversation[]> { return chatService.conversations(); }
  async getMessages(conversationId: string): Promise<ChatMessage[]> { return chatService.messages(conversationId); }
  async sendMessage(conversationId: string, content: string): Promise<void> { await chatService.sendMessage(conversationId, content); }
  async getChatRooms() { return sharedContentService.chatRooms(); }
}

export const dataService = new DataService();
