import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, Min } from 'class-validator';

export class AttachmentIdParamRequest {
  @Type(() => Number)
  @IsInt({ message: 'Attachment ID must be a positive integer' })
  @Min(1)
  id: number;
}

export class UploadAttachmentRequest {
  @Type(() => Number)
  @IsNotEmpty({ message: 'Conversation ID is required' })
  @IsInt({ message: 'Conversation ID must be a positive integer' })
  @Min(1)
  conversationId: number;
}
