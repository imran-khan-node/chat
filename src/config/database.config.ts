import path from 'path';
import { DataSourceOptions } from 'typeorm';
import { env } from './env';

/**
 * Returns the TypeORM DataSource options for MySQL, keeping synchronize disabled
 * so all schema changes go through explicit migrations.
 */
export function getTypeOrmConfig(): DataSourceOptions {
  return {
    type: 'mysql',
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    synchronize: false,
    logging: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    charset: 'utf8mb4',
    timezone: 'Z',
    entities: [path.join(__dirname, '../models/*{.ts,.js}')],
    migrations: [path.join(__dirname, '../database/migrations/*{.ts,.js}')],
    migrationsTableName: 'typeorm_migrations',
    extra: {
      connectionLimit: env.DB_CONNECTION_LIMIT,
      waitForConnections: true,
      queueLimit: 0,
    },
  };
}
