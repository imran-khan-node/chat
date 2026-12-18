import { ValidationError as ClassValidatorError } from 'class-validator';
import { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import {
  ExpressErrorMiddlewareInterface,
  ExpressMiddlewareInterface,
  HttpError,
  Middleware,
} from 'routing-controllers';
import { Service } from 'typedi';
import { QueryFailedError } from 'typeorm';
import { env } from '../config/env';
import { AppError, NotFoundError } from '../infrastructure/errors/app-error';
import { logger } from '../infrastructure/logger/logger';
import { ApiErrorResponse, ApiFieldError } from '../types/common.types';

interface MysqlDriverError {
  code?: string;
  errno?: number;
}

interface RoutingControllersValidationError extends HttpError {
  errors?: ClassValidatorError[];
}

function flattenValidationErrors(
  errors: ClassValidatorError[],
  prefix = '',
  output: ApiFieldError[] = []
): ApiFieldError[] {
  for (const err of errors) {
    const field = prefix ? `${prefix}.${err.property}` : err.property;
    if (err.constraints) {
      for (const message of Object.values(err.constraints)) {
        output.push({ field, message });
      }
    }
    if (err.children && err.children.length > 0) {
      flattenValidationErrors(err.children, field, output);
    }
  }
  return output;
}

@Service()
@Middleware({ type: 'after' })
export class NotFoundMiddleware implements ExpressMiddlewareInterface {
  public use(req: Request, res: Response, next: NextFunction): void {
    if (res.headersSent) {
      next();
      return;
    }
    next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
  }
}

@Service()
@Middleware({ type: 'after' })
export class ErrorMiddleware implements ExpressErrorMiddlewareInterface {
  public error(
    err: unknown,
    req: Request,
    res: Response,
    _next: NextFunction
  ): Response<ApiErrorResponse> {
    if (err instanceof AppError) {
      if (err.statusCode >= 500) {
        logger.error(err.message, { error: err, path: req.originalUrl, method: req.method });
      } else {
        logger.warn(err.message, {
          errorCode: err.errorCode,
          statusCode: err.statusCode,
          path: req.originalUrl,
          method: req.method,
        });
      }

      return res.status(err.statusCode).send({
        success: false,
        message: err.message,
        errorCode: err.errorCode,
        ...(err.errors ? { errors: err.errors } : {}),
      });
    }

    if (err instanceof HttpError || (typeof err === 'object' && err !== null && 'httpCode' in err)) {
      const httpErr = err as RoutingControllersValidationError;
      const statusCode = httpErr.httpCode || 400;
      const validationErrors = Array.isArray(httpErr.errors)
        ? flattenValidationErrors(httpErr.errors)
        : undefined;

      logger.warn(httpErr.message, {
        statusCode,
        path: req.originalUrl,
        method: req.method,
      });

      return res.status(statusCode).send({
        success: false,
        message: validationErrors?.length ? 'Request validation failed' : httpErr.message,
        errorCode: validationErrors?.length ? 'VALIDATION_ERROR' : 'HTTP_ERROR',
        ...(validationErrors?.length ? { errors: validationErrors } : {}),
      });
    }

    if (err instanceof MulterError) {
      const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(statusCode).send({
        success: false,
        message: err.message,
        errorCode: 'FILE_UPLOAD_ERROR',
      });
    }

    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).send({
        success: false,
        message: 'Malformed JSON request payload',
        errorCode: 'INVALID_JSON',
      });
    }

    if (err instanceof QueryFailedError) {
      const driverError = err.driverError as MysqlDriverError | undefined;
      if (driverError?.code === 'ER_DUP_ENTRY' || driverError?.errno === 1062) {
        return res.status(409).send({
          success: false,
          message: 'A conflicting resource already exists',
          errorCode: 'DUPLICATE_RESOURCE',
        });
      }
      if (driverError?.code === 'ER_NO_REFERENCED_ROW_2' || driverError?.errno === 1452) {
        return res.status(400).send({
          success: false,
          message: 'Referenced resource does not exist',
          errorCode: 'INVALID_REFERENCE',
        });
      }
    }

    logger.error('Unhandled application error', {
      error: err,
      path: req.originalUrl,
      method: req.method,
    });

    return res.status(500).send({
      success: false,
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected internal server error occurred'
          : err instanceof Error
            ? err.message
            : 'An unexpected internal server error occurred',
      errorCode: 'INTERNAL_SERVER_ERROR',
    });
  }
}
