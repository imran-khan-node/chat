import { Service } from 'typedi';
import { ConversationType, MessageType } from '../constants/chat.constants';
import { SystemRole } from '../constants/roles.constants';
import { withTransaction } from '../database/data-source';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../infrastructure/errors/app-error';
import { Message } from '../models/Message';
import { PublicUser } from '../models/User';
import { ConversationMemberRepository } from '../repositories/ConversationMemberRepository';
import { ConversationRepository } from '../repositories/ConversationRepository';
import { MessageAttachmentRepository } from '../repositories/MessageAttachmentRepository';
import { MessageReadStatusRepository } from '../repositories/MessageReadStatusRepository';
import { MessageRepository } from '../repositories/MessageRepository';
import {
  ListMessagesQueryRequest,
  SendMessageRequest,
  UpdateMessageRequest,
} from '../requests/MessageRequest';
import { toPublicUser } from '../utils/userMapper';
import { ConversationService } from './ConversationService';
import { PrivateChatService } from './PrivateChatService';

export interface MessagePayload {
  id: number;
  conversationId: number;
  conversationType: ConversationType;
  senderId: number;
  content: string | null;
  messageType: MessageType;
  isEdited: boolean;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  sender?: PublicUser;
  attachments?: Message['attachments'];
}

export interface ValidatedScheduledMessage {
  conversationId: number;
  recipientId?: number;
  content: string | null;
  attachmentIds: number[];
  scheduledAt: Date;
  delayMs: number;
}

@Service()
export class MessageService {
  constructor(
    private readonly messageRepository: MessageRepository,
    private readonly conversationRepository: ConversationRepository,
    private readonly memberRepository: ConversationMemberRepository,
    private readonly attachmentRepository: MessageAttachmentRepository,
    private readonly readStatusRepository: MessageReadStatusRepository,
    private readonly conversationService: ConversationService,
    private readonly privateChatService: PrivateChatService
  ) {}

  private async resolveTargetAndValidateBody(
    senderId: number,
    input: Pick<SendMessageRequest, 'conversationId' | 'recipientId' | 'content' | 'attachmentIds'>
  ): Promise<{
    conversationId: number;
    conversationType: ConversationType;
    trimmedContent: string | null;
    attachmentIds: number[];
  }> {
    let conversationId = input.conversationId;
    let conversationType: ConversationType;

    if (conversationId) {
      const conversation = await this.conversationService.assertConversationExists(conversationId);
      await this.conversationService.assertActiveMember(conversationId, senderId);
      conversationType = conversation.type;
    } else if (input.recipientId) {
      const privateChat = await this.privateChatService.getOrCreatePrivateChat(
        senderId,
        input.recipientId
      );
      conversationId = privateChat.id;
      conversationType = ConversationType.PRIVATE;
    } else {
      throw new BadRequestError(
        'Either conversationId or recipientId is required',
        'TARGET_CONVERSATION_REQUIRED'
      );
    }

    const trimmedContent = input.content?.trim() ? input.content.trim() : null;
    const attachmentIds = Array.from(new Set(input.attachmentIds ?? []));

    if (!trimmedContent && attachmentIds.length === 0) {
      throw new BadRequestError(
        'Message must contain text content or at least one attachment',
        'EMPTY_MESSAGE'
      );
    }

    return {
      conversationId,
      conversationType,
      trimmedContent,
      attachmentIds,
    };
  }

  public async validateScheduledMessage(
    senderId: number,
    input: SendMessageRequest
  ): Promise<ValidatedScheduledMessage> {
    if (!input.scheduleDate) {
      throw new BadRequestError('scheduleDate is required for scheduled messages', 'MISSING_SCHEDULE_DATE');
    }

    const scheduledAt = new Date(input.scheduleDate);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestError('Invalid scheduleDate format', 'INVALID_SCHEDULE_DATE');
    }

    const delayMs = scheduledAt.getTime() - Date.now();
    if (delayMs <= 0) {
      throw new BadRequestError(
        'scheduleDate must be a future date and time',
        'PAST_SCHEDULE_DATE'
      );
    }

    const { conversationId, trimmedContent, attachmentIds } =
      await this.resolveTargetAndValidateBody(senderId, input);

    if (attachmentIds.length > 0) {
      const validAttachments = await this.attachmentRepository.findUnlinkedByIdsAndScope(
        attachmentIds,
        conversationId,
        senderId
      );
      if (validAttachments.length !== attachmentIds.length) {
        throw new BadRequestError(
          'One or more attachments are invalid, already linked, or do not belong to this conversation',
          'INVALID_ATTACHMENTS'
        );
      }
    }

    return {
      conversationId,
      recipientId: input.recipientId,
      content: trimmedContent,
      attachmentIds,
      scheduledAt,
      delayMs,
    };
  }

  public async sendMessage(
    senderId: number,
    input: SendMessageRequest
  ): Promise<MessagePayload> {
    const { conversationId, conversationType, trimmedContent, attachmentIds } =
      await this.resolveTargetAndValidateBody(senderId, input);

    const messageType =
      trimmedContent && attachmentIds.length > 0
        ? MessageType.MIXED
        : attachmentIds.length > 0
          ? MessageType.ATTACHMENT
          : MessageType.TEXT;

    const savedMessageId = await withTransaction(async (manager) => {
      if (attachmentIds.length > 0) {
        const validAttachments = await this.attachmentRepository.findUnlinkedByIdsAndScope(
          attachmentIds,
          conversationId,
          senderId,
          manager
        );
        if (validAttachments.length !== attachmentIds.length) {
          throw new BadRequestError(
            'One or more attachments are invalid, already linked, or do not belong to this conversation',
            'INVALID_ATTACHMENTS'
          );
        }
      }

      const message = await this.messageRepository.createMessage(
        {
          conversationId,
          senderId,
          content: trimmedContent,
          messageType,
        },
        manager
      );

      if (attachmentIds.length > 0) {
        await this.attachmentRepository.linkToMessage(attachmentIds, message.id, manager);
      }

      await this.conversationRepository.touchLastMessageAt(
        conversationId,
        message.createdAt,
        manager
      );

      const activeMembers = await this.memberRepository.findActiveMembers(
        conversationId,
        manager
      );
      const recipientIds = activeMembers
        .map((m) => m.userId)
        .filter((memberUserId) => memberUserId !== senderId);

      await this.readStatusRepository.bulkCreateInitialStatuses(
        message.id,
        recipientIds,
        manager
      );

      return message.id;
    });

    const hydrated = await this.messageRepository.findByIdWithRelations(savedMessageId);
    if (!hydrated) {
      throw new NotFoundError('Created message could not be loaded', 'MESSAGE_NOT_FOUND');
    }

    return this.serializeMessage(hydrated, conversationType);
  }

  public async getMessages(userId: number, query: ListMessagesQueryRequest) {
    let conversationId = query.conversationId;
    let conversationType: ConversationType;

    if (conversationId) {
      const conversation = await this.conversationService.assertConversationExists(conversationId);
      await this.conversationService.assertActiveMember(conversationId, userId);
      conversationType = conversation.type;
    } else if (query.recipientId) {
      if (query.recipientId === userId) {
        throw new BadRequestError(
          'Cannot retrieve a private conversation with yourself',
          'SELF_CHAT_NOT_ALLOWED'
        );
      }
      const lowId = Math.min(userId, query.recipientId);
      const highId = Math.max(userId, query.recipientId);
      const existing = await this.conversationRepository.findPrivateByUserPair(lowId, highId);
      if (!existing) {
        return {
          items: [],
          meta: {
            page: query.page,
            limit: query.limit,
            totalItems: 0,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        };
      }
      await this.conversationService.assertActiveMember(existing.id, userId);
      conversationId = existing.id;
      conversationType = ConversationType.PRIVATE;
    } else {
      throw new BadRequestError(
        'Either conversationId or recipientId is required',
        'TARGET_CONVERSATION_REQUIRED'
      );
    }

    const result = await this.messageRepository.findPaginatedByConversation(conversationId, query);

    return {
      items: result.items.map((msg) => this.serializeMessage(msg, conversationType)),
      meta: result.meta,
    };
  }

  public async getMessageById(userId: number, messageId: number): Promise<MessagePayload> {
    const message = await this.messageRepository.findByIdWithRelations(messageId);
    if (!message || message.deletedAt) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }

    const conversation = await this.conversationService.assertConversationExists(
      message.conversationId
    );
    await this.conversationService.assertActiveMember(message.conversationId, userId);
    return this.serializeMessage(message, conversation.type);
  }

  public async updateMessage(
    userId: number,
    messageId: number,
    input: UpdateMessageRequest
  ): Promise<MessagePayload> {
    const message = await this.messageRepository.findByIdWithRelations(messageId);
    if (!message || message.deletedAt) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }

    const conversation = await this.conversationService.assertConversationExists(
      message.conversationId
    );
    await this.conversationService.assertActiveMember(message.conversationId, userId);

    if (message.senderId !== userId) {
      throw new ForbiddenError('You can only edit your own messages', 'MESSAGE_EDIT_DENIED');
    }

    if (message.messageType === MessageType.SYSTEM) {
      throw new BadRequestError('System messages cannot be edited', 'SYSTEM_MESSAGE_IMMUTABLE');
    }

    const updated = await this.messageRepository.updateMessageContent(messageId, input.content);
    if (!updated) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }

    return this.serializeMessage(updated, conversation.type);
  }

  public async deleteMessage(
    actor: { id: number; role: SystemRole },
    messageId: number
  ): Promise<{ id: number; conversationId: number; deletedAt: Date }> {
    const message = await this.messageRepository.findByIdWithRelations(messageId);
    if (!message || message.deletedAt) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }

    await this.conversationService.assertConversationExists(message.conversationId);
    await this.conversationService.assertActiveMember(message.conversationId, actor.id);

    const isSender = message.senderId === actor.id;
    const isSystemAdmin = actor.role === SystemRole.ADMIN;

    if (!isSender && !isSystemAdmin) {
      throw new ForbiddenError(
        'You do not have permission to delete this message',
        'MESSAGE_DELETE_DENIED'
      );
    }

    await this.messageRepository.softDeleteMessage(messageId, actor.id);

    return {
      id: messageId,
      conversationId: message.conversationId,
      deletedAt: new Date(),
    };
  }

  public async markDelivered(
    userId: number,
    messageId: number
  ): Promise<{ conversationId: number; messageId: number; deliveredAt: Date } | null> {
    const message = await this.messageRepository.findByIdWithRelations(messageId);
    if (!message || message.deletedAt) {
      return null;
    }
    const updated = await this.readStatusRepository.markDelivered(messageId, userId);
    if (!updated) {
      return null;
    }
    return {
      conversationId: message.conversationId,
      messageId,
      deliveredAt: updated.deliveredAt ?? new Date(),
    };
  }

  public async markUndeliveredOnConnect(userId: number): Promise<Map<number, number[]>> {
    const updatedRows = await this.readStatusRepository.markAllUndeliveredForUser(userId);
    const byConversation = new Map<number, number[]>();

    for (const row of updatedRows) {
      const list = byConversation.get(row.conversationId) ?? [];
      list.push(row.messageId);
      byConversation.set(row.conversationId, list);
    }

    return byConversation;
  }

  public async markReadUpTo(
    userId: number,
    conversationId: number,
    upToMessageId: number
  ): Promise<number[]> {
    await this.conversationService.assertActiveMember(conversationId, userId);

    return withTransaction(async (manager) => {
      const ids = await this.readStatusRepository.markReadUpTo(
        conversationId,
        userId,
        upToMessageId,
        manager
      );
      await this.memberRepository.updateLastReadMessageId(
        conversationId,
        userId,
        upToMessageId,
        manager
      );
      return ids;
    });
  }

  private serializeMessage(
    message: Message,
    conversationType: ConversationType
  ): MessagePayload {
    return {
      id: message.id,
      conversationId: message.conversationId,
      conversationType,
      senderId: message.senderId,
      content: message.content,
      messageType: message.messageType,
      isEdited: message.isEdited,
      editedAt: message.editedAt,
      deletedAt: message.deletedAt,
      createdAt: message.createdAt,
      updatedAt: message.updatedAt,
      sender: message.sender ? toPublicUser(message.sender) : undefined,
      attachments: message.attachments ?? [],
    };
  }
}
