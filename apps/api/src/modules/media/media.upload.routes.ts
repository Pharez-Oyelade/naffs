import { Router, type IRouter } from 'express';
import { CloudinarySignUploadSchema, hasPermission } from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { validateRequest } from '../../middleware/validate.js';
import { buildAuditContext } from '../audit/audit.service.js';
import { createSignedCloudinaryUpload } from './cloudinary.service.js';

export function createAdminMediaUploadRouter(deps: { env: AppEnv }): IRouter {
  const router = Router();
  router.use(requireAuth);

  router.post(
    '/sign-upload',
    validateRequest({ body: CloudinarySignUploadSchema }),
    async (req, res, next) => {
      const roles = req.authUser!.roles;
      const canUpload =
        hasPermission(roles, 'media:write') ||
        hasPermission(roles, 'hero:write') ||
        hasPermission(roles, 'events:write') ||
        hasPermission(roles, 'orgs:write');

      if (!canUpload) {
        next(new AppError(403, 'FORBIDDEN', 'Missing permission to request signed image uploads'));
        return;
      }

      const input = req.validated?.body as ReturnType<typeof CloudinarySignUploadSchema.parse>;
      const signed = await createSignedCloudinaryUpload({
        input,
        env: deps.env,
        audit: buildAuditContext(req),
      });
      res.status(200).json(signed);
    },
  );

  return router;
}
