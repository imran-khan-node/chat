import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class MessageIdParamRequest {
  @Type(() => Number)
  @IsInt({ message: 'Message ID must be a positive integer' })
  @Min(1)
  id: number;
}

export class SendMessageRequest {
  @ValidateIf((obj: SendMessageRequest) => !obj.recipientId)
  @Type(() => Number)
  @IsNotEmpty({ message: 'Either conversationId or recipientId is required' })
  @IsInt({ message: 'Conversation ID must be a positive integer' })
  @Min(1)
  conversationId?: number;

  @ValidateIf((obj: SendMessageRequest) => !obj.conversationId)
  @Type(() => Number)
  @IsNotEmpty({ message: 'Either conversationId or recipientId is required' })
  @IsInt({ message: 'Recipient ID must be a positive integer' })
  @Min(1)
  recipientId?: number;

  @ValidateIf((obj: SendMessageRequest) => !obj.attachmentIds || obj.attachmentIds.length === 0)
  @IsNotEmpty({ message: 'Message must contain text content or at least one attachment' })
  @IsString()
  @MaxLength(10000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  content?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  attachmentIds: number[] = [];

  @IsOptional()
  @Transform(({ value }) => {
    if (value === true || value === 1 || value === '1' || value === 'true') return true;
    if (value === false || value === 0 || value === '0' || value === 'false') return false;
    return value;
  })
  @IsBoolean({ message: 'isScheduled must be a boolean or 1/0' })
  isScheduled?: boolean;

  @ValidateIf((obj: SendMessageRequest) => Boolean(obj.isScheduled))
  @IsNotEmpty({ message: 'scheduleDate is required when isScheduled is enabled' })
  @IsISO8601({}, { message: 'scheduleDate must be a valid ISO-8601 date string' })
  scheduleDate?: string;
}

export class ListMessagesQueryRequest {
  @ValidateIf((obj: ListMessagesQueryRequest) => !obj.recipientId)
  @Type(() => Number)
  @IsNotEmpty({ message: 'Either conversationId or recipientId is required' })
  @IsInt({ message: 'Conversation ID must be a positive integer' })
  @Min(1)
  conversationId?: number;

  @ValidateIf((obj: ListMessagesQueryRequest) => !obj.conversationId)
  @Type(() => Number)
  @IsNotEmpty({ message: 'Either conversationId or recipientId is required' })
  @IsInt({ message: 'Recipient ID must be a positive integer' })
  @Min(1)
  recipientId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  beforeId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  afterId?: number;
}

export class UpdateMessageRequest {
  @IsNotEmpty({ message: 'Message content cannot be empty' })
  @IsString()
  @MaxLength(10000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  content: string;
}

export class ListChatsQueryRequest {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}
