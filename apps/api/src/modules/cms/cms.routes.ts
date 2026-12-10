import { Router, type IRouter } from 'express';
import { CmsPageSchema, SiteSettingsSchema } from '@naffs/shared';
import { requireAuth } from '../../middleware/auth.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { buildAuditContext } from '../audit/audit.service.js';
import {
  getCmsPageAdmin,
  getPublicCmsPage,
  getSiteSettings,
  listCmsPagesAdmin,
  listPublishedPageSlugs,
  publishCmsPage,
  unpublishCmsPage,
  upsertCmsPageDraft,
  upsertSiteSettings,
} from './cms.service.js';

export function createPublicCmsRouter(): IRouter {
  const router = Router();

  router.get('/site-settings', async (_req, res) => {
    const settings = await getSiteSettings();
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({ settings });
  });

  router.get('/pages', async (_req, res) => {
    const items = await listPublishedPageSlugs();
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({ items });
  });

  router.get('/pages/:slug', async (req, res) => {
    const slug = String(req.params.slug).trim().toLowerCase();
    const page = await getPublicCmsPage(slug);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({ page });
  });

  return router;
}

export function createAdminCmsRouter(): IRouter {
  const router = Router();
  router.use(requireAuth);

  router.get('/settings', requirePermission('cms:read'), async (_req, res) => {
    const settings = await getSiteSettings();
    res.status(200).json({ settings });
  });

  router.put(
    '/settings',
    requirePermission('cms:write'),
    validateRequest({ body: SiteSettingsSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof SiteSettingsSchema.parse>;
      const settings = await upsertSiteSettings(input, buildAuditContext(req));
      res.status(200).json({ settings });
    },
  );

  router.get('/pages', requirePermission('cms:read'), async (_req, res) => {
    const items = await listCmsPagesAdmin();
    res.status(200).json({ items });
  });

  router.get('/pages/:slug', requirePermission('cms:read'), async (req, res) => {
    const slug = String(req.params.slug).trim().toLowerCase();
    const page = await getCmsPageAdmin(slug);
    res.status(200).json({ page });
  });

  router.put(
    '/pages/:slug',
    requirePermission('cms:write'),
    validateRequest({ body: CmsPageSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof CmsPageSchema.parse>;
      const slug = String(req.params.slug).trim().toLowerCase();
      const page = await upsertCmsPageDraft({ ...body, slug }, buildAuditContext(req));
      res.status(200).json({ page });
    },
  );

  router.post('/pages/:slug/publish', requirePermission('cms:publish'), async (req, res) => {
    const slug = String(req.params.slug).trim().toLowerCase();
    const page = await publishCmsPage(slug, buildAuditContext(req));
    res.status(200).json({ page });
  });

  router.post('/pages/:slug/unpublish', requirePermission('cms:publish'), async (req, res) => {
    const slug = String(req.params.slug).trim().toLowerCase();
    const page = await unpublishCmsPage(slug, buildAuditContext(req));
    res.status(200).json({ page });
  });

  return router;
}
