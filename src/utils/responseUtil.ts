import { Response } from 'express';
import { ApiSuccessResponse } from '../types/common.types';

export function sendSuccess<T, M = Record<string, unknown>>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = 200,
  meta?: M
): Response<ApiSuccessResponse<T, M>> {
  const payload: ApiSuccessResponse<T, M> = {
    success: true,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
  };

  return res.status(statusCode).send(payload);
}

export function sendCreated<T>(
  res: Response,
  data: T,
  message = 'Resource created successfully'
): Response<ApiSuccessResponse<T>> {
  return sendSuccess(res, data, message, 201);
}
