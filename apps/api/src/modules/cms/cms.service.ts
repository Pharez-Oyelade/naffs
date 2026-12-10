import mongoose from 'mongoose';
import {
  DEFAULT_ABOUT_BLOCKS,
  DEFAULT_HOME_BLOCKS,
  DEFAULT_LEADERSHIP_BLOCKS,
  DEFAULT_SITE_SETTINGS,
  type CmsBlock,
  type CmsPageInput,
  type SiteSettingsInput,
} from '@naffs/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAudit } from '../audit/audit.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import { CmsPageModel, SiteSettingsModel } from './cms.model.js';

const BUILTIN_PAGE_FALLBACKS: Record<
  string,
  { title: string; description: string; blocks: CmsBlock[]; isPlaceholderSample: boolean }
> = {
  home: {
    title: 'Home',
    description: 'National Fellowship of Foursquare Students digital platform.',
    blocks: DEFAULT_HOME_BLOCKS,
    isPlaceholderSample: true,
  },
  about: {
    title: 'About NaFFS',
    description: 'Mission, history, and campus fellowship overview.',
    blocks: DEFAULT_ABOUT_BLOCKS,
    isPlaceholderSample: true,
  },
  leadership: {
    title: 'National Leadership',
    description: 'National Executive Council and Secretariat leadership profiles.',
    blocks: DEFAULT_LEADERSHIP_BLOCKS,
    isPlaceholderSample: true,
  },
};

export async function getSiteSettings(): Promise<SiteSettingsInput> {
  const existing = await SiteSettingsModel.findOne({ key: 'default' }).lean();
  if (!existing) {
    return DEFAULT_SITE_SETTINGS;
  }

  return {
    organizationName: existing.organizationName,
    shortName: existing.shortName,
    tagline: existing.tagline ?? undefined,
    contactEmail: existing.contactEmail ?? undefined,
    contactPhone: existing.contactPhone ?? undefined,
    navLinks: (existing.navLinks ?? []).map((l) => ({ label: l.label, href: l.href })),
    footerLinks: (existing.footerLinks ?? []).map((l) => ({ label: l.label, href: l.href })),
    socials: {
      instagram: existing.socials?.instagram ?? undefined,
      youtube: existing.socials?.youtube ?? undefined,
      facebook: existing.socials?.facebook ?? undefined,
      x: existing.socials?.x ?? undefined,
      telegram: existing.socials?.telegram ?? undefined,
    },
  };
}

export async function upsertSiteSettings(input: SiteSettingsInput, audit: AuditActorCtx) {
  const updatedBy =
    audit.actorId && mongoose.isValidObjectId(audit.actorId)
      ? new mongoose.Types.ObjectId(audit.actorId)
      : null;

  await SiteSettingsModel.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        organizationName: input.organizationName,
        shortName: input.shortName,
        tagline: input.tagline ?? null,
        contactEmail: input.contactEmail ?? null,
        contactPhone: input.contactPhone ?? null,
        navLinks: input.navLinks,
        footerLinks: input.footerLinks,
        socials: {
          instagram: input.socials.instagram ?? null,
          youtube: input.socials.youtube ?? null,
          facebook: input.socials.facebook ?? null,
          x: input.socials.x ?? null,
          telegram: input.socials.telegram ?? null,
        },
        updatedBy,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'cms.settings_updated',
    entity: 'siteSettings',
    entityId: 'default',
    diff: { organizationName: input.organizationName, navCount: input.navLinks.length },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return getSiteSettings();
}

export async function listCmsPagesAdmin() {
  return CmsPageModel.find()
    .select('slug title description status isPlaceholderSample publishedAt updatedAt')
    .sort({ slug: 1 })
    .lean();
}

export async function listPublishedPageSlugs() {
  const docs = await CmsPageModel.find({ status: 'published' })
    .select('slug updatedAt publishedAt')
    .sort({ slug: 1 })
    .lean();
  return docs.map((d) => ({
    slug: d.slug,
    updatedAt: d.updatedAt,
    publishedAt: d.publishedAt,
  }));
}

export async function getCmsPageAdmin(slug: string) {
  const doc = await CmsPageModel.findOne({ slug }).lean();
  if (doc) return doc;

  const fallback = BUILTIN_PAGE_FALLBACKS[slug];
  if (!fallback) {
    throw new AppError(404, 'PAGE_NOT_FOUND', `CMS page "${slug}" not found`);
  }

  return {
    slug,
    title: fallback.title,
    description: fallback.description,
    draftBlocks: fallback.blocks,
    publishedBlocks: fallback.blocks,
    status: 'draft' as const,
    isPlaceholderSample: fallback.isPlaceholderSample,
    publishedAt: null,
  };
}

export async function getPublicCmsPage(slug: string) {
  const doc = await CmsPageModel.findOne({ slug, status: 'published' }).lean();
  if (doc) {
    return {
      slug: doc.slug,
      title: doc.title,
      description: doc.description ?? undefined,
      blocks: (doc.publishedBlocks ?? []) as CmsBlock[],
      isPlaceholderSample: Boolean(doc.isPlaceholderSample),
      publishedAt: doc.publishedAt,
    };
  }

  const fallback = BUILTIN_PAGE_FALLBACKS[slug];
  if (fallback) {
    return {
      slug,
      title: fallback.title,
      description: fallback.description,
      blocks: fallback.blocks,
      isPlaceholderSample: fallback.isPlaceholderSample,
      publishedAt: null,
    };
  }

  throw new AppError(404, 'PAGE_NOT_FOUND', `Published page "${slug}" not found`);
}

export async function upsertCmsPageDraft(input: CmsPageInput, audit: AuditActorCtx) {
  const updatedBy =
    audit.actorId && mongoose.isValidObjectId(audit.actorId)
      ? new mongoose.Types.ObjectId(audit.actorId)
      : null;

  const updated = await CmsPageModel.findOneAndUpdate(
    { slug: input.slug },
    {
      $set: {
        title: input.title,
        description: input.description ?? null,
        draftBlocks: input.blocks,
        isPlaceholderSample: input.isPlaceholderSample,
        updatedBy,
      },
      $setOnInsert: {
        slug: input.slug,
        status: 'draft',
        publishedBlocks: [],
      },
    },
    { upsert: true, returnDocument: 'after' },
  ).lean();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'cms.page_draft_saved',
    entity: 'cmsPage',
    entityId: input.slug,
    diff: { title: input.title, blockCount: input.blocks.length },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return updated;
}

export async function publishCmsPage(slug: string, audit: AuditActorCtx) {
  const page = await CmsPageModel.findOne({ slug });
  if (!page) {
    throw new AppError(404, 'PAGE_NOT_FOUND', `CMS page "${slug}" not found`);
  }

  page.publishedBlocks = JSON.parse(JSON.stringify(page.draftBlocks));
  page.status = 'published';
  page.publishedAt = new Date();
  if (audit.actorId && mongoose.isValidObjectId(audit.actorId)) {
    page.updatedBy = new mongoose.Types.ObjectId(audit.actorId);
  }
  await page.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'cms.page_published',
    entity: 'cmsPage',
    entityId: slug,
    diff: { blockCount: page.publishedBlocks.length, publishedAt: page.publishedAt },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return page.toObject();
}

export async function unpublishCmsPage(slug: string, audit: AuditActorCtx) {
  const page = await CmsPageModel.findOne({ slug });
  if (!page) {
    throw new AppError(404, 'PAGE_NOT_FOUND', `CMS page "${slug}" not found`);
  }

  page.status = 'draft';
  await page.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'cms.page_unpublished',
    entity: 'cmsPage',
    entityId: slug,
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return page.toObject();
}
