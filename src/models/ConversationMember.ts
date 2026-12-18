import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { GroupMemberRole, MembershipStatus } from '../constants/roles.constants';
import type { Conversation } from './Conversation';
import type { User } from './User';

@Entity({ name: 'conversation_members' })
@Index('uq_conversation_members_pair', ['conversationId', 'userId'], { unique: true })
@Index('idx_conversation_members_user_status', ['userId', 'status', 'conversationId'])
export class ConversationMember {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'conversation_id', type: 'int' })
  conversationId: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({
    name: 'member_role',
    type: 'enum',
    enum: GroupMemberRole,
    default: GroupMemberRole.MEMBER,
  })
  memberRole: GroupMemberRole;

  @Column({
    type: 'enum',
    enum: MembershipStatus,
    default: MembershipStatus.ACTIVE,
  })
  status: MembershipStatus;

  @Column({ name: 'added_by', type: 'int', nullable: true })
  addedBy: number | null;

  @Column({ name: 'removed_by', type: 'int', nullable: true })
  removedBy: number | null;

  @Column({ name: 'joined_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  joinedAt: Date;

  @Column({ name: 'left_at', type: 'timestamp', nullable: true })
  leftAt: Date | null;

  @Column({ name: 'last_read_message_id', type: 'int', nullable: true })
  lastReadMessageId: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;

  @ManyToOne('Conversation', 'members', { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: Conversation;

  @ManyToOne('User', 'memberships', { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @ManyToOne('User', { onDelete: 'SET NULL', onUpdate: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'added_by' })
  addedByUser?: User | null;

  @ManyToOne('User', { onDelete: 'SET NULL', onUpdate: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'removed_by' })
  removedByUser?: User | null;
}
