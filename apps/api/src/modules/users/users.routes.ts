import { Router, type IRouter } from 'express';
import {
  InviteUserInputSchema,
  PaginationQuerySchema,
  UpdateUserInputSchema,
} from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import type { IEmailProvider } from '../../services/email/email.provider.js';
import { buildAuditContext } from '../audit/audit.service.js';
import { inviteUser, listUsers, updateUser } from './user.service.js';

export function createUsersRouter(deps: { env: AppEnv; emailProvider: IEmailProvider }): IRouter {
  const router = Router();
  const appBaseUrl = deps.env.CORS_ORIGINS.split(',')[0]?.trim() || 'http://localhost:3000';

  router.use(requireAuth, requirePermission('users:manage'));

  router.get('/', validateRequest({ query: PaginationQuerySchema }), async (req, res) => {
    const query = req.validated?.query as ReturnType<typeof PaginationQuerySchema.parse>;
    const result = await listUsers(query);
    res.status(200).json(result);
  });

  router.post(
    '/invite',
    validateRequest({ body: InviteUserInputSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof InviteUserInputSchema.parse>;
      const result = await inviteUser({
        input,
        env: deps.env,
        emailProvider: deps.emailProvider,
        appBaseUrl,
        audit: buildAuditContext(req),
      });
      res.status(201).json(result);
    },
  );

  router.patch(
    '/:id',
    validateRequest({ body: UpdateUserInputSchema }),
    async (req, res) => {
      const patch = req.validated?.body as ReturnType<typeof UpdateUserInputSchema.parse>;
      const userId = String(req.params.id);
      const updated = await updateUser({
        userId,
        patch,
        audit: buildAuditContext(req),
      });
      res.status(200).json({ user: updated });
    },
  );

  return router;
}
