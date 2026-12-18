import { Service } from 'typedi';
import { EntityManager } from 'typeorm';
import { MessageDeliveryStatus } from '../constants/chat.constants';
import { MessageReadStatus } from '../models/MessageReadStatus';
import { BaseRepository } from './BaseRepository';

@Service()
export class MessageReadStatusRepository extends BaseRepository<MessageReadStatus> {
  constructor() {
    super(MessageReadStatus);
  }

  async bulkCreateInitialStatuses(
    messageId: number,
    recipientUserIds: number[],
    manager?: EntityManager
  ): Promise<void> {
    if (recipientUserIds.length === 0) {
      return;
    }
    try {
      const repo = this.getRepository(manager);
      const records = recipientUserIds.map((userId) =>
        repo.create({
          messageId,
          userId,
          status: MessageDeliveryStatus.SENT,
          deliveredAt: null,
          readAt: null,
        })
      );
      await repo.save(records);
    } catch (error) {
      this.handleDatabaseError(error, 'MessageReadStatusRepository.bulkCreateInitialStatuses');
    }
  }

  async markDelivered(
    messageId: number,
    userId: number,
    manager?: EntityManager
  ): Promise<MessageReadStatus | null> {
    try {
      const repo = this.getRepository(manager);
      const existing = await repo.findOne({ where: { messageId, userId } });
      if (!existing) {
        return null;
      }

      if (existing.status === MessageDeliveryStatus.SENT) {
        existing.status = MessageDeliveryStatus.DELIVERED;
        existing.deliveredAt = existing.deliveredAt ?? new Date();
        return await repo.save(existing);
      }

      return existing;
    } catch (error) {
      this.handleDatabaseError(error, 'MessageReadStatusRepository.markDelivered');
    }
  }

  async markAllUndeliveredForUser(
    userId: number,
    manager?: EntityManager
  ): Promise<Array<{ messageId: number; conversationId: number }>> {
    try {
      const repo = this.getRepository(manager);
      const pending = await repo
        .createQueryBuilder('mrs')
        .innerJoin('mrs.message', 'msg')
        .select('mrs.id', 'id')
        .addSelect('mrs.messageId', 'messageId')
        .addSelect('msg.conversationId', 'conversationId')
        .where('mrs.userId = :userId', { userId })
        .andWhere('mrs.status = :sentStatus', { sentStatus: MessageDeliveryStatus.SENT })
        .andWhere('msg.deletedAt IS NULL')
        .getRawMany<{ id: number; messageId: number; conversationId: number }>();

      if (pending.length === 0) {
        return [];
      }

      const ids = pending.map((row) => Number(row.id));
      await repo
        .createQueryBuilder()
        .update(MessageReadStatus)
        .set({
          status: MessageDeliveryStatus.DELIVERED,
          deliveredAt: new Date(),
        })
        .whereInIds(ids)
        .execute();

      return pending.map((row) => ({
        messageId: Number(row.messageId),
        conversationId: Number(row.conversationId),
      }));
    } catch (error) {
      this.handleDatabaseError(error, 'MessageReadStatusRepository.markAllUndeliveredForUser');
    }
  }

  async markReadUpTo(
    conversationId: number,
    userId: number,
    upToMessageId: number,
    manager?: EntityManager
  ): Promise<number[]> {
    try {
      const repo = this.getRepository(manager);
      const toUpdate = await repo
        .createQueryBuilder('mrs')
        .innerJoin('mrs.message', 'msg')
        .select('mrs.id', 'id')
        .addSelect('mrs.messageId', 'messageId')
        .where('mrs.userId = :userId', { userId })
        .andWhere('msg.conversationId = :conversationId', { conversationId })
        .andWhere('mrs.messageId <= :upToMessageId', { upToMessageId })
        .andWhere('mrs.status <> :readStatus', { readStatus: MessageDeliveryStatus.READ })
        .andWhere('msg.deletedAt IS NULL')
        .getRawMany<{ id: number; messageId: number }>();

      if (toUpdate.length === 0) {
        return [];
      }

      const now = new Date();
      const ids = toUpdate.map((row) => Number(row.id));
      await repo
        .createQueryBuilder()
        .update(MessageReadStatus)
        .set({
          status: MessageDeliveryStatus.READ,
          deliveredAt: () => 'COALESCE(delivered_at, CURRENT_TIMESTAMP)',
          readAt: now,
        })
        .whereInIds(ids)
        .execute();

      return toUpdate.map((row) => Number(row.messageId));
    } catch (error) {
      this.handleDatabaseError(error, 'MessageReadStatusRepository.markReadUpTo');
    }
  }

  async findByMessageId(
    messageId: number,
    manager?: EntityManager
  ): Promise<MessageReadStatus[]> {
    try {
      return await this.getRepository(manager).find({
        where: { messageId },
        relations: { user: true },
        order: { id: 'ASC' },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'MessageReadStatusRepository.findByMessageId');
    }
  }
}
