import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { StorageProviderType } from '../constants/file.constants';
import type { Conversation } from './Conversation';
import type { Message } from './Message';
import type { User } from './User';

@Entity({ name: 'message_attachments' })
@Index('idx_attachments_message_id', ['messageId'])
@Index('idx_attachments_conv_uploader', ['conversationId', 'uploadedBy'])
export class MessageAttachment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'conversation_id', type: 'int' })
  conversationId: number;

  @Column({ name: 'message_id', type: 'int', nullable: true })
  messageId: number | null;

  @Column({ name: 'uploaded_by', type: 'int' })
  uploadedBy: number;

  @Column({ name: 'original_name', type: 'varchar', length: 255 })
  originalName: string;

  @Column({ name: 'stored_name', type: 'varchar', length: 255 })
  storedName: string;

  @Column({
    name: 'storage_provider',
    type: 'enum',
    enum: StorageProviderType,
    default: StorageProviderType.LOCAL,
  })
  storageProvider: StorageProviderType;

  @Column({ name: 'storage_key', type: 'varchar', length: 500 })
  storageKey: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 150 })
  mimeType: string;

  @Column({ name: 'file_extension', type: 'varchar', length: 20 })
  fileExtension: string;

  @Column({
    name: 'file_size',
    type: 'bigint',
    unsigned: true,
    transformer: {
      to: (value: number) => value,
      from: (value: string | number) => Number(value),
    },
  })
  fileSize: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deletedAt: Date | null;

  @ManyToOne('Conversation', { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: Conversation;

  @ManyToOne('Message', 'attachments', { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'message_id' })
  message?: Message | null;

  @ManyToOne('User', { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'uploaded_by' })
  uploader?: User;
}
