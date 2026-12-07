import { Router, type IRouter, type Response } from 'express';
import {
  AcceptInviteInputSchema,
  LoginInputSchema,
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
} from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import {
  extractRefreshCookie,
  getCookieNames,
  requireAuth,
} from '../../middleware/auth.js';
import { createAuthRateLimiter } from '../../middleware/rateLimit.js';
import { validateRequest } from '../../middleware/validate.js';
import type { IEmailProvider } from '../../services/email/email.provider.js';
import {
  acceptInvite,
  confirmPasswordReset,
  loginWithPassword,
  logoutSession,
  requestPasswordReset,
  rotateRefreshSession,
} from './auth.service.js';

function setAuthCookies(
  res: Response,
  names: ReturnType<typeof getCookieNames>,
  tokens: { accessToken: string; refreshToken: string },
): void {
  res.cookie(names.accessName, tokens.accessToken, {
    httpOnly: true,
    secure: names.secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000,
  });
  res.cookie(names.refreshName, tokens.refreshToken, {
    httpOnly: true,
    secure: names.secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response, names: ReturnType<typeof getCookieNames>): void {
  res.clearCookie(names.accessName, { path: '/', httpOnly: true, secure: names.secure, sameSite: 'lax' });
  res.clearCookie(names.refreshName, { path: '/', httpOnly: true, secure: names.secure, sameSite: 'lax' });
}

export function createAuthRouter(deps: { env: AppEnv; emailProvider: IEmailProvider }): IRouter {
  const router = Router();
  const authLimiter = createAuthRateLimiter(30);
  const appBaseUrl = deps.env.CORS_ORIGINS.split(',')[0]?.trim() || 'http://localhost:3000';

  router.post(
    '/login',
    authLimiter,
    validateRequest({ body: LoginInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof LoginInputSchema.parse>;
      const result = await loginWithPassword({
        email: body.email,
        password: body.password,
        env: deps.env,
        requestId: req.requestId,
        ip: req.ip,
      });
      setAuthCookies(res, getCookieNames(req, deps.env), result);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ user: result.user });
    },
  );

  router.post('/refresh', async (req, res) => {
    const refreshToken = extractRefreshCookie(req);
    if (!refreshToken) {
      res.status(401).json({
        code: 'NO_REFRESH_TOKEN',
        message: 'Refresh cookie missing',
        requestId: req.requestId,
      });
      return;
    }
    const result = await rotateRefreshSession({
      refreshToken,
      env: deps.env,
      requestId: req.requestId,
      ip: req.ip,
    });
    setAuthCookies(res, getCookieNames(req, deps.env), result);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ user: result.user });
  });

  router.post('/logout', async (req, res) => {
    const refreshToken = extractRefreshCookie(req);
    await logoutSession({ refreshToken, env: deps.env });
    clearAuthCookies(res, getCookieNames(req, deps.env));

    // Preserve browser storage (IndexedDB check-in queue) unless explicitly requested to purge
    const purgeStorage = req.query.clearStorage === 'true';
    res.setHeader(
      'Clear-Site-Data',
      purgeStorage ? '"cookies", "storage", "cache"' : '"cookies", "cache"',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ user: req.authUser });
  });

  router.post(
    '/accept-invite',
    authLimiter,
    validateRequest({ body: AcceptInviteInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof AcceptInviteInputSchema.parse>;
      const user = await acceptInvite({
        token: body.token,
        password: body.password,
        env: deps.env,
        requestId: req.requestId,
        ip: req.ip,
      });
      res.status(200).json({ user });
    },
  );

  router.post(
    '/password-reset/request',
    authLimiter,
    validateRequest({ body: PasswordResetRequestSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof PasswordResetRequestSchema.parse>;
      const result = await requestPasswordReset({
        email: body.email,
        env: deps.env,
        emailProvider: deps.emailProvider,
        appBaseUrl,
        requestId: req.requestId,
        ip: req.ip,
      });
      res.status(200).json(result);
    },
  );

  router.post(
    '/password-reset/confirm',
    authLimiter,
    validateRequest({ body: PasswordResetConfirmSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof PasswordResetConfirmSchema.parse>;
      const result = await confirmPasswordReset({
        token: body.token,
        password: body.password,
        env: deps.env,
        requestId: req.requestId,
        ip: req.ip,
      });
      res.status(200).json(result);
    },
  );

  return router;
}
