import cors from 'cors';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import { Action, useContainer, useExpressServer } from 'routing-controllers';
import { Container } from 'typedi';
import { env } from './config/env';
import { AuthController } from './controllers/AuthController';
import { AttachmentController } from './controllers/AttachmentController';
import { MessageController } from './controllers/MessageController';
import { UserController } from './controllers/UserController';
import { ForbiddenError, UnauthorizedError } from './infrastructure/errors/app-error';
import { AuthMiddleware } from './middleware/authMiddleware';
import { ErrorMiddleware, NotFoundMiddleware } from './middleware/errorMiddleware';
import { apiRateLimiter } from './middleware/rateLimitMiddleware';

export interface AppOptions {
  controllers?: Function[];
  middlewares?: Function[];
}

/**
 * Creates and configures the Express application using routing-controllers
 * (`@JsonController`, `@Middleware`) and typedi (`Container`).
 */
export function createApp(options: AppOptions = {}): Application {
  useContainer(Container);

  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    })
  );
  app.use(env.API_PREFIX || '/', apiRateLimiter);

  app.get('/health', (_req: Request, res: Response) => {
    return res.status(200).send({
      success: true,
      message: 'Service is healthy',
      data: { status: 'ok', timestamp: new Date().toISOString() },
    });
  });

  useExpressServer(app, {
    routePrefix: env.API_PREFIX,
    controllers: options.controllers ?? [
      AuthController,
      UserController,
      MessageController,
      AttachmentController,
    ],
    middlewares: options.middlewares ?? [
      AuthMiddleware,
      NotFoundMiddleware,
      ErrorMiddleware,
    ],
    defaultErrorHandler: false,
    validation: {
      whitelist: true,
      forbidNonWhitelisted: false,
    },
    classTransformer: true,
    authorizationChecker: (action: Action, roles: string[]): boolean => {
      const req = action.request as Request;
      if (!req.user) {
        throw new UnauthorizedError('Authentication required', 'UNAUTHORIZED');
      }
      if (roles.length > 0 && !roles.includes(req.user.role)) {
        throw new ForbiddenError(
          `Access denied. Required role: ${roles.join(' or ')}`,
          'INSUFFICIENT_ROLE'
        );
      }
      return true;
    },
    currentUserChecker: (action: Action) => {
      return (action.request as Request).user;
    },
  });

  return app;
}
