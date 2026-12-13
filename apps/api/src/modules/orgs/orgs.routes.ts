import { Router, type IRouter } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  ConnectionRequestInputSchema,
  FellowshipInputSchema,
  FellowshipSubmissionInputSchema,
  InstitutionInputSchema,
  UpdateFellowshipInputSchema,
  UpdateInstitutionInputSchema,
} from '@naffs/shared';
import { requireAuth } from '../../middleware/auth.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { buildAuditContext } from '../audit/audit.service.js';
import { importOrgsFromCsv } from './orgs.csv.js';
import {
  approveFellowshipSubmission,
  assertScopedOrgAccess,
  createConnectionRequest,
  createFellowship,
  createFellowshipSubmission,
  createInstitution,
  getPublicFellowshipById,
  getPublicOrgsCoverage,
  listAdminConnectionRequests,
  listAdminFellowshipSubmissions,
  listFellowships,
  listInstitutions,
  listPublicInstitutionsIndex,
  listStates,
  rejectFellowshipSubmission,
  seedNigerianStates,
  updateConnectionRequestStatus,
  updateFellowship,
  updateInstitution,
} from './orgs.service.js';

const CsvImportBodySchema = z.object({
  csv: z.string().min(10).max(500_000),
});

const UpdateConnectionRequestStatusSchema = z.object({
  status: z.enum(['new', 'contacted', 'resolved']),
});

const ApproveSubmissionBodySchema = z.object({
  verify: z.boolean().optional(),
  reviewNote: z.string().trim().max(300).optional(),
});

const RejectSubmissionBodySchema = z.object({
  reviewNote: z.string().trim().max(300).optional(),
});

export function createPublicOrgsRouter(): IRouter {
  const router = Router();

  router.get('/states', async (_req, res) => {
    const items = await listStates();
    res.status(200).json({ items });
  });

  router.get('/coverage', async (_req, res) => {
    const coverage = await getPublicOrgsCoverage();
    res.status(200).json(coverage);
  });

  router.get('/institutions/index', async (req, res) => {
    const result = await listPublicInstitutionsIndex(
      typeof req.query.stateSlug === 'string' ? req.query.stateSlug : undefined,
    );
    res.status(200).json(result);
  });

  router.get('/institutions', async (req, res) => {
    const result = await listInstitutions({
      stateId: typeof req.query.stateId === 'string' ? req.query.stateId : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.status(200).json(result);
  });

  router.get('/fellowships', async (req, res) => {
    const result = await listFellowships({
      publicOnly: true,
      stateId: typeof req.query.stateId === 'string' ? req.query.stateId : undefined,
      stateSlug: typeof req.query.stateSlug === 'string' ? req.query.stateSlug : undefined,
      institutionId: typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined,
      verified:
        req.query.verified === 'true' ? true : req.query.verified === 'false' ? false : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.status(200).json(result);
  });

  router.get('/fellowships/:id', async (req, res) => {
    const fellowship = await getPublicFellowshipById(String(req.params.id));
    if (!fellowship) {
      res.status(404).json({ code: 'FELLOWSHIP_NOT_FOUND', message: 'Fellowship not found' });
      return;
    }
    res.status(200).json({ fellowship });
  });

  const publicFormLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please wait a few minutes and try again.',
    },
  });

  router.post(
    '/connection-requests',
    publicFormLimiter,
    validateRequest({ body: ConnectionRequestInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof ConnectionRequestInputSchema.parse>;
      const result = await createConnectionRequest(body);
      res.status(201).json({ request: result });
    },
  );

  router.post(
    '/submissions',
    publicFormLimiter,
    validateRequest({ body: FellowshipSubmissionInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof FellowshipSubmissionInputSchema.parse>;
      const result = await createFellowshipSubmission(body);
      res.status(201).json({ submission: result });
    },
  );

  return router;
}

export function createAdminOrgsRouter(): IRouter {
  const router = Router();
  router.use(requireAuth);

  router.get('/states', requirePermission('orgs:read'), async (_req, res) => {
    const items = await listStates();
    res.status(200).json({ items });
  });

  router.post(
    '/states/seed',
    requirePermission('orgs:write', () => 'national'),
    async (req, res) => {
      const result = await seedNigerianStates(buildAuditContext(req));
      res.status(200).json(result);
    },
  );

  router.get('/institutions', requirePermission('orgs:read'), async (req, res) => {
    const result = await listInstitutions({
      stateId: typeof req.query.stateId === 'string' ? req.query.stateId : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.status(200).json(result);
  });

  router.post(
    '/institutions',
    validateRequest({ body: InstitutionInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof InstitutionInputSchema.parse>;
      assertScopedOrgAccess(req.authUser!.roles, 'orgs:write', { stateId: body.stateId });
      if (body.verified) {
        assertScopedOrgAccess(req.authUser!.roles, 'orgs:verify', { stateId: body.stateId });
      }
      const created = await createInstitution(body, buildAuditContext(req));
      res.status(201).json({ institution: created });
    },
  );

  router.patch(
    '/institutions/:id',
    validateRequest({ body: UpdateInstitutionInputSchema }),
    async (req, res) => {
      const patch = req.validated?.body as ReturnType<typeof UpdateInstitutionInputSchema.parse>;
      const updated = await updateInstitution(
        String(req.params.id),
        patch,
        req.authUser!.roles,
        buildAuditContext(req),
      );
      res.status(200).json({ institution: updated });
    },
  );

  router.get('/fellowships', requirePermission('orgs:read'), async (req, res) => {
    const result = await listFellowships({
      publicOnly: false,
      stateId: typeof req.query.stateId === 'string' ? req.query.stateId : undefined,
      institutionId: typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined,
      verified:
        req.query.verified === 'true' ? true : req.query.verified === 'false' ? false : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.status(200).json(result);
  });

  router.post(
    '/fellowships',
    validateRequest({ body: FellowshipInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof FellowshipInputSchema.parse>;
      assertScopedOrgAccess(req.authUser!.roles, 'orgs:write', {
        stateId: body.stateId,
        institutionId: body.institutionId,
      });
      if (body.verified) {
        assertScopedOrgAccess(req.authUser!.roles, 'orgs:verify', {
          stateId: body.stateId,
          institutionId: body.institutionId,
        });
      }
      const created = await createFellowship(body, buildAuditContext(req));
      res.status(201).json({ fellowship: created });
    },
  );

  router.patch(
    '/fellowships/:id',
    validateRequest({ body: UpdateFellowshipInputSchema }),
    async (req, res) => {
      const patch = req.validated?.body as ReturnType<typeof UpdateFellowshipInputSchema.parse>;
      const updated = await updateFellowship(
        String(req.params.id),
        patch,
        req.authUser!.roles,
        buildAuditContext(req),
      );
      res.status(200).json({ fellowship: updated });
    },
  );

  router.post(
    '/import-csv',
    requirePermission('orgs:write', () => 'national'),
    validateRequest({ body: CsvImportBodySchema }),
    async (req, res) => {
      const { csv } = req.validated?.body as ReturnType<typeof CsvImportBodySchema.parse>;
      const summary = await importOrgsFromCsv(csv, buildAuditContext(req));
      res.status(200).json(summary);
    },
  );

  router.get('/connection-requests', requirePermission('orgs:read'), async (req, res) => {
    const result = await listAdminConnectionRequests({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.status(200).json(result);
  });

  router.patch(
    '/connection-requests/:id',
    requirePermission('orgs:write'),
    validateRequest({ body: UpdateConnectionRequestStatusSchema }),
    async (req, res) => {
      const { status } = req.validated?.body as ReturnType<
        typeof UpdateConnectionRequestStatusSchema.parse
      >;
      const updated = await updateConnectionRequestStatus(
        String(req.params.id),
        status,
        buildAuditContext(req),
      );
      res.status(200).json({ request: updated });
    },
  );

  router.get('/submissions', requirePermission('orgs:read'), async (req, res) => {
    const result = await listAdminFellowshipSubmissions({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.status(200).json(result);
  });

  router.post(
    '/submissions/:id/approve',
    requirePermission('orgs:write'),
    validateRequest({ body: ApproveSubmissionBodySchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof ApproveSubmissionBodySchema.parse>;
      const result = await approveFellowshipSubmission(
        String(req.params.id),
        body,
        buildAuditContext(req),
      );
      res.status(200).json(result);
    },
  );

  router.post(
    '/submissions/:id/reject',
    requirePermission('orgs:write'),
    validateRequest({ body: RejectSubmissionBodySchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof RejectSubmissionBodySchema.parse>;
      const result = await rejectFellowshipSubmission(
        String(req.params.id),
        body.reviewNote,
        buildAuditContext(req),
      );
      res.status(200).json(result);
    },
  );

  return router;
}
