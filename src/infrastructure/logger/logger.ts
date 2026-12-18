import winston from 'winston';
import { env } from '../../config/env';

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

const developmentFormat = combine(
  colorize({ all: true }),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ timestamp: ts, level, message, stack, ...meta }) => {
    const metaString = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    const stackString = stack ? `\n${String(stack)}` : '';
    return `[${String(ts)}] ${level}: ${String(message)}${metaString}${stackString}`;
  })
);

const productionFormat = combine(
  timestamp(),
  errors({ stack: true }),
  json()
);

/**
 * Application-wide structured logger configured from validated environment settings.
 */
export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: env.NODE_ENV === 'production' ? productionFormat : developmentFormat,
  defaultMeta: { service: 'realtime-chat-api' },
  transports: [new winston.transports.Console()],
});
