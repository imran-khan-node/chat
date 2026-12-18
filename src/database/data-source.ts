import 'reflect-metadata';
import { DataSource, EntityManager } from 'typeorm';
import { getTypeOrmConfig } from '../config/database.config';
import { logger } from '../infrastructure/logger/logger';

/**
 * Shared TypeORM DataSource used by both the application runtime and TypeORM CLI migrations.
 */
export const AppDataSource = new DataSource(getTypeOrmConfig());

/**
 * Initializes the shared TypeORM DataSource if not already connected.
 */
export async function initializeDatabase(): Promise<void> {
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    await AppDataSource.query('SELECT 1');
    logger.info('TypeORM MySQL DataSource initialized');
  }
}

/**
 * Executes a callback inside a TypeORM ACID database transaction.
 */
export async function withTransaction<T>(
  callback: (manager: EntityManager) => Promise<T>
): Promise<T> {
  return AppDataSource.transaction(callback);
}

/**
 * Gracefully closes the TypeORM DataSource connection pool.
 */
export async function closeDatabase(): Promise<void> {
  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy();
    logger.info('TypeORM MySQL DataSource closed');
  }
}
