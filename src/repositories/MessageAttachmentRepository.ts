import { Service } from 'typedi';
import { EntityManager, In, IsNull } from 'typeorm';
import { StorageProviderType } from '../constants/file.constants';
import { MessageAttachment } from '../models/MessageAttachment';
import { BaseRepository } from './BaseRepository';

export interface CreateAttachmentParams {
  conversationId: number;
  messageId?: number | null;
  uploadedBy: number;
  originalName: string;
  storedName: string;
  storageProvider: StorageProviderType;
  storageKey: string;
  mimeType: string;
  fileExtension: string;
  fileSize: number;
}

@Service()
export class MessageAttachmentRepository extends BaseRepository<MessageAttachment> {
  constructor() {
    super(MessageAttachment);
  }

  async createAttachment(
    data: CreateAttachmentParams,
    manager?: EntityManager
  ): Promise<MessageAttachment> {
    try {
      const repo = this.getRepository(manager);
      const attachment = repo.create({
        conversationId: data.conversationId,
        messageId: data.messageId ?? null,
        uploadedBy: data.uploadedBy,
        originalName: data.originalName,
        storedName: data.storedName,
        storageProvider: data.storageProvider,
        storageKey: data.storageKey,
        mimeType: data.mimeType,
        fileExtension: data.fileExtension,
        fileSize: data.fileSize,
      });
      return await repo.save(attachment);
    } catch (error) {
      this.handleDatabaseError(error, 'MessageAttachmentRepository.createAttachment');
    }
  }

  async findById(id: number, manager?: EntityManager): Promise<MessageAttachment | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: { id },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'MessageAttachmentRepository.findById');
    }
  }

  async findUnlinkedByIdsAndScope(
    ids: number[],
    conversationId: number,
    uploadedBy: number,
    manager?: EntityManager
  ): Promise<MessageAttachment[]> {
    if (ids.length === 0) {
      return [];
    }
    try {
      return await this.getRepository(manager).find({
        where: {
          id: In(ids),
          conversationId,
          uploadedBy,
          messageId: IsNull(),
        },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'MessageAttachmentRepository.findUnlinkedByIdsAndScope');
    }
  }

  async linkToMessage(
    attachmentIds: number[],
    messageId: number,
    manager?: EntityManager
  ): Promise<void> {
    if (attachmentIds.length === 0) {
      return;
    }
    try {
      await this.getRepository(manager).update(
        { id: In(attachmentIds) },
        { messageId }
      );
    } catch (error) {
      this.handleDatabaseError(error, 'MessageAttachmentRepository.linkToMessage');
    }
  }

  async findByMessageIds(
    messageIds: number[],
    manager?: EntityManager
  ): Promise<MessageAttachment[]> {
    if (messageIds.length === 0) {
      return [];
    }
    try {
      return await this.getRepository(manager).find({
        where: { messageId: In(messageIds) },
        order: { id: 'ASC' },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'MessageAttachmentRepository.findByMessageIds');
    }
  }

  async softDeleteAttachment(id: number, manager?: EntityManager): Promise<void> {
    try {
      await this.getRepository(manager).softDelete({ id });
    } catch (error) {
      this.handleDatabaseError(error, 'MessageAttachmentRepository.softDeleteAttachment');
    }
  }
}
