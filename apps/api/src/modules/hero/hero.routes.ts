import { Router, type IRouter } from 'express';
import {
  HeroConfigSchema,
  HeroSpotlightSchema,
  UpdateHeroSpotlightSchema,
} from '@naffs/shared';
import { requireAuth } from '../../middleware/auth.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { buildAuditContext } from '../audit/audit.service.js';
import {
  approveHeroSpotlight,
  archiveHeroSpotlight,
  createHeroSpotlight,
  getHeroConfig,
  getPublicHero,
  listSpotlightsAdmin,
  updateHeroSpotlight,
  upsertHeroConfig,
} from './hero.service.js';

export function createPublicHeroRouter(): IRouter {
  const router = Router();

  router.get('/hero', async (_req, res) => {
    const hero = await getPublicHero(new Date());
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.status(200).json(hero);
  });

  return router;
}

export function createAdminHeroRouter(): IRouter {
  const router = Router();
  router.use(requireAuth);

  router.get('/config', requirePermission('hero:write'), async (_req, res) => {
    const config = await getHeroConfig();
    res.status(200).json({ config });
  });

  router.put(
    '/config',
    requirePermission('hero:write'),
    validateRequest({ body: HeroConfigSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof HeroConfigSchema.parse>;
      const config = await upsertHeroConfig(input, buildAuditContext(req));
      res.status(200).json({ config });
    },
  );

  router.get('/spotlights', requirePermission('hero:write'), async (_req, res) => {
    const items = await listSpotlightsAdmin();
    res.status(200).json({ items });
  });

  router.post(
    '/spotlights',
    requirePermission('hero:write'),
    validateRequest({ body: HeroSpotlightSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof HeroSpotlightSchema.parse>;
      const spotlight = await createHeroSpotlight(input, buildAuditContext(req));
      res.status(201).json({ spotlight });
    },
  );

  router.patch(
    '/spotlights/:id',
    requirePermission('hero:write'),
    validateRequest({ body: UpdateHeroSpotlightSchema }),
    async (req, res) => {
      const patch = req.validated?.body as ReturnType<typeof UpdateHeroSpotlightSchema.parse>;
      const spotlight = await updateHeroSpotlight(
        String(req.params.id),
        patch,
        buildAuditContext(req),
      );
      res.status(200).json({ spotlight });
    },
  );

  router.post('/spotlights/:id/approve', requirePermission('hero:activate'), async (req, res) => {
    const spotlight = await approveHeroSpotlight(String(req.params.id), buildAuditContext(req));
    res.status(200).json({ spotlight });
  });

  router.post('/spotlights/:id/archive', requirePermission('hero:activate'), async (req, res) => {
    const spotlight = await archiveHeroSpotlight(String(req.params.id), buildAuditContext(req));
    res.status(200).json({ spotlight });
  });

  return router;
}
