import { Service } from 'typedi';
import { ConversationType } from '../constants/chat.constants';
import { GroupMemberRole } from '../constants/roles.constants';
import { withTransaction } from '../database/data-source';
import { BadRequestError, NotFoundError } from '../infrastructure/errors/app-error';
import { Conversation } from '../models/Conversation';
import { PublicUser } from '../models/User';
import { ConversationMemberRepository } from '../repositories/ConversationMemberRepository';
import { ConversationRepository } from '../repositories/ConversationRepository';
import { UserRepository } from '../repositories/UserRepository';
import { toPublicUser } from '../utils/userMapper';

export interface PrivateChatResponse {
  id: number;
  type: ConversationType;
  lastMessageAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  participants: PublicUser[];
}

@Service()
export class PrivateChatService {
  constructor(
    private readonly conversationRepository: ConversationRepository,
    private readonly memberRepository: ConversationMemberRepository,
    private readonly userRepository: UserRepository
  ) {}

  public async getOrCreatePrivateChat(
    actorId: number,
    recipientId: number
  ): Promise<PrivateChatResponse> {
    if (actorId === recipientId) {
      throw new BadRequestError(
        'Cannot start a private conversation with yourself',
        'SELF_CHAT_NOT_ALLOWED'
      );
    }

    const recipient = await this.userRepository.findById(recipientId);
    if (!recipient || !recipient.isActive || recipient.deletedAt) {
      throw new NotFoundError('Recipient user not found or inactive', 'RECIPIENT_NOT_FOUND');
    }

    const lowUserId = Math.min(actorId, recipientId);
    const highUserId = Math.max(actorId, recipientId);

    const existing = await this.conversationRepository.findPrivateByUserPair(lowUserId, highUserId);
    if (existing) {
      const members = await this.memberRepository.findActiveMembers(existing.id);
      return this.mapPrivateConversation(
        existing,
        members.filter((m) => m.user).map((m) => toPublicUser(m.user!))
      );
    }

    const created = await withTransaction(async (manager) => {
      const conversation = await this.conversationRepository.createPrivateConversation(
        lowUserId,
        highUserId,
        actorId,
        manager
      );

      await this.memberRepository.bulkUpsertActiveMembers(
        [
          {
            conversationId: conversation.id,
            userId: actorId,
            memberRole: GroupMemberRole.MEMBER,
            addedBy: actorId,
          },
          {
            conversationId: conversation.id,
            userId: recipientId,
            memberRole: GroupMemberRole.MEMBER,
            addedBy: actorId,
          },
        ],
        manager
      );

      return conversation;
    });

    const members = await this.memberRepository.findActiveMembers(created.id);
    return this.mapPrivateConversation(
      created,
      members.filter((m) => m.user).map((m) => toPublicUser(m.user!))
    );
  }

  private mapPrivateConversation(
    conversation: Conversation,
    participants: PublicUser[]
  ): PrivateChatResponse {
    return {
      id: conversation.id,
      type: conversation.type,
      lastMessageAt: conversation.lastMessageAt,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      participants,
    };
  }
}
