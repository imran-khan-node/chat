import { ConsumeMessage } from 'amqplib';
import { Service } from 'typedi';
import { SOCKET_EVENTS } from '../../../constants/socket-events.constants';
import { SendMessageRequest } from '../../../requests/MessageRequest';
import { MessageService } from '../../../services/MessageService';
import { getIO } from '../../../socket/socket';
import { AppError } from '../../errors/app-error';
import { logger } from '../../logger/logger';
import {
  RABBITMQ_TOPOLOGY,
  RabbitMqConnection,
  ScheduledMessagePayload,
} from '../RabbitMqConnection';

/**
 * Consumes messages from the RabbitMQ Main Queue.
 * If a message's `scheduleDate` has not yet arrived, it routes back to the Delay Exchange;
 * once `scheduleDate` is reached, it persists to MySQL and emits via Socket.IO.
 */
@Service()
export class MessageConsumer {
  private consumerTag: string | null = null;

  constructor(
    private readonly rabbitMqConnection: RabbitMqConnection,
    private readonly messageService: MessageService
  ) {}

  public async start(): Promise<void> {
    const channel = this.rabbitMqConnection.getChannel();
    if (!channel) {
      return;
    }

    await channel.prefetch(10);

    const consumeResult = await channel.consume(RABBITMQ_TOPOLOGY.MAIN_QUEUE, (msg) => {
      void this.handleDelivery(msg);
    });

    this.consumerTag = consumeResult.consumerTag;
    logger.info(`RabbitMQ consumer listening on ${RABBITMQ_TOPOLOGY.MAIN_QUEUE}`);
  }

  public async handleDelivery(msg: ConsumeMessage | null): Promise<void> {
    const channel = this.rabbitMqConnection.getChannel();
    if (!msg || !channel) {
      return;
    }

    try {
      const payload = JSON.parse(msg.content.toString('utf8')) as ScheduledMessagePayload;
      const scheduledTimeMs = new Date(payload.scheduleDate).getTime();

      if (!Number.isNaN(scheduledTimeMs) && scheduledTimeMs > Date.now()) {
        channel.publish(
          RABBITMQ_TOPOLOGY.DELAY_EXCHANGE,
          RABBITMQ_TOPOLOGY.DELAY_ROUTING_KEY,
          msg.content,
          {
            persistent: true,
            messageId: payload.jobId,
            contentType: 'application/json',
          }
        );
        channel.ack(msg);
        return;
      }

      const requestDto = new SendMessageRequest();
      requestDto.conversationId = payload.conversationId;
      requestDto.content = payload.content;
      requestDto.attachmentIds = payload.attachmentIds ?? [];

      const message = await this.messageService.sendMessage(payload.senderId, requestDto);

      const io = getIO();
      if (io) {
        const room = `conversation:${message.conversationId}`;
        if (payload.recipientId) {
          io.in(`user:${payload.senderId}`).socketsJoin(room);
          io.in(`user:${payload.recipientId}`).socketsJoin(room);
        }
        io.to(room).emit(SOCKET_EVENTS.MESSAGE_NEW, message);
      }

      channel.ack(msg);
      logger.info('Delivered scheduled message', {
        jobId: payload.jobId,
        messageId: message.id,
        conversationId: message.conversationId,
      });
    } catch (error) {
      if (error instanceof AppError) {
        logger.warn('Discarding invalid scheduled message', {
          errorCode: error.errorCode,
          message: error.message,
        });
        channel.ack(msg);
        return;
      }

      logger.error('Failed to process scheduled message from RabbitMQ', { error });
      channel.nack(msg, false, false);
    }
  }

  public async stop(): Promise<void> {
    const channel = this.rabbitMqConnection.getChannel();
    if (channel && this.consumerTag) {
      await channel.cancel(this.consumerTag).catch(() => undefined);
      this.consumerTag = null;
      logger.info('RabbitMQ scheduled message consumer stopped');
    }
  }
}
