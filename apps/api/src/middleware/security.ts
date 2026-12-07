import cors from 'cors';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler.js';

const WEBHOOK_EXEMPT_PREFIXES = ['/api/v1/webhooks/paystack'];

export function createCorsMiddleware(corsOriginsCsv: string) {
  const allowedOrigins = new Set(
    corsOriginsCsv
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );

  return cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new AppError(403, 'CORS_ORIGIN_DENIED', 'Origin is not in the CORS allowlist'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
  });
}

export function createSecurityHeadersMiddleware() {
  return [
    helmet({
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: false,
    }),
    (_req: Request, res: Response, next: NextFunction): void => {
      res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(), microphone=()');
      next();
    },
  ];
}

/**
 * Fetch Metadata (Sec-Fetch-*) resource isolation for mutating requests.
 * Rejects unexpected cross-site state changes before auth/session checks while
 * explicitly exempting external server-to-server payment webhooks (verified via HMAC).
 */
export function fetchMetadataIsolation(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Vary', 'Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site');

  if (WEBHOOK_EXEMPT_PREFIXES.some((prefix) => req.path.startsWith(prefix))) {
    next();
    return;
  }

  const site = req.header('sec-fetch-site');
  if (!site) {
    next();
    return;
  }

  if (site === 'same-origin' || site === 'same-site' || site === 'none') {
    next();
    return;
  }

  const mode = req.header('sec-fetch-mode');
  const dest = req.header('sec-fetch-dest') ?? '';
  if (
    site === 'cross-site' &&
    mode === 'navigate' &&
    req.method === 'GET' &&
    dest !== 'object' &&
    dest !== 'embed'
  ) {
    next();
    return;
  }

  res.status(403).json({
    code: 'CROSS_SITE_REQUEST_BLOCKED',
    message: 'Cross-site request blocked by Fetch Metadata policy',
    requestId: req.requestId,
  });
}
