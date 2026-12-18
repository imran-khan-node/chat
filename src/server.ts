import 'reflect-metadata';
import http from 'http';
import { Container } from 'typedi';
import { createApp } from './app';
import { env } from './config/env';
import { closeDatabase, initializeDatabase } from './database/data-source';
import { RedisClient } from './infrastructure/cache/RedisClient';
import { logger } from './infrastructure/logger/logger';
import { RabbitMqConnection } from './infrastructure/queue/RabbitMqConnection';
import { MessageConsumer } from './infrastructure/queue/consumer/MessageConsumer';
import { MessagePublisher } from './infrastructure/queue/publisher/MessagePublisher';
import { initSocket } from './socket/socket';

async function bootstrap(): Promise<void> {
  await initializeDatabase();

  const redisClient = Container.get(RedisClient);
  await redisClient.initialize();

  const rabbitMqConnection = Container.get(RabbitMqConnection);
  await rabbitMqConnection.initialize();

  const messagePublisher = Container.get(MessagePublisher);
  await messagePublisher.initialize();

  const messageConsumer = Container.get(MessageConsumer);
  await messageConsumer.start();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocket(httpServer);

  httpServer.listen(env.PORT, () => {
    logger.info(`Real-time chat server listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);

    await new Promise<void>((resolve) => {
      io.close(() => {
        httpServer.close(() => resolve());
      });
    });

    await messageConsumer.stop();
    await rabbitMqConnection.close();
    await redisClient.close();
    await closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

bootstrap().catch((error) => {
  logger.error('Failed to start application', { error });
  process.exit(1);
});
