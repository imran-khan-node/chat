import { ApiFieldError } from '../../types/common.types';

/**
 * Base operational error class handled by the centralized Express and Socket error handlers.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly isOperational: boolean;
  public readonly errors?: ApiFieldError[];

  constructor(
    message: string,
    statusCode = 500,
    errorCode = 'INTERNAL_SERVER_ERROR',
    errors?: ApiFieldError[],
    isOperational = true
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.errors = errors;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', errors?: ApiFieldError[]) {
    super(message, 400, 'VALIDATION_ERROR', errors);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', errorCode = 'BAD_REQUEST') {
    super(message, 400, errorCode);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', errorCode = 'UNAUTHORIZED') {
    super(message, 401, errorCode);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action', errorCode = 'FORBIDDEN') {
    super(message, 403, errorCode);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Requested resource was not found', errorCode = 'NOT_FOUND') {
    super(message, 404, errorCode);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', errorCode = 'CONFLICT') {
    super(message, 409, errorCode);
  }
}

export class FileUploadError extends AppError {
  constructor(message = 'File upload failed', statusCode = 400, errorCode = 'FILE_UPLOAD_ERROR') {
    super(message, statusCode, errorCode);
  }
}

export class DatabaseError extends AppError {
  constructor(message = 'A database error occurred', errorCode = 'DATABASE_ERROR') {
    super(message, 500, errorCode, undefined, false);
  }
}
