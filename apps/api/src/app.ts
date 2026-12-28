import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { loadEnv, type AppEnv } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import {
  createCorsMiddleware,
  createSecurityHeadersMiddleware,
  fetchMetadataIsolation,
} from './middleware/security.js';
import { createAdminOverviewRouter } from './modules/admin/admin.overview.routes.js';
import { createAuditRouter } from './modules/audit/audit.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createCheckInRouter } from './modules/checkin/checkin.routes.js';
import { createAdminCmsRouter, createPublicCmsRouter } from './modules/cms/cms.routes.js';
import {
  createAdminEventsRouter,
  createPaystackWebhookRouter,
  createPublicEventsRouter,
} from './modules/events/events.routes.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createAdminHeroRouter, createPublicHeroRouter } from './modules/hero/hero.routes.js';
import { createAdminMediaRouter, createPublicMediaRouter } from './modules/media/media.routes.js';
import {
  createAudioStorageProvider,
  type IAudioStorageProvider,
} from './modules/media/storage/audioStorage.provider.js';
import { createAdminOrgsRouter, createPublicOrgsRouter } from './modules/orgs/orgs.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { createEd25519Signer, type Ed25519Signer } from './services/crypto/ed25519.js';
import {
  ConsolePreviewEmailProvider,
  type IEmailProvider,
} from './services/email/email.provider.js';

export interface AppDependencies {
  env?: AppEnv;
  signer?: Ed25519Signer;
  emailProvider?: IEmailProvider;
  storageProvider?: IAudioStorageProvider;
}

export function createApp(deps: AppDependencies = {}): {
  app: Express;
  env: AppEnv;
  signer: Ed25519Signer;
  emailProvider: IEmailProvider;
  storageProvider: IAudioStorageProvider;
} {
  const env = deps.env ?? loadEnv();
  const signer =
    deps.signer ??
    createEd25519Signer({
      keyId: env.ED25519_KEY_ID,
      privateKeyB64Url: env.ED25519_PRIVATE_KEY,
      publicKeyB64Url: env.ED25519_PUBLIC_KEY,
    });
  const emailProvider = deps.emailProvider ?? new ConsolePreviewEmailProvider();
  const storageProvider = deps.storageProvider ?? createAudioStorageProvider(env);

  const app = express();
  app.set('trust proxy', 1);

  app.use((req, _res, next) => {
    req.appEnv = env;
    next();
  });
  app.use(requestIdMiddleware);
  app.use(createSecurityHeadersMiddleware());
  app.use(createCorsMiddleware(env.CORS_ORIGINS));
  app.use(fetchMetadataIsolation);
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        // Preserve raw body buffer for HMAC-SHA512 webhook signature checks (Paystack)
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  // Public & Health API routes
  app.use('/api/v1', createHealthRouter());
  app.use('/api/v1/auth', createAuthRouter({ env, emailProvider }));
  app.use('/api/v1/orgs', createPublicOrgsRouter());
  app.use('/api/v1/public', createPublicCmsRouter());
  app.use('/api/v1/public', createPublicHeroRouter());
  app.use('/api/v1/public', createPublicEventsRouter({ env, signer, emailProvider }));
  app.use('/api/v1/public', createPublicMediaRouter({ env, storageProvider }));
  app.use('/api/v1/webhooks', createPaystackWebhookRouter({ env, signer, emailProvider }));

  // Protected Admin API routes
  app.use('/api/v1/admin/overview', createAdminOverviewRouter());
  app.use('/api/v1/admin/users', createUsersRouter({ env, emailProvider }));
  app.use('/api/v1/admin/orgs', createAdminOrgsRouter());
  app.use('/api/v1/admin/cms', createAdminCmsRouter());
  app.use('/api/v1/admin/hero', createAdminHeroRouter());
  app.use('/api/v1/admin/events', createAdminEventsRouter({ env, signer, emailProvider }));
  app.use('/api/v1/checkin', createCheckInRouter({ signer }));
  app.use('/api/v1/admin/media', createAdminMediaRouter({ env, storageProvider }));
  app.use('/api/v1/admin/audit-logs', createAuditRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, env, signer, emailProvider, storageProvider };
}
