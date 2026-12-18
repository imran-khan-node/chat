import { Service } from 'typedi';
import { EntityManager } from 'typeorm';
import { ConversationType } from '../constants/chat.constants';
import { MembershipStatus } from '../constants/roles.constants';
import { Conversation } from '../models/Conversation';
import { PaginatedResult, PaginationParams } from '../types/common.types';
import { BaseRepository } from './BaseRepository';

@Service()
export class ConversationRepository extends BaseRepository<Conversation> {
  constructor() {
    super(Conversation);
  }

  async findById(id: number, manager?: EntityManager): Promise<Conversation | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: { id },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationRepository.findById');
    }
  }

  async findPrivateByUserPair(
    lowUserId: number,
    highUserId: number,
    manager?: EntityManager
  ): Promise<Conversation | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: {
          type: ConversationType.PRIVATE,
          directUserLowId: lowUserId,
          directUserHighId: highUserId,
        },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationRepository.findPrivateByUserPair');
    }
  }

  async createPrivateConversation(
    lowUserId: number,
    highUserId: number,
    createdBy: number,
    manager?: EntityManager
  ): Promise<Conversation> {
    try {
      const repo = this.getRepository(manager);
      const conversation = repo.create({
        type: ConversationType.PRIVATE,
        createdBy,
        directUserLowId: lowUserId,
        directUserHighId: highUserId,
        name: null,
        description: null,
        imageUrl: null,
      });
      return await repo.save(conversation);
    } catch (error) {
      if (this.isDuplicateEntryError(error)) {
        const existing = await this.findPrivateByUserPair(lowUserId, highUserId, manager);
        if (existing) {
          return existing;
        }
      }
      this.handleDatabaseError(error, 'ConversationRepository.createPrivateConversation');
    }
  }

  async touchLastMessageAt(
    conversationId: number,
    timestamp: Date,
    manager?: EntityManager
  ): Promise<void> {
    try {
      await this.getRepository(manager).update(
        { id: conversationId },
        { lastMessageAt: timestamp }
      );
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationRepository.touchLastMessageAt');
    }
  }

  async findUserPrivateConversations(
    userId: number,
    pagination: Partial<PaginationParams>,
    search?: string,
    manager?: EntityManager
  ): Promise<PaginatedResult<Conversation>> {
    try {
      const { page, limit, offset } = this.normalizePagination(pagination.page, pagination.limit);

      const qb = this.getRepository(manager)
        .createQueryBuilder('conv')
        .innerJoin(
          'conv.members',
          'selfMember',
          'selfMember.userId = :userId AND selfMember.status = :activeStatus',
          { userId, activeStatus: MembershipStatus.ACTIVE }
        )
        .leftJoinAndSelect(
          'conv.members',
          'members',
          'members.status = :activeStatus',
          { activeStatus: MembershipStatus.ACTIVE }
        )
        .leftJoinAndSelect('members.user', 'memberUser')
        .leftJoinAndSelect('memberUser.role', 'memberRole')
        .where('conv.type = :type', { type: ConversationType.PRIVATE });

      if (search && search.trim().length > 0) {
        const pattern = `%${search.trim().toLowerCase()}%`;
        qb.andWhere(
          `EXISTS (
            SELECT 1 FROM conversation_members cm2
            INNER JOIN users u2 ON u2.id = cm2.user_id
            WHERE cm2.conversation_id = conv.id
              AND cm2.user_id <> :userId
              AND cm2.status = :activeStatus
              AND (LOWER(u2.full_name) LIKE :pattern OR LOWER(u2.email) LIKE :pattern)
          )`,
          { userId, activeStatus: MembershipStatus.ACTIVE, pattern }
        );
      }

      qb.orderBy('conv.lastMessageAt', 'DESC')
        .addOrderBy('conv.createdAt', 'DESC')
        .skip(offset)
        .take(limit);

      const [items, totalItems] = await qb.getManyAndCount();
      return {
        items,
        meta: this.buildPaginationMeta(page, limit, totalItems),
      };
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationRepository.findUserPrivateConversations');
    }
  }
}
