import Redis from 'ioredis';
import { Service } from 'typedi';
import { env } from '../../config/env';
import { logger } from '../logger/logger';

export function getUserProfileCacheKey(userId: number): string {
  return `user:profile:${userId}`;
}

/**
 * Shared Redis client with graceful fallback when Redis is disabled or temporarily unavailable.
 */
@Service()
export class RedisClient {
  private client: Redis | null = null;
  private isReady = false;

  constructor() {
    if (!env.REDIS_ENABLED) {
      return;
    }

    this.client = new Redis({
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      password: env.REDIS_PASSWORD || undefined,
      db: env.REDIS_DB,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      retryStrategy: (times: number) => (times > 3 ? null : Math.min(times * 200, 1000)),
    });

    this.client.on('ready', () => {
      this.isReady = true;
      logger.info('Redis connection ready');
    });

    this.client.on('error', (error: Error) => {
      this.isReady = false;
      logger.warn('Redis connection error (falling back to DB)', { error: error.message });
    });

    this.client.on('end', () => {
      this.isReady = false;
    });
  }

  public async initialize(): Promise<void> {
    if (!this.client) {
      logger.info('Redis cache disabled by configuration');
      return;
    }

    try {
      await this.client.connect();
      await this.client.ping();
      this.isReady = true;
      logger.info('Redis cache initialized');
    } catch (error) {
      this.isReady = false;
      logger.warn('Could not connect to Redis at startup; continuing with DB fallback', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  public async get<T>(key: string): Promise<T | null> {
    if (!this.client || !this.isReady) {
      return null;
    }

    try {
      const raw = await this.client.get(key);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as T;
    } catch (error) {
      logger.warn('Redis GET failed; falling back to DB', {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  public async set(
    key: string,
    value: unknown,
    ttlSeconds = env.REDIS_CACHE_TTL_SECONDS
  ): Promise<void> {
    if (!this.client || !this.isReady) {
      return;
    }

    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      logger.warn('Redis SET failed', {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  public async del(key: string): Promise<void> {
    if (!this.client || !this.isReady) {
      return;
    }

    try {
      await this.client.del(key);
    } catch (error) {
      logger.warn('Redis DEL failed', {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  public async close(): Promise<void> {
    if (!this.client) {
      return;
    }

    try {
      if (this.client.status !== 'end') {
        await this.client.quit();
      }
      this.isReady = false;
      logger.info('Redis connection closed');
    } catch (error) {
      logger.warn('Error closing Redis connection', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
