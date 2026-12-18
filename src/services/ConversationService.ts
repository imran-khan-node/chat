import { Service } from 'typedi';
import { ConversationType, MessageType } from '../constants/chat.constants';
import { MembershipStatus } from '../constants/roles.constants';
import { ForbiddenError, NotFoundError } from '../infrastructure/errors/app-error';
import { Conversation } from '../models/Conversation';
import { ConversationMember } from '../models/ConversationMember';
import { PublicUser } from '../models/User';
import { ConversationMemberRepository } from '../repositories/ConversationMemberRepository';
import { ConversationRepository } from '../repositories/ConversationRepository';
import { MessageRepository } from '../repositories/MessageRepository';
import { ListChatsQueryRequest } from '../requests/MessageRequest';
import { PaginatedResult } from '../types/common.types';
import { toPublicUser } from '../utils/userMapper';

export interface ChatListItem {
  id: number;
  type: ConversationType;
  peer: PublicUser | null;
  lastMessage: {
    id: number;
    senderId: number;
    content: string | null;
    messageType: MessageType;
    createdAt: Date;
    sender?: PublicUser;
  } | null;
  lastMessageAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

@Service()
export class ConversationService {
  constructor(
    private readonly conversationRepository: ConversationRepository,
    private readonly memberRepository: ConversationMemberRepository,
    private readonly messageRepository: MessageRepository
  ) {}

  public async assertConversationExists(
    conversationId: number,
    expectedType: ConversationType = ConversationType.PRIVATE
  ): Promise<Conversation> {
    const conversation = await this.conversationRepository.findById(conversationId);
    if (!conversation || conversation.deletedAt) {
      throw new NotFoundError('Conversation not found', 'CONVERSATION_NOT_FOUND');
    }

    if (conversation.type !== expectedType) {
      throw new NotFoundError('Conversation not found', 'CONVERSATION_TYPE_MISMATCH');
    }

    return conversation;
  }

  public async assertActiveMember(
    conversationId: number,
    userId: number
  ): Promise<ConversationMember> {
    const membership = await this.memberRepository.findMembership(conversationId, userId);
    if (!membership || membership.status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenError(
        'You are not an active participant in this conversation',
        'CONVERSATION_ACCESS_DENIED'
      );
    }
    return membership;
  }

  public async getActiveConversationIdsForUser(userId: number): Promise<number[]> {
    return this.memberRepository.findActiveConversationIdsForUser(userId);
  }

  public async listUserChats(
    userId: number,
    query: ListChatsQueryRequest
  ): Promise<PaginatedResult<ChatListItem>> {
    const result = await this.conversationRepository.findUserPrivateConversations(
      userId,
      { page: query.page, limit: query.limit },
      query.search
    );

    const conversationIds = result.items.map((c) => c.id);
    const lastMessageMap = this.messageRepository
      ? await this.messageRepository.findLastMessagesByConversationIds(conversationIds)
      : new Map();

    const items: ChatListItem[] = result.items.map((conversation) => {
      const activeMembers = conversation.members ?? [];
      const otherMember = activeMembers.find((m) => m.userId !== userId);
      const lastMsg = lastMessageMap.get(conversation.id);

      return {
        id: conversation.id,
        type: conversation.type,
        peer: otherMember?.user ? toPublicUser(otherMember.user) : null,
        lastMessage: lastMsg
          ? {
              id: lastMsg.id,
              senderId: lastMsg.senderId,
              content: lastMsg.content,
              messageType: lastMsg.messageType,
              createdAt: lastMsg.createdAt,
              sender: lastMsg.sender ? toPublicUser(lastMsg.sender) : undefined,
            }
          : null,
        lastMessageAt: conversation.lastMessageAt,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
      };
    });

    return {
      items,
      meta: result.meta,
    };
  }
}
