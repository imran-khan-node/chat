import { Service } from 'typedi';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { env } from '../config/env';
import { StorageProviderType } from '../constants/file.constants';
import { SystemRole } from '../constants/roles.constants';
import {
  BadRequestError,
  FileUploadError,
  ForbiddenError,
  NotFoundError,
} from '../infrastructure/errors/app-error';
import { MessageAttachment } from '../models/MessageAttachment';
import { MessageAttachmentRepository } from '../repositories/MessageAttachmentRepository';
import {
  buildStorageKey,
  resolveSafeUploadPath,
  validateUploadedFileSecurity,
} from '../utils/fileUtil';
import { ConversationService } from './ConversationService';

@Service()
export class AttachmentService {
  private readonly uploadDir = env.UPLOAD_DIR;

  constructor(
    private readonly attachmentRepository: MessageAttachmentRepository,
    private readonly conversationService: ConversationService
  ) {}

  private resolveSafePath(storageKey: string): string {
    return resolveSafeUploadPath(this.uploadDir, storageKey);
  }

  private async deleteFileByKey(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    await fs.promises.unlink(targetPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    });
  }

  public async uploadAttachments(
    userId: number,
    conversationId: number,
    files: Express.Multer.File[]
  ): Promise<MessageAttachment[]> {
    if (!files || files.length === 0) {
      throw new BadRequestError('At least one file must be uploaded', 'NO_FILES_UPLOADED');
    }

    await this.conversationService.assertConversationExists(conversationId);
    await this.conversationService.assertActiveMember(conversationId, userId);

    const savedAttachments: MessageAttachment[] = [];
    const storedKeysForRollback: string[] = [];

    try {
      for (const file of files) {
        if (!file.buffer) {
          throw new FileUploadError('Uploaded file buffer is missing', 400, 'EMPTY_FILE');
        }

        const { extension, sanitizedName } = await validateUploadedFileSecurity(
          file.buffer,
          file.originalname,
          file.mimetype
        );

        const { storedName, storageKey } = buildStorageKey(extension);
        const targetPath = this.resolveSafePath(storageKey);

        await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.promises.writeFile(targetPath, file.buffer);
        storedKeysForRollback.push(storageKey);

        const attachment = await this.attachmentRepository.createAttachment({
          conversationId,
          messageId: null,
          uploadedBy: userId,
          originalName: sanitizedName,
          storedName,
          storageProvider: StorageProviderType.LOCAL,
          storageKey,
          mimeType: file.mimetype,
          fileExtension: extension,
          fileSize: file.size,
        });

        savedAttachments.push(attachment);
      }

      return savedAttachments;
    } catch (error) {
      for (const storageKey of storedKeysForRollback) {
        await this.deleteFileByKey(storageKey).catch(() => undefined);
      }
      throw error;
    }
  }

  public async getAttachmentMetadata(
    userId: number,
    attachmentId: number
  ): Promise<MessageAttachment> {
    const attachment = await this.attachmentRepository.findById(attachmentId);
    if (!attachment || attachment.deletedAt) {
      throw new NotFoundError('Attachment not found', 'ATTACHMENT_NOT_FOUND');
    }

    await this.conversationService.assertActiveMember(attachment.conversationId, userId);
    return attachment;
  }

  public async getAttachmentDownload(
    userId: number,
    attachmentId: number
  ): Promise<{ attachment: MessageAttachment; stream: Readable }> {
    const attachment = await this.getAttachmentMetadata(userId, attachmentId);
    const targetPath = this.resolveSafePath(attachment.storageKey);

    try {
      await fs.promises.access(targetPath, fs.constants.R_OK);
    } catch {
      throw new NotFoundError('Attachment file not found in storage', 'ATTACHMENT_FILE_MISSING');
    }

    return {
      attachment,
      stream: fs.createReadStream(targetPath),
    };
  }

  public async deleteAttachment(
    actor: { id: number; role: SystemRole },
    attachmentId: number
  ): Promise<{ id: number; deleted: boolean }> {
    const attachment = await this.attachmentRepository.findById(attachmentId);
    if (!attachment || attachment.deletedAt) {
      throw new NotFoundError('Attachment not found', 'ATTACHMENT_NOT_FOUND');
    }

    if (attachment.uploadedBy !== actor.id && actor.role !== SystemRole.ADMIN) {
      throw new ForbiddenError(
        'You do not have permission to delete this attachment',
        'ATTACHMENT_DELETE_DENIED'
      );
    }

    await this.attachmentRepository.softDeleteAttachment(attachmentId);
    await this.deleteFileByKey(attachment.storageKey).catch(() => undefined);

    return {
      id: attachmentId,
      deleted: true,
    };
  }
}
