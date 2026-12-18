import amqplib, { Channel, ChannelModel } from 'amqplib';
import { Service } from 'typedi';
import { env } from '../../config/env';
import { logger } from '../logger/logger';

export const RABBITMQ_TOPOLOGY = {
  DELAY_EXCHANGE: 'chat.messages.delay.exchange',
  MAIN_EXCHANGE: 'chat.messages.main.exchange',
  DELAY_QUEUE: 'chat.messages.delay.queue',
  MAIN_QUEUE: 'chat.messages.main.queue',
  DELAY_ROUTING_KEY: 'message.delay',
  MAIN_ROUTING_KEY: 'message.main',
} as const;

export interface ScheduledMessagePayload {
  jobId: string;
  senderId: number;
  conversationId: number;
  recipientId?: number;
  content: string | null;
  attachmentIds: number[];
  scheduleDate: string;
}

/**
 * Manages the shared RabbitMQ connection and AMQP channel lifecycle.
 */
@Service()
export class RabbitMqConnection {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  public async initialize(): Promise<void> {
    if (!env.RABBITMQ_ENABLED) {
      logger.info('RabbitMQ delayed message queue disabled by configuration');
      return;
    }

    try {
      this.connection = await amqplib.connect(env.RABBITMQ_URL);
      this.connection.on('error', (error: Error) => {
        logger.warn('RabbitMQ connection error', { error: error.message });
      });
      this.connection.on('close', () => {
        this.channel = null;
        this.connection = null;
      });

      this.channel = await this.connection.createChannel();
      logger.info('RabbitMQ connection and channel initialized');
    } catch (error) {
      this.channel = null;
      this.connection = null;
      logger.warn(
        'Could not connect to RabbitMQ at startup; scheduled messages unavailable until RabbitMQ is reachable',
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
  }

  public getChannel(): Channel | null {
    return this.channel;
  }

  public async close(): Promise<void> {
    try {
      if (this.channel) {
        await this.channel.close().catch(() => undefined);
      }
      if (this.connection) {
        await this.connection.close().catch(() => undefined);
      }
      this.channel = null;
      this.connection = null;
      logger.info('RabbitMQ connection closed');
    } catch (error) {
      logger.warn('Error closing RabbitMQ connection', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
