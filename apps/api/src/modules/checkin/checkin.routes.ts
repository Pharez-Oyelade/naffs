import { Router, type IRouter } from 'express';
import { CheckInSyncBatchSchema, ResolveCheckInConflictSchema } from '@naffs/shared';
import { requireAuth } from '../../middleware/auth.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import type { Ed25519Signer } from '../../services/crypto/ed25519.js';
import { buildAuditContext } from '../audit/audit.service.js';
import {
  getEventAttendanceReport,
  getEventRosterSnapshot,
  listCheckInEvents,
  resolveCheckInConflict,
  syncCheckInBatch,
} from './checkin.service.js';

export function createCheckInRouter(deps: { signer: Ed25519Signer }): IRouter {
  const router = Router();
  router.use(requireAuth);

  router.get('/events', requirePermission('checkin:scan'), async (_req, res) => {
    const result = await listCheckInEvents();
    res.status(200).json(result);
  });

  router.get(
    '/events/:eventId/roster',
    requirePermission('checkin:scan'),
    async (req, res) => {
      const payload = await getEventRosterSnapshot(String(req.params.eventId), deps.signer);
      res.status(200).json(payload);
    },
  );

  router.post(
    '/sync-batch',
    requirePermission('checkin:scan'),
    validateRequest({ body: CheckInSyncBatchSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof CheckInSyncBatchSchema.parse>;
      const result = await syncCheckInBatch(body.scans, buildAuditContext(req), deps);
      res.status(200).json(result);
    },
  );

  router.get(
    '/events/:eventId/report',
    requirePermission('checkin:scan'),
    async (req, res) => {
      const report = await getEventAttendanceReport(String(req.params.eventId));
      res.status(200).json(report);
    },
  );

  router.patch(
    '/:checkInId/resolve',
    requirePermission('checkin:override'),
    validateRequest({ body: ResolveCheckInConflictSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof ResolveCheckInConflictSchema.parse>;
      const result = await resolveCheckInConflict(
        String(req.params.checkInId),
        body,
        buildAuditContext(req),
      );
      res.status(200).json(result);
    },
  );

  return router;
}
