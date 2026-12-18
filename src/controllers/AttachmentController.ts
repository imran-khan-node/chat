import { Response } from 'express';
import {
  Authorized,
  Body,
  CurrentUser,
  Delete,
  Get,
  JsonController,
  Params,
  Post,
  Res,
  UploadedFiles,
  UseBefore,
} from 'routing-controllers';
import { Service } from 'typedi';
import { uploadRateLimiter } from '../middleware/rateLimitMiddleware';
import { attachmentMulterOptions } from '../middleware/uploadMiddleware';
import { AttachmentIdParamRequest, UploadAttachmentRequest } from '../requests/AttachmentRequest';
import { AttachmentService } from '../services/AttachmentService';
import { AuthenticatedUser } from '../types/authTypes';

@Service()
@JsonController('/attachments')
@Authorized()
export class AttachmentController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Post('/upload')
  @UseBefore(uploadRateLimiter)
  public async uploadAttachments(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Body() body: UploadAttachmentRequest,
    @UploadedFiles('files', { options: attachmentMulterOptions, required: true })
    files: Express.Multer.File[],
    @Res() res: Response
  ): Promise<Response> {
    const attachments = await this.attachmentService.uploadAttachments(
      currentUser.id,
      body.conversationId,
      files
    );

    return res.status(201).send({
      success: true,
      message: 'Attachments uploaded successfully',
      data: attachments,
    });
  }

  @Get('/:id')
  public async getAttachmentInfo(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Params() params: AttachmentIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const attachment = await this.attachmentService.getAttachmentMetadata(
      currentUser.id,
      params.id
    );
    return res.status(200).send({
      success: true,
      message: 'Attachment metadata retrieved successfully',
      data: attachment,
    });
  }

  @Get('/:id/download')
  public async downloadAttachment(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Params() params: AttachmentIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const { attachment, stream } = await this.attachmentService.getAttachmentDownload(
      currentUser.id,
      params.id
    );

    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Length', String(attachment.fileSize));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(attachment.originalName)}"`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');

    stream.on('error', (error) => {
      if (!res.headersSent) {
        res.status(500).send({
          success: false,
          message: 'Failed to stream attachment',
          errorCode: 'ATTACHMENT_STREAM_ERROR',
        });
      } else {
        res.destroy(error);
      }
    });

    return stream.pipe(res);
  }

  @Delete('/:id')
  public async deleteAttachment(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Params() params: AttachmentIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const result = await this.attachmentService.deleteAttachment(
      { id: currentUser.id, role: currentUser.role },
      params.id
    );
    return res.status(200).send({
      success: true,
      message: 'Attachment deleted successfully',
      data: result,
    });
  }
}
