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
import { MessageType } from '../constants/chat.constants';
import type { Conversation } from './Conversation';
import type { User } from './User';
import type { MessageAttachment } from './MessageAttachment';
import type { MessageReadStatus } from './MessageReadStatus';

@Entity({ name: 'messages' })
@Index('idx_messages_conv_created', ['conversationId', 'createdAt', 'id'])
@Index('idx_messages_sender_id', ['senderId'])
export class Message {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'conversation_id', type: 'int' })
  conversationId: number;

  @Column({ name: 'sender_id', type: 'int' })
  senderId: number;

  @Column({ type: 'text', nullable: true })
  content: string | null;

  @Column({
    name: 'message_type',
    type: 'enum',
    enum: MessageType,
    default: MessageType.TEXT,
  })
  messageType: MessageType;

  @Column({ name: 'is_edited', type: 'boolean', default: false })
  isEdited: boolean;

  @Column({ name: 'edited_at', type: 'timestamp', nullable: true })
  editedAt: Date | null;

  @Column({ name: 'deleted_by', type: 'int', nullable: true })
  deletedBy: number | null;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;

  @ManyToOne('Conversation', 'messages', { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: Conversation;

  @ManyToOne('User', 'messages', { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'sender_id' })
  sender?: User;

  @ManyToOne('User', { onDelete: 'SET NULL', onUpdate: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'deleted_by' })
  deletedByUser?: User | null;

  @OneToMany('MessageAttachment', 'message')
  attachments?: MessageAttachment[];

  @OneToMany('MessageReadStatus', 'message')
  readStatuses?: MessageReadStatus[];
}
