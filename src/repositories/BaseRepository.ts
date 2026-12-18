import {
  EntityManager,
  EntityTarget,
  ObjectLiteral,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { PAGINATION_DEFAULTS } from '../constants/chat.constants';
import { AppDataSource } from '../database/data-source';
import { DatabaseError } from '../infrastructure/errors/app-error';
import { logger } from '../infrastructure/logger/logger';
import { PaginationMeta } from '../types/common.types';

interface MysqlDriverError {
  code?: string;
  errno?: number;
}

/**
 * Shared base repository providing TypeORM repository/transaction manager access,
 * duplicate-entry inspection, error normalization, and pagination helpers.
 */
export abstract class BaseRepository<T extends ObjectLiteral> {
  protected constructor(protected readonly entityTarget: EntityTarget<T>) {}

  protected getRepository(manager?: EntityManager): Repository<T> {
    return manager
      ? manager.getRepository(this.entityTarget)
      : AppDataSource.getRepository(this.entityTarget);
  }

  protected getManager(manager?: EntityManager): EntityManager {
    return manager ?? AppDataSource.manager;
  }

  protected isDuplicateEntryError(error: unknown): boolean {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as MysqlDriverError | undefined;
      return driverError?.code === 'ER_DUP_ENTRY' || driverError?.errno === 1062;
    }
    const rawError = error as MysqlDriverError | undefined;
    return rawError?.code === 'ER_DUP_ENTRY' || rawError?.errno === 1062;
  }

  protected handleDatabaseError(error: unknown, context: string): never {
    logger.error(`Database error in ${context}`, { error });
    throw new DatabaseError();
  }

  protected normalizePagination(page?: number, limit?: number): {
    page: number;
    limit: number;
    offset: number;
  } {
    const safePage = Math.max(1, Math.floor(page ?? PAGINATION_DEFAULTS.PAGE));
    const safeLimit = Math.min(
      PAGINATION_DEFAULTS.MAX_LIMIT,
      Math.max(1, Math.floor(limit ?? PAGINATION_DEFAULTS.LIMIT))
    );

    return {
      page: safePage,
      limit: safeLimit,
      offset: (safePage - 1) * safeLimit,
    };
  }

  protected buildPaginationMeta(
    page: number,
    limit: number,
    totalItems: number
  ): PaginationMeta {
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    return {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
  }
}
