import type { NextFunction, Request, Response } from 'express';
import { jwtVerify } from 'jose';
import type { RoleAssignment } from '@naffs/shared';
import type { AppEnv } from '../config/env.js';
import { UserModel } from '../modules/users/user.model.js';
import { AppError } from './errorHandler.js';

export interface AuthUserContext {
  id: string;
  email: string;
  name: string;
  roles: RoleAssignment[];
  tokenVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      appEnv?: AppEnv;
      authUser?: AuthUserContext;
    }
  }
}

export const COOKIE_ACCESS_HOST = '__Host-naffs_access';
export const COOKIE_REFRESH_HOST = '__Host-naffs_refresh';
export const COOKIE_ACCESS_DEV = 'naffs_access';
export const COOKIE_REFRESH_DEV = 'naffs_refresh';

export function useHostCookiePrefix(req: Request, env: AppEnv): boolean {
  return (
    env.NODE_ENV === 'production' ||
    req.secure ||
    req.header('x-forwarded-proto') === 'https'
  );
}

export function getCookieNames(req: Request, env: AppEnv) {
  const hostMode = useHostCookiePrefix(req, env);
  return {
    secure: hostMode,
    accessName: hostMode ? COOKIE_ACCESS_HOST : COOKIE_ACCESS_DEV,
    refreshName: hostMode ? COOKIE_REFRESH_HOST : COOKIE_REFRESH_DEV,
  };
}

export function extractAccessCookie(req: Request): string | undefined {
  return (
    (req.cookies?.[COOKIE_ACCESS_HOST] as string | undefined) ??
    (req.cookies?.[COOKIE_ACCESS_DEV] as string | undefined)
  );
}

export function extractRefreshCookie(req: Request): string | undefined {
  return (
    (req.cookies?.[COOKIE_REFRESH_HOST] as string | undefined) ??
    (req.cookies?.[COOKIE_REFRESH_DEV] as string | undefined)
  );
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const env = req.appEnv;
  if (!env) {
    next(new AppError(500, 'INTERNAL_ERROR', 'Application environment not initialized'));
    return;
  }

  const token = extractAccessCookie(req);
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    return;
  }

  try {
    const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });

    const userId = typeof payload.sub === 'string' ? payload.sub : null;
    const tokenVersion = typeof payload.tv === 'number' ? payload.tv : null;
    if (!userId || tokenVersion === null) {
      next(new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token'));
      return;
    }

    const user = await UserModel.findById(userId).lean();
    if (!user || user.status !== 'active' || user.tokenVersion !== tokenVersion) {
      next(new AppError(401, 'SESSION_INVALID', 'Session is no longer active'));
      return;
    }

    req.authUser = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      roles: user.roles as RoleAssignment[],
      tokenVersion: user.tokenVersion,
    };

    next();
  } catch {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is invalid or expired'));
  }
}
