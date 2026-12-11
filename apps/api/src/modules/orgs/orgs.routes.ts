import { Router, type IRouter } from 'express';
import { z } from 'zod';
import {
  FellowshipInputSchema,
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
  assertScopedOrgAccess,
  createFellowship,
  createInstitution,
  getPublicOrgsCoverage,
  listFellowships,
  listInstitutions,
  listPublicInstitutionsIndex,
  listStates,
  seedNigerianStates,
  updateFellowship,
  updateInstitution,
} from './orgs.service.js';

const CsvImportBodySchema = z.object({
  csv: z.string().min(10).max(500_000),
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

  return router;
}
