import { Router, type IRouter } from 'express';
import { AuditLogQuerySchema } from '@naffs/shared';
import { requireAuth } from '../../middleware/auth.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { listAuditLogs } from './audit.service.js';

export function createAuditRouter(): IRouter {
  const router = Router();

  router.get(
    '/',
    requireAuth,
    requirePermission('audit:read'),
    validateRequest({ query: AuditLogQuerySchema }),
    async (req, res) => {
      const query = req.validated?.query as ReturnType<typeof AuditLogQuerySchema.parse>;
      const result = await listAuditLogs(query);
      res.status(200).json(result);
    },
  );

  return router;
}
