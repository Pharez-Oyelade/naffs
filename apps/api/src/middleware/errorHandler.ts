import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import type { ApiErrorShape } from '@naffs/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const payload: ApiErrorShape = {
      code: err.code,
      message: err.message,
      details: err.details,
      requestId: req.requestId,
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const payload: ApiErrorShape = {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
      requestId: req.requestId,
    };
    res.status(400).json(payload);
    return;
  }

  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  ) {
    const payload: ApiErrorShape = {
      code: 'DUPLICATE_RESOURCE',
      message: 'A conflicting record already exists.',
      requestId: req.requestId,
    };
    res.status(409).json(payload);
    return;
  }

  const isProd = process.env.NODE_ENV === 'production';
  const payload: ApiErrorShape = {
    code: 'INTERNAL_ERROR',
    message: isProd ? 'An unexpected internal error occurred' : (err instanceof Error ? err.message : 'Unknown error'),
    requestId: req.requestId,
  };

  if (!isProd && err instanceof Error) {
    console.error(`[${req.requestId ?? 'no-req-id'}] Unhandled error:`, err);
  }

  res.status(500).json(payload);
}
