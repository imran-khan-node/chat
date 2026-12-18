import crypto from 'crypto';
import { Channel } from 'amqplib';
import { Service } from 'typedi';
import { env } from '../../../config/env';
import { AppError } from '../../errors/app-error';
import { logger } from '../../logger/logger';
import {
  RABBITMQ_TOPOLOGY,
  RabbitMqConnection,
  ScheduledMessagePayload,
} from '../RabbitMqConnection';

/**
 * Configures the RabbitMQ delay/main exchanges and queues and publishes
 * scheduled chat messages to the Delay Exchange.
 */
@Service()
export class MessagePublisher {
  private topologyAsserted = false;

  constructor(private readonly rabbitMqConnection: RabbitMqConnection) {}

  public async initialize(): Promise<void> {
    const channel = this.rabbitMqConnection.getChannel();
    if (!channel) {
      return;
    }
    await this.ensureTopology(channel);
  }

  private async ensureTopology(channel: Channel): Promise<void> {
    if (this.topologyAsserted) {
      return;
    }

    // 1. Assert Delay Exchange & Main Exchange
    await channel.assertExchange(RABBITMQ_TOPOLOGY.DELAY_EXCHANGE, 'direct', {
      durable: true,
    });
    await channel.assertExchange(RABBITMQ_TOPOLOGY.MAIN_EXCHANGE, 'direct', {
      durable: true,
    });

    // 2. Assert Main Queue and bind to Main Exchange
    await channel.assertQueue(RABBITMQ_TOPOLOGY.MAIN_QUEUE, {
      durable: true,
    });
    await channel.bindQueue(
      RABBITMQ_TOPOLOGY.MAIN_QUEUE,
      RABBITMQ_TOPOLOGY.MAIN_EXCHANGE,
      RABBITMQ_TOPOLOGY.MAIN_ROUTING_KEY
    );

    // 3. Assert Delay Queue (queue-level x-message-ttl + dead-letter to Main Exchange) and bind to Delay Exchange
    await channel.assertQueue(RABBITMQ_TOPOLOGY.DELAY_QUEUE, {
      durable: true,
      arguments: {
        'x-message-ttl': env.RABBITMQ_DELAY_TTL_MS,
        'x-dead-letter-exchange': RABBITMQ_TOPOLOGY.MAIN_EXCHANGE,
        'x-dead-letter-routing-key': RABBITMQ_TOPOLOGY.MAIN_ROUTING_KEY,
      },
    });
    await channel.bindQueue(
      RABBITMQ_TOPOLOGY.DELAY_QUEUE,
      RABBITMQ_TOPOLOGY.DELAY_EXCHANGE,
      RABBITMQ_TOPOLOGY.DELAY_ROUTING_KEY
    );

    this.topologyAsserted = true;
    logger.info(
      `RabbitMQ delay & main topology asserted by publisher (delay TTL: ${env.RABBITMQ_DELAY_TTL_MS}ms)`
    );
  }

  public async scheduleMessage(
    input: Omit<ScheduledMessagePayload, 'jobId'>
  ): Promise<ScheduledMessagePayload & { scheduled: true }> {
    const channel = this.rabbitMqConnection.getChannel();
    if (!channel) {
      throw new AppError(
        'Scheduled messaging queue is currently unavailable',
        503,
        'QUEUE_UNAVAILABLE'
      );
    }

    await this.ensureTopology(channel);

    const jobId = crypto.randomUUID();
    const payload: ScheduledMessagePayload = {
      jobId,
      ...input,
    };

    const buffer = Buffer.from(JSON.stringify(payload), 'utf8');

    channel.publish(
      RABBITMQ_TOPOLOGY.DELAY_EXCHANGE,
      RABBITMQ_TOPOLOGY.DELAY_ROUTING_KEY,
      buffer,
      {
        persistent: true,
        messageId: jobId,
        contentType: 'application/json',
      }
    );

    logger.info('Published scheduled message to delay exchange', {
      jobId,
      exchange: RABBITMQ_TOPOLOGY.DELAY_EXCHANGE,
      routingKey: RABBITMQ_TOPOLOGY.DELAY_ROUTING_KEY,
      conversationId: input.conversationId,
      senderId: input.senderId,
      scheduleDate: input.scheduleDate,
    });

    return {
      scheduled: true,
      ...payload,
    };
  }
}
