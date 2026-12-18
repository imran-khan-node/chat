import { Service } from 'typedi';
import { EntityManager } from 'typeorm';
import { GroupMemberRole, MembershipStatus } from '../constants/roles.constants';
import { ConversationMember } from '../models/ConversationMember';
import { BaseRepository } from './BaseRepository';

export interface UpsertMemberParams {
  conversationId: number;
  userId: number;
  memberRole: GroupMemberRole;
  addedBy: number | null;
}

@Service()
export class ConversationMemberRepository extends BaseRepository<ConversationMember> {
  constructor() {
    super(ConversationMember);
  }

  async findMembership(
    conversationId: number,
    userId: number,
    manager?: EntityManager
  ): Promise<ConversationMember | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: { conversationId, userId },
        relations: { user: { role: true } },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationMemberRepository.findMembership');
    }
  }

  async isActiveMember(
    conversationId: number,
    userId: number,
    manager?: EntityManager
  ): Promise<boolean> {
    try {
      const count = await this.getRepository(manager).count({
        where: {
          conversationId,
          userId,
          status: MembershipStatus.ACTIVE,
        },
      });
      return count > 0;
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationMemberRepository.isActiveMember');
    }
  }

  async upsertActiveMember(
    data: UpsertMemberParams,
    manager?: EntityManager
  ): Promise<ConversationMember> {
    try {
      const repo = this.getRepository(manager);
      const existing = await repo.findOne({
        where: {
          conversationId: data.conversationId,
          userId: data.userId,
        },
      });

      if (existing) {
        existing.memberRole = data.memberRole;
        existing.status = MembershipStatus.ACTIVE;
        existing.addedBy = data.addedBy;
        existing.removedBy = null;
        existing.joinedAt = new Date();
        existing.leftAt = null;
        return await repo.save(existing);
      }

      const member = repo.create({
        conversationId: data.conversationId,
        userId: data.userId,
        memberRole: data.memberRole,
        status: MembershipStatus.ACTIVE,
        addedBy: data.addedBy,
        removedBy: null,
        joinedAt: new Date(),
        leftAt: null,
      });
      return await repo.save(member);
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationMemberRepository.upsertActiveMember');
    }
  }

  async bulkUpsertActiveMembers(
    members: UpsertMemberParams[],
    manager?: EntityManager
  ): Promise<ConversationMember[]> {
    const results: ConversationMember[] = [];
    for (const member of members) {
      results.push(await this.upsertActiveMember(member, manager));
    }
    return results;
  }

  async markMemberStatus(
    conversationId: number,
    userId: number,
    status: MembershipStatus.REMOVED | MembershipStatus.LEFT,
    actorId: number,
    manager?: EntityManager
  ): Promise<void> {
    try {
      await this.getRepository(manager).update(
        { conversationId, userId },
        {
          status,
          removedBy: actorId,
          leftAt: new Date(),
        }
      );
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationMemberRepository.markMemberStatus');
    }
  }

  async updateLastReadMessageId(
    conversationId: number,
    userId: number,
    messageId: number,
    manager?: EntityManager
  ): Promise<void> {
    try {
      await this.getRepository(manager)
        .createQueryBuilder()
        .update(ConversationMember)
        .set({ lastReadMessageId: messageId })
        .where('conversationId = :conversationId', { conversationId })
        .andWhere('userId = :userId', { userId })
        .andWhere('(lastReadMessageId IS NULL OR lastReadMessageId < :messageId)', {
          messageId,
        })
        .execute();
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationMemberRepository.updateLastReadMessageId');
    }
  }

  async findActiveMembers(
    conversationId: number,
    manager?: EntityManager
  ): Promise<ConversationMember[]> {
    try {
      return await this.getRepository(manager).find({
        where: {
          conversationId,
          status: MembershipStatus.ACTIVE,
        },
        relations: { user: { role: true } },
        order: { joinedAt: 'ASC' },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'ConversationMemberRepository.findActiveMembers');
    }
  }

  async findActiveConversationIdsForUser(
    userId: number,
    manager?: EntityManager
  ): Promise<number[]> {
    try {
      const rows = await this.getRepository(manager)
        .createQueryBuilder('cm')
        .select('cm.conversationId', 'conversationId')
        .innerJoin('cm.conversation', 'conv', 'conv.deletedAt IS NULL')
        .where('cm.userId = :userId', { userId })
        .andWhere('cm.status = :status', { status: MembershipStatus.ACTIVE })
        .getRawMany<{ conversationId: number }>();

      return rows.map((row) => Number(row.conversationId));
    } catch (error) {
      this.handleDatabaseError(
        error,
        'ConversationMemberRepository.findActiveConversationIdsForUser'
      );
    }
  }
}
