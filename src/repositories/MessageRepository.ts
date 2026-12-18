import { Service } from 'typedi';
import { EntityManager } from 'typeorm';
import { MessageType } from '../constants/chat.constants';
import { Message } from '../models/Message';
import { PaginatedResult } from '../types/common.types';
import { BaseRepository } from './BaseRepository';

export interface CreateMessageParams {
  conversationId: number;
  senderId: number;
  content: string | null;
  messageType: MessageType;
}

export interface MessagePaginationOptions {
  page?: number;
  limit?: number;
  beforeId?: number;
  afterId?: number;
}

@Service()
export class MessageRepository extends BaseRepository<Message> {
  constructor() {
    super(Message);
  }

  async createMessage(data: CreateMessageParams, manager?: EntityManager): Promise<Message> {
    try {
      const repo = this.getRepository(manager);
      const message = repo.create({
        conversationId: data.conversationId,
        senderId: data.senderId,
        content: data.content,
        messageType: data.messageType,
      });
      return await repo.save(message);
    } catch (error) {
      this.handleDatabaseError(error, 'MessageRepository.createMessage');
    }
  }

  async findByIdWithRelations(id: number, manager?: EntityManager): Promise<Message | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: { id },
        relations: {
          sender: { role: true },
          attachments: true,
          readStatuses: { user: true },
        },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'MessageRepository.findByIdWithRelations');
    }
  }

  async findPaginatedByConversation(
    conversationId: number,
    options: MessagePaginationOptions,
    manager?: EntityManager
  ): Promise<PaginatedResult<Message>> {
    try {
      const { page, limit, offset } = this.normalizePagination(options.page, options.limit);

      const qb = this.getRepository(manager)
        .createQueryBuilder('msg')
        .leftJoinAndSelect('msg.sender', 'sender')
        .leftJoinAndSelect('sender.role', 'senderRole')
        .leftJoinAndSelect('msg.attachments', 'attachment', 'attachment.deletedAt IS NULL')
        .leftJoinAndSelect('msg.readStatuses', 'readStatus')
        .where('msg.conversationId = :conversationId', { conversationId });

      if (options.beforeId) {
        qb.andWhere('msg.id < :beforeId', { beforeId: options.beforeId });
      }

      if (options.afterId) {
        qb.andWhere('msg.id > :afterId', { afterId: options.afterId });
      }

      qb.orderBy('msg.createdAt', 'DESC').addOrderBy('msg.id', 'DESC');

      if (!options.beforeId && !options.afterId) {
        qb.skip(offset);
      }
      qb.take(limit);

      const [items, totalItems] = await qb.getManyAndCount();
      return {
        items,
        meta: this.buildPaginationMeta(page, limit, totalItems),
      };
    } catch (error) {
      this.handleDatabaseError(error, 'MessageRepository.findPaginatedByConversation');
    }
  }

  async updateMessageContent(
    id: number,
    content: string,
    manager?: EntityManager
  ): Promise<Message | null> {
    try {
      await this.getRepository(manager).update(
        { id },
        {
          content,
          isEdited: true,
          editedAt: new Date(),
        }
      );
      return await this.findByIdWithRelations(id, manager);
    } catch (error) {
      this.handleDatabaseError(error, 'MessageRepository.updateMessageContent');
    }
  }

  async softDeleteMessage(
    id: number,
    deletedBy: number,
    manager?: EntityManager
  ): Promise<void> {
    try {
      const repo = this.getRepository(manager);
      await repo.update({ id }, { deletedBy });
      await repo.softDelete({ id });
    } catch (error) {
      this.handleDatabaseError(error, 'MessageRepository.softDeleteMessage');
    }
  }

  async findLastMessagesByConversationIds(
    conversationIds: number[],
    manager?: EntityManager
  ): Promise<Map<number, Message>> {
    if (conversationIds.length === 0) {
      return new Map();
    }
    try {
      const latestRows = await this.getRepository(manager)
        .createQueryBuilder('msg')
        .select('MAX(msg.id)', 'maxId')
        .where('msg.conversationId IN (:...conversationIds)', { conversationIds })
        .andWhere('msg.deletedAt IS NULL')
        .groupBy('msg.conversationId')
        .getRawMany<{ maxId: number }>();

      const latestIds = latestRows
        .map((row) => Number(row.maxId))
        .filter((id) => Number.isFinite(id) && id > 0);

      if (latestIds.length === 0) {
        return new Map();
      }

      const messages = await this.getRepository(manager)
        .createQueryBuilder('msg')
        .leftJoinAndSelect('msg.sender', 'sender')
        .leftJoinAndSelect('sender.role', 'senderRole')
        .where('msg.id IN (:...latestIds)', { latestIds })
        .getMany();

      return new Map(messages.map((msg) => [msg.conversationId, msg]));
    } catch (error) {
      this.handleDatabaseError(error, 'MessageRepository.findLastMessagesByConversationIds');
    }
  }
}
