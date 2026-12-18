export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiSuccessResponse<T = unknown, M = Record<string, unknown>> {
  success: true;
  message: string;
  data: T;
  meta?: M;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errorCode: string;
  errors?: ApiFieldError[];
}
