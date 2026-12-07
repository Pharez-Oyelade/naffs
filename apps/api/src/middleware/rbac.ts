import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type Permission, type RbacScope } from '@naffs/shared';
import { AppError } from './errorHandler.js';

export type ScopeResolver = (req: Request) => Promise<RbacScope | undefined> | RbacScope | undefined;

export function requirePermission(permission: Permission, resolveScope?: ScopeResolver) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.authUser) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    const targetScope = resolveScope ? await resolveScope(req) : undefined;
    const allowed = hasPermission(req.authUser.roles, permission, targetScope);

    if (!allowed) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Missing required permission "${permission}"${targetScope ? ` for scope "${targetScope}"` : ''}`,
        ),
      );
      return;
    }

    next();
  };
}
