import mongoose from 'mongoose';
import {
  DEFAULT_HERO_CONFIG,
  type HeroConfig,
  type HeroSpotlight,
  type UpdateHeroSpotlightInput,
} from '@naffs/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAudit } from '../audit/audit.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import { HeroConfigModel, HeroSpotlightModel } from './hero.model.js';

/**
 * Pure half-open interval overlap check: [startA, endA) overlaps [startB, endB)
 * iff startA < endB && endA > startB. Back-to-back schedules (endA === startB) are allowed.
 */
export function intervalsOverlap(
  a: { startAt: Date; endAt: Date },
  b: { startAt: Date; endAt: Date },
): boolean {
  return a.startAt.getTime() < b.endAt.getTime() && a.endAt.getTime() > b.startAt.getTime();
}

export function isSpotlightActiveAt(
  spotlight: { status: string; startAt: Date; endAt: Date },
  now: Date = new Date(),
): boolean {
  const ts = now.getTime();
  return (
    spotlight.status === 'approved' &&
    spotlight.startAt.getTime() <= ts &&
    ts < spotlight.endAt.getTime()
  );
}

export async function getHeroConfig(): Promise<HeroConfig> {
  const doc = await HeroConfigModel.findOne({ key: 'default' }).lean();
  if (!doc) {
    return DEFAULT_HERO_CONFIG;
  }

  return {
    eyebrow: doc.eyebrow ?? undefined,
    headline: doc.headline,
    subheadline: doc.subheadline,
    primaryCta: { label: doc.primaryCta.label, href: doc.primaryCta.href },
    secondaryCta: doc.secondaryCta
      ? { label: doc.secondaryCta.label, href: doc.secondaryCta.href }
      : undefined,
    media: doc.media
      ? {
          publicId: doc.media.publicId,
          width: doc.media.width,
          height: doc.media.height,
          altText: doc.media.altText,
          caption: doc.media.caption ?? undefined,
        }
      : undefined,
    slides: Array.isArray(doc.slides)
      ? doc.slides.map((s) => ({
          id: s.id,
          image: {
            publicId: s.image.publicId,
            width: s.image.width,
            height: s.image.height,
            altText: s.image.altText,
            caption: s.image.caption ?? undefined,
          },
        }))
      : [],
  };
}

export async function upsertHeroConfig(input: HeroConfig, audit: AuditActorCtx) {
  const updatedBy =
    audit.actorId && mongoose.isValidObjectId(audit.actorId)
      ? new mongoose.Types.ObjectId(audit.actorId)
      : null;

  await HeroConfigModel.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        eyebrow: input.eyebrow ?? null,
        headline: input.headline,
        subheadline: input.subheadline,
        primaryCta: input.primaryCta,
        secondaryCta: input.secondaryCta ?? null,
        media: input.media
          ? {
              publicId: input.media.publicId,
              width: input.media.width,
              height: input.media.height,
              altText: input.media.altText,
              caption: input.media.caption ?? null,
            }
          : null,
        slides: (input.slides ?? []).map((s) => ({
          id: s.id,
          image: {
            publicId: s.image.publicId,
            width: s.image.width,
            height: s.image.height,
            altText: s.image.altText,
            caption: s.image.caption ?? null,
          },
        })),
        updatedBy,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'hero.config_updated',
    entity: 'heroConfig',
    entityId: 'default',
    diff: {
      headline: input.headline,
      hasMedia: Boolean(input.media),
      slideCount: input.slides?.length ?? 0,
    },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return getHeroConfig();
}

export async function listSpotlightsAdmin() {
  return HeroSpotlightModel.find().sort({ startAt: -1 }).lean();
}

async function assertNoApprovedOverlap(
  window: { startAt: Date; endAt: Date },
  excludeId?: string,
): Promise<void> {
  const filter: Record<string, unknown> = {
    status: 'approved',
    startAt: { $lt: window.endAt },
    endAt: { $gt: window.startAt },
  };
  if (excludeId && mongoose.isValidObjectId(excludeId)) {
    filter._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
  }

  const conflict = await HeroSpotlightModel.findOne(filter).lean();
  if (conflict) {
    throw new AppError(
      409,
      'SPOTLIGHT_SCHEDULE_OVERLAP',
      `Schedule overlaps with approved spotlight "${conflict.title}" (${conflict.startAt.toISOString()} – ${conflict.endAt.toISOString()})`,
      { conflictingSpotlightId: String(conflict._id) },
    );
  }
}

export async function createHeroSpotlight(input: HeroSpotlight, audit: AuditActorCtx) {
  const createdBy =
    audit.actorId && mongoose.isValidObjectId(audit.actorId)
      ? new mongoose.Types.ObjectId(audit.actorId)
      : null;

  // Always start in draft — activation strictly requires hero:activate via /approve
  const created = await HeroSpotlightModel.create({
    title: input.title,
    badge: input.badge ?? null,
    summary: input.summary ?? null,
    posterImage: {
      publicId: input.posterImage.publicId,
      width: input.posterImage.width,
      height: input.posterImage.height,
      altText: input.posterImage.altText,
      caption: input.posterImage.caption ?? null,
    },
    mobilePosterImage: input.mobilePosterImage
      ? {
          publicId: input.mobilePosterImage.publicId,
          width: input.mobilePosterImage.width,
          height: input.mobilePosterImage.height,
          altText: input.mobilePosterImage.altText,
          caption: input.mobilePosterImage.caption ?? null,
        }
      : null,
    announcementBarText: input.announcementBarText ?? null,
    cta: input.cta,
    linkedEventId: input.linkedEventId ?? null,
    startAt: input.startAt,
    endAt: input.endAt,
    status: 'draft',
    createdBy,
  });

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'hero.spotlight_created',
    entity: 'heroSpotlight',
    entityId: String(created._id),
    diff: { title: created.title, startAt: created.startAt, endAt: created.endAt },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return created.toObject();
}

export async function updateHeroSpotlight(
  id: string,
  patch: UpdateHeroSpotlightInput,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid spotlight id');
  }

  const spotlight = await HeroSpotlightModel.findById(id);
  if (!spotlight) {
    throw new AppError(404, 'SPOTLIGHT_NOT_FOUND', 'Hero spotlight not found');
  }

  const nextStart = patch.startAt ?? spotlight.startAt;
  const nextEnd = patch.endAt ?? spotlight.endAt;
  if (nextEnd <= nextStart) {
    throw new AppError(400, 'INVALID_SCHEDULE', 'endAt must be after startAt');
  }

  // Editing an already-approved spotlight checks overlap or requires re-approval
  if (spotlight.status === 'approved') {
    await assertNoApprovedOverlap({ startAt: nextStart, endAt: nextEnd }, String(spotlight._id));
  }

  if (patch.title !== undefined) spotlight.title = patch.title;
  if (patch.badge !== undefined) spotlight.badge = patch.badge;
  if (patch.summary !== undefined) spotlight.summary = patch.summary;
  if (patch.posterImage !== undefined) {
    spotlight.posterImage = {
      ...patch.posterImage,
      caption: patch.posterImage.caption ?? null,
    };
  }
  if (patch.mobilePosterImage !== undefined) {
    spotlight.mobilePosterImage = {
      ...patch.mobilePosterImage,
      caption: patch.mobilePosterImage.caption ?? null,
    };
  }
  if (patch.announcementBarText !== undefined) {
    spotlight.announcementBarText = patch.announcementBarText;
  }
  if (patch.cta !== undefined) spotlight.cta = patch.cta;
  if (patch.linkedEventId !== undefined) spotlight.linkedEventId = patch.linkedEventId;
  spotlight.startAt = nextStart;
  spotlight.endAt = nextEnd;

  await spotlight.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'hero.spotlight_updated',
    entity: 'heroSpotlight',
    entityId: String(spotlight._id),
    diff: { title: spotlight.title, startAt: spotlight.startAt, endAt: spotlight.endAt },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return spotlight.toObject();
}

export async function approveHeroSpotlight(id: string, audit: AuditActorCtx) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid spotlight id');
  }

  const spotlight = await HeroSpotlightModel.findById(id);
  if (!spotlight) {
    throw new AppError(404, 'SPOTLIGHT_NOT_FOUND', 'Hero spotlight not found');
  }

  await assertNoApprovedOverlap(
    { startAt: spotlight.startAt, endAt: spotlight.endAt },
    String(spotlight._id),
  );

  spotlight.status = 'approved';
  spotlight.approvedAt = new Date();
  if (audit.actorId && mongoose.isValidObjectId(audit.actorId)) {
    spotlight.approvedBy = new mongoose.Types.ObjectId(audit.actorId);
  }
  await spotlight.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'hero.spotlight_approved',
    entity: 'heroSpotlight',
    entityId: String(spotlight._id),
    diff: { title: spotlight.title, startAt: spotlight.startAt, endAt: spotlight.endAt },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return spotlight.toObject();
}

export async function archiveHeroSpotlight(id: string, audit: AuditActorCtx) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid spotlight id');
  }

  const spotlight = await HeroSpotlightModel.findById(id);
  if (!spotlight) {
    throw new AppError(404, 'SPOTLIGHT_NOT_FOUND', 'Hero spotlight not found');
  }

  spotlight.status = 'archived';
  await spotlight.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'hero.spotlight_archived',
    entity: 'heroSpotlight',
    entityId: String(spotlight._id),
    diff: { title: spotlight.title },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return spotlight.toObject();
}

export async function getPublicHero(now: Date = new Date()) {
  const [config, activeSpotlight] = await Promise.all([
    getHeroConfig(),
    HeroSpotlightModel.findOne({
      status: 'approved',
      startAt: { $lte: now },
      endAt: { $gt: now },
    })
      .sort({ startAt: -1 })
      .lean(),
  ]);

  return {
    config,
    activeSpotlight: activeSpotlight
      ? {
          id: String(activeSpotlight._id),
          title: activeSpotlight.title,
          badge: activeSpotlight.badge ?? undefined,
          summary: activeSpotlight.summary ?? undefined,
          posterImage: {
            publicId: activeSpotlight.posterImage.publicId,
            width: activeSpotlight.posterImage.width,
            height: activeSpotlight.posterImage.height,
            altText: activeSpotlight.posterImage.altText,
            caption: activeSpotlight.posterImage.caption ?? undefined,
          },
          mobilePosterImage: activeSpotlight.mobilePosterImage
            ? {
                publicId: activeSpotlight.mobilePosterImage.publicId,
                width: activeSpotlight.mobilePosterImage.width,
                height: activeSpotlight.mobilePosterImage.height,
                altText: activeSpotlight.mobilePosterImage.altText,
                caption: activeSpotlight.mobilePosterImage.caption ?? undefined,
              }
            : undefined,
          announcementBarText: activeSpotlight.announcementBarText ?? undefined,
          cta: { label: activeSpotlight.cta.label, href: activeSpotlight.cta.href },
          linkedEventId: activeSpotlight.linkedEventId ?? undefined,
          startAt: activeSpotlight.startAt,
          endAt: activeSpotlight.endAt,
        }
      : null,
    evaluatedAt: now.toISOString(),
  };
}
