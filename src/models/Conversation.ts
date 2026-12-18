import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { ConversationType } from '../constants/chat.constants';
import type { User } from './User';
import type { ConversationMember } from './ConversationMember';
import type { Message } from './Message';

@Entity({ name: 'conversations' })
@Index('uq_conversations_private_pair', ['directUserLowId', 'directUserHighId'], { unique: true })
@Index('idx_conversations_type_last_msg', ['type', 'lastMessageAt'])
@Index('idx_conversations_created_by', ['createdBy'])
export class Conversation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: ConversationType })
  type: ConversationType;

  @Column({ type: 'varchar', length: 150, nullable: true })
  name: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'image_url', type: 'varchar', length: 500, nullable: true })
  imageUrl: string | null;

  @Column({ name: 'created_by', type: 'int' })
  createdBy: number;

  @Column({ name: 'direct_user_low_id', type: 'int', nullable: true })
  directUserLowId: number | null;

  @Column({ name: 'direct_user_high_id', type: 'int', nullable: true })
  directUserHighId: number | null;

  @Column({ name: 'last_message_at', type: 'timestamp', nullable: true })
  lastMessageAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deletedAt: Date | null;

  @ManyToOne('User', { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'created_by' })
  creator?: User;

  @ManyToOne('User', { onDelete: 'RESTRICT', onUpdate: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'direct_user_low_id' })
  directUserLow?: User | null;

  @ManyToOne('User', { onDelete: 'RESTRICT', onUpdate: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'direct_user_high_id' })
  directUserHigh?: User | null;

  @OneToMany('ConversationMember', 'conversation')
  members?: ConversationMember[];

  @OneToMany('Message', 'conversation')
  messages?: Message[];
}
