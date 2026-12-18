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
  Put,
  QueryParams,
  Res,
} from 'routing-controllers';
import { Service } from 'typedi';
import { SOCKET_EVENTS } from '../constants/socket-events.constants';
import { MessagePublisher } from '../infrastructure/queue/publisher/MessagePublisher';
import {
  ListChatsQueryRequest,
  ListMessagesQueryRequest,
  MessageIdParamRequest,
  SendMessageRequest,
  UpdateMessageRequest,
} from '../requests/MessageRequest';
import { ConversationService } from '../services/ConversationService';
import { MessageService } from '../services/MessageService';
import { getIO } from '../socket/socket';
import { AuthenticatedUser } from '../types/authTypes';

@Service()
@JsonController('/messages')
@Authorized()
export class MessageController {
  constructor(
    private readonly messageService: MessageService,
    private readonly conversationService: ConversationService,
    private readonly messagePublisher: MessagePublisher
  ) {}

  @Get('/chats')
  public async getUserChats(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @QueryParams() query: ListChatsQueryRequest,
    @Res() res: Response
  ): Promise<Response> {
    const result = await this.conversationService.listUserChats(currentUser.id, query);
    return res.status(200).send({
      success: true,
      message: 'Chats retrieved successfully',
      data: result.items,
      meta: result.meta,
    });
  }

  @Post('/')
  public async sendMessage(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Body() body: SendMessageRequest,
    @Res() res: Response
  ): Promise<Response> {
    if (body.isScheduled) {
      const validated = await this.messageService.validateScheduledMessage(
        currentUser.id,
        body
      );

      const scheduled = await this.messagePublisher.scheduleMessage({
        senderId: currentUser.id,
        conversationId: validated.conversationId,
        recipientId: validated.recipientId,
        content: validated.content,
        attachmentIds: validated.attachmentIds,
        scheduleDate: validated.scheduledAt.toISOString(),
      });

      return res.status(201).send({
        success: true,
        message: 'Message scheduled successfully',
        data: scheduled,
      });
    }

    const message = await this.messageService.sendMessage(currentUser.id, body);

    const io = getIO();
    if (io) {
      const room = `conversation:${message.conversationId}`;
      if (body.recipientId) {
        io.in(`user:${currentUser.id}`).socketsJoin(room);
        io.in(`user:${body.recipientId}`).socketsJoin(room);
      }
      io.to(room).emit(SOCKET_EVENTS.MESSAGE_NEW, message);
    }

    return res.status(201).send({
      success: true,
      message: 'Message sent successfully',
      data: message,
    });
  }

  @Get('/')
  public async getMessages(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @QueryParams() query: ListMessagesQueryRequest,
    @Res() res: Response
  ): Promise<Response> {
    const result = await this.messageService.getMessages(currentUser.id, query);
    return res.status(200).send({
      success: true,
      message: 'Messages retrieved successfully',
      data: result.items,
      meta: result.meta,
    });
  }

  @Get('/:id')
  public async getMessageDetails(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Params() params: MessageIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const message = await this.messageService.getMessageById(currentUser.id, params.id);
    return res.status(200).send({
      success: true,
      message: 'Message details retrieved successfully',
      data: message,
    });
  }

  @Put('/:id')
  public async updateMessage(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Params() params: MessageIdParamRequest,
    @Body() body: UpdateMessageRequest,
    @Res() res: Response
  ): Promise<Response> {
    const message = await this.messageService.updateMessage(
      currentUser.id,
      params.id,
      body
    );

    getIO()?.to(`conversation:${message.conversationId}`).emit(SOCKET_EVENTS.MESSAGE_UPDATED, message);

    return res.status(200).send({
      success: true,
      message: 'Message updated successfully',
      data: message,
    });
  }

  @Delete('/:id')
  public async deleteMessage(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Params() params: MessageIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const result = await this.messageService.deleteMessage(
      { id: currentUser.id, role: currentUser.role },
      params.id
    );

    getIO()?.to(`conversation:${result.conversationId}`).emit(SOCKET_EVENTS.MESSAGE_DELETED, {
      conversationId: result.conversationId,
      messageId: result.id,
      deletedBy: currentUser.id,
    });

    return res.status(200).send({
      success: true,
      message: 'Message deleted successfully',
      data: { id: result.id, deletedAt: result.deletedAt },
    });
  }
}
