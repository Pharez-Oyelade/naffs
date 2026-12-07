import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

declare global {
  namespace Express {
    interface Request {
      validated?: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
    }
  }
}

interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates Express 5 request parts without mutating read-only getters (e.g. req.query).
 */
export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const validated: NonNullable<Request['validated']> = {};

    if (schemas.body) {
      validated.body = schemas.body.parse(req.body);
      req.body = validated.body;
    }
    if (schemas.query) {
      validated.query = schemas.query.parse(req.query);
    }
    if (schemas.params) {
      validated.params = schemas.params.parse(req.params);
    }

    req.validated = validated;
    next();
  };
}
