import mongoose from 'mongoose';
import type {
  GalleryAlbumInput,
  GalleryAlbumUpdateInput,
  GalleryPhotoBatchCreateInput,
  GalleryPhotoBulkActionInput,
  GalleryPhotoCreateInput,
  GalleryPhotoUpdateInput,
  HighlightInput,
  HighlightUpdateInput,
  MediaStatus,
  SermonInput,
  SermonListQuery,
  SermonUpdateInput,
} from '@naffs/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAudit } from '../audit/audit.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import {
  GalleryAlbumModel,
  GalleryPhotoModel,
  HighlightModel,
  SermonModel,
  type GalleryAlbumDoc,
  type GalleryPhotoDoc,
  type HighlightDoc,
  type SermonDoc,
} from './media.model.js';
import type { IAudioStorageProvider } from './storage/audioStorage.provider.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toObjectIdIfValid(value: string | undefined): mongoose.Types.ObjectId | undefined {
  if (!value || !mongoose.isValidObjectId(value)) return undefined;
  return new mongoose.Types.ObjectId(value);
}

export interface SerializedSermon {
  id: string;
  slug: string;
  title: string;
  speaker: string;
  preachedAt: string;
  eventId: string | null;
  eventLabel: string | null;
  seriesTitle: string | null;
  summary: string | null;
  coverImage: SermonDoc['coverImage'] | null;
  audioAsset: SermonDoc['audioAsset'] | null;
  hasAudio: boolean;
  audioStreamUrl: string | null;
  audioDownloadUrl: string | null;
  audioSizeBytes: number | null;
  durationSec: number | null;
  allowDownload: boolean;
  featured: boolean;
  videoEmbedUrl: string | null;
  audioEmbedUrl: string | null;
  studyNotes: SermonDoc['studyNotes'] | null;
  transcript: string | null;
  tags: string[];
  status: MediaStatus;
  playCount: number;
  downloadCount: number;
  createdAt: string;
  updatedAt: string;
}

export function serializeSermon(doc: SermonDoc): SerializedSermon {
  const hasManagedAudio = Boolean(doc.audioAsset?.storageKey);
  const slugEncoded = encodeURIComponent(doc.slug);

  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title,
    speaker: doc.speaker,
    preachedAt: doc.preachedAt.toISOString(),
    eventId: doc.eventId ? String(doc.eventId) : null,
    eventLabel: doc.eventLabel ?? null,
    seriesTitle: doc.seriesTitle ?? null,
    summary: doc.summary ?? null,
    coverImage: doc.coverImage ?? null,
    audioAsset: doc.audioAsset ?? null,
    hasAudio: hasManagedAudio,
    audioStreamUrl: hasManagedAudio ? `/api/v1/public/media/sermons/${slugEncoded}/stream` : null,
    audioDownloadUrl:
      hasManagedAudio && doc.allowDownload
        ? `/api/v1/public/media/sermons/${slugEncoded}/download`
        : doc.allowDownload
          ? (doc.audioDownloadUrl ?? null)
          : null,
    audioSizeBytes: doc.audioAsset?.sizeBytes ?? null,
    durationSec: doc.audioAsset?.durationSec ?? doc.durationSec ?? null,
    allowDownload: doc.allowDownload,
    featured: doc.featured,
    videoEmbedUrl: doc.videoEmbedUrl ?? null,
    audioEmbedUrl: doc.audioEmbedUrl ?? null,
    studyNotes: doc.studyNotes ?? null,
    transcript: doc.transcript ?? null,
    tags: doc.tags ?? [],
    status: doc.status,
    playCount: doc.playCount ?? 0,
    downloadCount: doc.downloadCount ?? 0,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function normalizeSectionsList(sections: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of sections) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function appendSectionIfMissing(existing: readonly string[], section: string | undefined): string[] {
  const base = normalizeSectionsList(existing);
  const trimmed = section?.trim();
  if (!trimmed) return base;
  if (base.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
    return base;
  }
  return [...base, trimmed];
}

export function serializeAlbum(doc: GalleryAlbumDoc) {
  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title,
    eventId: doc.eventId ? String(doc.eventId) : null,
    eventLabel: doc.eventLabel ?? null,
    date: doc.date ? doc.date.toISOString() : null,
    description: doc.description ?? null,
    coverImage: doc.coverImage ?? null,
    sections: doc.sections ?? [],
    featured: doc.featured,
    status: doc.status,
    photoCount: doc.photoCount ?? 0,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializePhoto(doc: GalleryPhotoDoc, albumMeta?: { title: string; slug: string }) {
  return {
    id: String(doc._id),
    albumId: String(doc.albumId),
    albumTitle: albumMeta?.title ?? null,
    albumSlug: albumMeta?.slug ?? null,
    asset: doc.asset,
    section: doc.section ?? null,
    caption: doc.caption ?? doc.asset.caption ?? null,
    credit: doc.credit ?? null,
    sortOrder: doc.sortOrder ?? 0,
    featuredInHomeGallery: doc.featuredInHomeGallery ?? false,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeHighlight(doc: HighlightDoc) {
  return {
    id: String(doc._id),
    title: doc.title,
    kind: doc.kind,
    eventId: doc.eventId ? String(doc.eventId) : null,
    eventLabel: doc.eventLabel ?? null,
    coverImage: doc.coverImage,
    videoEmbedUrl: doc.videoEmbedUrl ?? null,
    albumId: doc.albumId ? String(doc.albumId) : null,
    quoteText: doc.quoteText ?? null,
    cta: doc.cta ?? null,
    featured: doc.featured,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/*                                  Sermons                                   */
/* -------------------------------------------------------------------------- */

export function slugifyCollectionLabel(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

export function resolveSermonCollectionLabel(doc: {
  eventLabel?: string | null;
  seriesTitle?: string | null;
}): string | null {
  return doc.eventLabel?.trim() || doc.seriesTitle?.trim() || null;
}

export interface SerializedSermonCollection {
  slug: string;
  title: string;
  subtitle: string | null;
  coverImage: SermonDoc['coverImage'] | null;
  sermonCount: number;
  audioCount: number;
  totalDurationSec: number;
  speakers: string[];
  latestPreachedAt: string;
}

export async function listSermons(
  query: SermonListQuery,
  options: { publicOnly: boolean },
) {
  const filter: Record<string, unknown> = {};
  if (options.publicOnly) {
    filter.status = 'published';
  } else if (query.status) {
    filter.status = query.status;
  }

  const andClauses: Record<string, unknown>[] = [];

  if (query.speaker) {
    andClauses.push({ speaker: new RegExp(`^${escapeRegex(query.speaker)}$`, 'i') });
  }
  if (query.event) {
    const evRx = new RegExp(`^${escapeRegex(query.event)}$`, 'i');
    andClauses.push({ $or: [{ eventLabel: evRx }, { seriesTitle: evRx }] });
  }
  if (query.series) {
    andClauses.push({ seriesTitle: new RegExp(`^${escapeRegex(query.series)}$`, 'i') });
  }
  if (query.tag) {
    andClauses.push({ tags: query.tag });
  }
  if (query.featured !== undefined) {
    andClauses.push({ featured: query.featured });
  }
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    andClauses.push({
      $or: [
        { title: rx },
        { speaker: rx },
        { eventLabel: rx },
        { seriesTitle: rx },
        { summary: rx },
        { tags: rx },
      ],
    });
  }

  if (andClauses.length > 0) {
    filter.$and = andClauses;
  }

  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const skip = (page - 1) * limit;

  let sortSpec: Record<string, 1 | -1>;
  switch (query.sort) {
    case 'oldest':
      sortSpec = { preachedAt: 1, createdAt: 1 };
      break;
    case 'event':
      sortSpec = { eventLabel: 1, preachedAt: -1, createdAt: -1 };
      break;
    case 'most_played':
      sortSpec = { playCount: -1, preachedAt: -1, createdAt: -1 };
      break;
    case 'newest':
    default:
      sortSpec = { featured: -1, preachedAt: -1, createdAt: -1 };
      break;
  }

  const [docs, total, speakers, eventsList, seriesList] = await Promise.all([
    SermonModel.find(filter).sort(sortSpec).skip(skip).limit(limit),
    SermonModel.countDocuments(filter),
    options.publicOnly
      ? SermonModel.distinct('speaker', { status: 'published' })
      : SermonModel.distinct('speaker'),
    options.publicOnly
      ? SermonModel.distinct('eventLabel', { status: 'published' })
      : SermonModel.distinct('eventLabel'),
    options.publicOnly
      ? SermonModel.distinct('seriesTitle', { status: 'published' })
      : SermonModel.distinct('seriesTitle'),
  ]);

  // Unified deduplicated collection/event labels (merging eventLabel + seriesTitle)
  const mergedCollections = new Map<string, string>();
  for (const label of [...(eventsList as string[]), ...(seriesList as string[])]) {
    const clean = (label ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!mergedCollections.has(key)) mergedCollections.set(key, clean);
  }

  return {
    items: docs.map(serializeSermon),
    facets: {
      speakers: (speakers as string[]).filter(Boolean).sort((a, b) => a.localeCompare(b)),
      events: Array.from(mergedCollections.values()).sort((a, b) => a.localeCompare(b)),
      series: (seriesList as string[]).filter(Boolean).sort((a, b) => a.localeCompare(b)),
    },
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function listPublicSermonCollections(): Promise<{
  items: SerializedSermonCollection[];
}> {
  const docs = await SermonModel.find({
    status: 'published',
    $or: [
      { eventLabel: { $exists: true, $nin: [null, ''] } },
      { seriesTitle: { $exists: true, $nin: [null, ''] } },
    ],
  }).sort({ preachedAt: -1, createdAt: -1 });

  const grouped = new Map<
    string,
    {
      slug: string;
      title: string;
      subtitle: string | null;
      coverImage: SermonDoc['coverImage'] | null;
      sermonCount: number;
      audioCount: number;
      totalDurationSec: number;
      speakers: Set<string>;
      latestPreachedAt: Date;
    }
  >();

  for (const doc of docs) {
    const label = resolveSermonCollectionLabel(doc);
    if (!label) continue;
    const slug = slugifyCollectionLabel(label);
    if (!slug) continue;

    const existing = grouped.get(slug);
    const dur = doc.audioAsset?.durationSec ?? doc.durationSec ?? 0;
    const hasAudio = Boolean(doc.audioAsset?.storageKey);
    const distinctSubtitle =
      doc.eventLabel?.trim() &&
      doc.seriesTitle?.trim() &&
      doc.eventLabel.trim().toLowerCase() !== doc.seriesTitle.trim().toLowerCase()
        ? doc.seriesTitle.trim()
        : null;

    if (!existing) {
      grouped.set(slug, {
        slug,
        title: label,
        subtitle: distinctSubtitle,
        coverImage: doc.coverImage ?? null,
        sermonCount: 1,
        audioCount: hasAudio ? 1 : 0,
        totalDurationSec: dur,
        speakers: new Set([doc.speaker]),
        latestPreachedAt: doc.preachedAt,
      });
    } else {
      existing.sermonCount += 1;
      if (hasAudio) existing.audioCount += 1;
      existing.totalDurationSec += dur;
      existing.speakers.add(doc.speaker);
      if (!existing.coverImage && doc.coverImage) {
        existing.coverImage = doc.coverImage;
      }
      if (!existing.subtitle && distinctSubtitle) {
        existing.subtitle = distinctSubtitle;
      }
      if (doc.preachedAt > existing.latestPreachedAt) {
        existing.latestPreachedAt = doc.preachedAt;
      }
    }
  }

  const items: SerializedSermonCollection[] = Array.from(grouped.values())
    .sort((a, b) => b.latestPreachedAt.getTime() - a.latestPreachedAt.getTime())
    .map((entry) => ({
      slug: entry.slug,
      title: entry.title,
      subtitle: entry.subtitle,
      coverImage: entry.coverImage,
      sermonCount: entry.sermonCount,
      audioCount: entry.audioCount,
      totalDurationSec: entry.totalDurationSec,
      speakers: Array.from(entry.speakers),
      latestPreachedAt: entry.latestPreachedAt.toISOString(),
    }));

  return { items };
}

export async function getPublicSermonCollectionBySlug(slug: string): Promise<{
  collection: SerializedSermonCollection;
  sermons: SerializedSermon[];
}> {
  const normalizedSlug = slug.trim().toLowerCase();
  const docs = await SermonModel.find({
    status: 'published',
    $or: [
      { eventLabel: { $exists: true, $nin: [null, ''] } },
      { seriesTitle: { $exists: true, $nin: [null, ''] } },
    ],
  }).sort({ preachedAt: 1, createdAt: 1 });

  const matching = docs.filter((doc) => {
    const label = resolveSermonCollectionLabel(doc);
    return label ? slugifyCollectionLabel(label) === normalizedSlug : false;
  });

  if (matching.length === 0) {
    throw new AppError(404, 'COLLECTION_NOT_FOUND', 'Sermon collection not found');
  }

  const first = matching[0]!;
  const title = resolveSermonCollectionLabel(first) ?? normalizedSlug;
  let coverImage: SermonDoc['coverImage'] | null = null;
  let subtitle: string | null = null;
  let audioCount = 0;
  let totalDurationSec = 0;
  const speakers = new Set<string>();
  let latestPreachedAt = first.preachedAt;

  for (const doc of matching) {
    if (!coverImage && doc.coverImage) coverImage = doc.coverImage;
    if (
      !subtitle &&
      doc.eventLabel?.trim() &&
      doc.seriesTitle?.trim() &&
      doc.eventLabel.trim().toLowerCase() !== doc.seriesTitle.trim().toLowerCase()
    ) {
      subtitle = doc.seriesTitle.trim();
    }
    if (doc.audioAsset?.storageKey) audioCount += 1;
    totalDurationSec += doc.audioAsset?.durationSec ?? doc.durationSec ?? 0;
    speakers.add(doc.speaker);
    if (doc.preachedAt > latestPreachedAt) latestPreachedAt = doc.preachedAt;
  }

  return {
    collection: {
      slug: normalizedSlug,
      title,
      subtitle,
      coverImage,
      sermonCount: matching.length,
      audioCount,
      totalDurationSec,
      speakers: Array.from(speakers),
      latestPreachedAt: latestPreachedAt.toISOString(),
    },
    sermons: matching.map(serializeSermon),
  };
}

export async function getSermonBySlug(slug: string, options: { publicOnly: boolean }) {
  const filter: Record<string, unknown> = { slug: slug.trim().toLowerCase() };
  if (options.publicOnly) filter.status = 'published';

  const doc = await SermonModel.findOne(filter);
  if (!doc) {
    throw new AppError(404, 'SERMON_NOT_FOUND', 'Sermon not found');
  }
  return doc;
}

export async function createSermon(params: {
  input: SermonInput;
  canPublish: boolean;
  audit: AuditActorCtx;
}) {
  if (params.input.status === 'published' && !params.canPublish) {
    throw new AppError(403, 'FORBIDDEN', 'Missing media:publish permission to publish sermons');
  }

  const existing = await SermonModel.findOne({ slug: params.input.slug.toLowerCase() });
  if (existing) {
    throw new AppError(409, 'SLUG_CONFLICT', `A sermon with slug "${params.input.slug}" already exists`);
  }

  const doc = await SermonModel.create({
    ...params.input,
    slug: params.input.slug.toLowerCase(),
    eventId: toObjectIdIfValid(params.input.eventId),
    durationSec: params.input.audioAsset?.durationSec ?? params.input.durationSec,
  });

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.sermon_created',
    entity: 'sermon',
    entityId: String(doc._id),
    diff: { slug: doc.slug, title: doc.title, status: doc.status, hasAudio: Boolean(doc.audioAsset) },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializeSermon(doc);
}

export async function updateSermon(params: {
  id: string;
  input: SermonUpdateInput;
  canPublish: boolean;
  storageProvider: IAudioStorageProvider;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid sermon ID');
  }
  const doc = await SermonModel.findById(params.id);
  if (!doc) {
    throw new AppError(404, 'SERMON_NOT_FOUND', 'Sermon not found');
  }

  if (
    params.input.status === 'published' &&
    doc.status !== 'published' &&
    !params.canPublish
  ) {
    throw new AppError(403, 'FORBIDDEN', 'Missing media:publish permission to publish sermons');
  }

  if (params.input.slug && params.input.slug.toLowerCase() !== doc.slug) {
    const conflict = await SermonModel.findOne({
      slug: params.input.slug.toLowerCase(),
      _id: { $ne: doc._id },
    });
    if (conflict) {
      throw new AppError(409, 'SLUG_CONFLICT', `A sermon with slug "${params.input.slug}" already exists`);
    }
    doc.slug = params.input.slug.toLowerCase();
  }

  const previousAudioKey = doc.audioAsset?.storageKey;

  if (params.input.title !== undefined) doc.title = params.input.title;
  if (params.input.speaker !== undefined) doc.speaker = params.input.speaker;
  if (params.input.preachedAt !== undefined) doc.preachedAt = params.input.preachedAt;
  if (params.input.eventId !== undefined) doc.eventId = toObjectIdIfValid(params.input.eventId);
  if (params.input.eventLabel !== undefined) doc.eventLabel = params.input.eventLabel;
  if (params.input.seriesTitle !== undefined) doc.seriesTitle = params.input.seriesTitle;
  if (params.input.summary !== undefined) doc.summary = params.input.summary;
  if (params.input.coverImage !== undefined) doc.set('coverImage', params.input.coverImage);
  if (params.input.audioAsset !== undefined) {
    doc.set('audioAsset', params.input.audioAsset);
    if (params.input.audioAsset.durationSec) {
      doc.durationSec = params.input.audioAsset.durationSec;
    }
  }
  if (params.input.allowDownload !== undefined) doc.allowDownload = params.input.allowDownload;
  if (params.input.featured !== undefined) doc.featured = params.input.featured;
  if (params.input.videoEmbedUrl !== undefined) doc.videoEmbedUrl = params.input.videoEmbedUrl;
  if (params.input.audioEmbedUrl !== undefined) doc.audioEmbedUrl = params.input.audioEmbedUrl;
  if (params.input.audioDownloadUrl !== undefined) {
    doc.audioDownloadUrl = params.input.audioDownloadUrl;
  }
  if (params.input.durationSec !== undefined) doc.durationSec = params.input.durationSec;
  if (params.input.studyNotes !== undefined) doc.set('studyNotes', params.input.studyNotes);
  if (params.input.transcript !== undefined) doc.transcript = params.input.transcript;
  if (params.input.tags !== undefined) doc.set('tags', params.input.tags);
  if (params.input.status !== undefined) doc.status = params.input.status;

  await doc.save();

  // Clean up replaced audio object in background
  if (
    previousAudioKey &&
    params.input.audioAsset &&
    params.input.audioAsset.storageKey !== previousAudioKey
  ) {
    void params.storageProvider.deleteObject(previousAudioKey);
  }

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.sermon_updated',
    entity: 'sermon',
    entityId: String(doc._id),
    diff: { slug: doc.slug, status: doc.status, allowDownload: doc.allowDownload },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializeSermon(doc);
}

export async function deleteSermon(params: {
  id: string;
  storageProvider: IAudioStorageProvider;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid sermon ID');
  }
  const doc = await SermonModel.findByIdAndDelete(params.id);
  if (!doc) {
    throw new AppError(404, 'SERMON_NOT_FOUND', 'Sermon not found');
  }
  if (doc.audioAsset?.storageKey) {
    void params.storageProvider.deleteObject(doc.audioAsset.storageKey);
  }

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.sermon_deleted',
    entity: 'sermon',
    entityId: String(doc._id),
    diff: { slug: doc.slug, title: doc.title },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return { deleted: true, id: String(doc._id) };
}

export function incrementSermonMetric(id: string, field: 'playCount' | 'downloadCount'): void {
  void SermonModel.updateOne({ _id: id }, { $inc: { [field]: 1 } }).catch(() => {});
}

/* -------------------------------------------------------------------------- */
/*                           Gallery Albums & Photos                          */
/* -------------------------------------------------------------------------- */

export async function listAlbums(options: {
  publicOnly: boolean;
  page?: number;
  limit?: number;
}) {
  const filter: Record<string, unknown> = options.publicOnly ? { status: 'published' } : {};
  const page = options.page ?? 1;
  const limit = options.limit ?? 24;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    GalleryAlbumModel.find(filter)
      .sort({ featured: -1, date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    GalleryAlbumModel.countDocuments(filter),
  ]);

  return {
    items: docs.map(serializeAlbum),
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getAlbumWithPhotosBySlug(slug: string, options: { publicOnly: boolean }) {
  const filter: Record<string, unknown> = { slug: slug.trim().toLowerCase() };
  if (options.publicOnly) filter.status = 'published';

  const album = await GalleryAlbumModel.findOne(filter);
  if (!album) {
    throw new AppError(404, 'ALBUM_NOT_FOUND', 'Gallery album not found');
  }
  const photos = await GalleryPhotoModel.find({ albumId: album._id }).sort({
    sortOrder: 1,
    createdAt: 1,
  });

  return {
    album: serializeAlbum(album),
    photos: photos.map((p) => serializePhoto(p, { title: album.title, slug: album.slug })),
  };
}

export async function getAlbumPhotosById(albumId: string) {
  if (!mongoose.isValidObjectId(albumId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid album ID');
  }
  const album = await GalleryAlbumModel.findById(albumId);
  if (!album) {
    throw new AppError(404, 'ALBUM_NOT_FOUND', 'Gallery album not found');
  }
  const photos = await GalleryPhotoModel.find({ albumId: album._id }).sort({
    sortOrder: 1,
    createdAt: 1,
  });
  return {
    album: serializeAlbum(album),
    photos: photos.map((p) => serializePhoto(p, { title: album.title, slug: album.slug })),
  };
}

export async function createAlbum(params: {
  input: GalleryAlbumInput;
  canPublish: boolean;
  audit: AuditActorCtx;
}) {
  if (params.input.status === 'published' && !params.canPublish) {
    throw new AppError(403, 'FORBIDDEN', 'Missing media:publish permission to publish albums');
  }
  const existing = await GalleryAlbumModel.findOne({ slug: params.input.slug.toLowerCase() });
  if (existing) {
    throw new AppError(409, 'SLUG_CONFLICT', `An album with slug "${params.input.slug}" already exists`);
  }

  const doc = await GalleryAlbumModel.create({
    ...params.input,
    slug: params.input.slug.toLowerCase(),
    sections: normalizeSectionsList(params.input.sections ?? []),
    eventId: toObjectIdIfValid(params.input.eventId),
  });

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.album_created',
    entity: 'gallery_album',
    entityId: String(doc._id),
    diff: { slug: doc.slug, title: doc.title, status: doc.status },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializeAlbum(doc);
}

export async function updateAlbum(params: {
  id: string;
  input: GalleryAlbumUpdateInput;
  canPublish: boolean;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid album ID');
  }
  const doc = await GalleryAlbumModel.findById(params.id);
  if (!doc) {
    throw new AppError(404, 'ALBUM_NOT_FOUND', 'Gallery album not found');
  }

  if (
    params.input.status === 'published' &&
    doc.status !== 'published' &&
    !params.canPublish
  ) {
    throw new AppError(403, 'FORBIDDEN', 'Missing media:publish permission to publish albums');
  }

  if (params.input.slug && params.input.slug.toLowerCase() !== doc.slug) {
    const conflict = await GalleryAlbumModel.findOne({
      slug: params.input.slug.toLowerCase(),
      _id: { $ne: doc._id },
    });
    if (conflict) {
      throw new AppError(409, 'SLUG_CONFLICT', `An album with slug "${params.input.slug}" already exists`);
    }
    doc.slug = params.input.slug.toLowerCase();
  }

  if (params.input.title !== undefined) doc.title = params.input.title;
  if (params.input.eventId !== undefined) doc.eventId = toObjectIdIfValid(params.input.eventId);
  if (params.input.eventLabel !== undefined) doc.eventLabel = params.input.eventLabel;
  if (params.input.date !== undefined) doc.date = params.input.date;
  if (params.input.description !== undefined) doc.description = params.input.description;
  if (params.input.coverImage !== undefined) doc.set('coverImage', params.input.coverImage);
  if (params.input.sections !== undefined) {
    doc.set('sections', normalizeSectionsList(params.input.sections));
  }
  if (params.input.featured !== undefined) doc.featured = params.input.featured;
  if (params.input.status !== undefined) doc.status = params.input.status;

  await doc.save();

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.album_updated',
    entity: 'gallery_album',
    entityId: String(doc._id),
    diff: { slug: doc.slug, status: doc.status },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializeAlbum(doc);
}

export async function deleteAlbum(params: { id: string; audit: AuditActorCtx }) {
  if (!mongoose.isValidObjectId(params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid album ID');
  }
  const doc = await GalleryAlbumModel.findByIdAndDelete(params.id);
  if (!doc) {
    throw new AppError(404, 'ALBUM_NOT_FOUND', 'Gallery album not found');
  }
  await GalleryPhotoModel.deleteMany({ albumId: doc._id });

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.album_deleted',
    entity: 'gallery_album',
    entityId: String(doc._id),
    diff: { slug: doc.slug, title: doc.title },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return { deleted: true, id: String(doc._id) };
}

export async function addPhotoToAlbum(params: {
  albumId: string;
  input: GalleryPhotoCreateInput;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.albumId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid album ID');
  }
  const album = await GalleryAlbumModel.findById(params.albumId);
  if (!album) {
    throw new AppError(404, 'ALBUM_NOT_FOUND', 'Gallery album not found');
  }

  const normalizedSection = params.input.section?.trim() || undefined;
  const photo = await GalleryPhotoModel.create({
    albumId: album._id,
    asset: params.input.asset,
    section: normalizedSection,
    caption: params.input.caption?.trim() || undefined,
    credit: params.input.credit?.trim() || undefined,
    sortOrder: params.input.sortOrder,
    featuredInHomeGallery: params.input.featuredInHomeGallery,
  });

  if (normalizedSection) {
    album.set('sections', appendSectionIfMissing(album.sections ?? [], normalizedSection));
  }
  if (!album.coverImage) {
    album.set('coverImage', params.input.asset);
  }
  album.photoCount = await GalleryPhotoModel.countDocuments({ albumId: album._id });
  await album.save();

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.photo_added',
    entity: 'gallery_photo',
    entityId: String(photo._id),
    diff: {
      albumId: String(album._id),
      publicId: photo.asset.publicId,
      section: normalizedSection ?? null,
    },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializePhoto(photo, { title: album.title, slug: album.slug });
}

export async function addPhotosBatchToAlbum(params: {
  albumId: string;
  input: GalleryPhotoBatchCreateInput;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.albumId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid album ID');
  }
  const album = await GalleryAlbumModel.findById(params.albumId);
  if (!album) {
    throw new AppError(404, 'ALBUM_NOT_FOUND', 'Gallery album not found');
  }

  const existingCount = await GalleryPhotoModel.countDocuments({ albumId: album._id });
  const sharedSection = params.input.section?.trim() || undefined;
  const sharedCredit = params.input.credit?.trim() || undefined;

  let nextSections = album.sections ?? [];
  const docsToInsert = params.input.photos.map((item, idx) => {
    const itemSection = item.section?.trim() || sharedSection;
    if (itemSection) {
      nextSections = appendSectionIfMissing(nextSections, itemSection);
    }
    return {
      albumId: album._id,
      asset: item.asset,
      section: itemSection,
      caption: item.caption?.trim() || undefined,
      credit: item.credit?.trim() || sharedCredit,
      sortOrder: item.sortOrder > 0 ? item.sortOrder : existingCount + idx,
      featuredInHomeGallery: item.featuredInHomeGallery ?? false,
    };
  });

  const inserted = await GalleryPhotoModel.insertMany(docsToInsert);

  album.set('sections', nextSections);
  if (!album.coverImage && inserted[0]) {
    album.set('coverImage', inserted[0].asset);
  }
  album.photoCount = await GalleryPhotoModel.countDocuments({ albumId: album._id });
  await album.save();

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.photos_batch_added',
    entity: 'gallery_album',
    entityId: String(album._id),
    diff: {
      count: inserted.length,
      section: sharedSection ?? null,
    },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return {
    album: serializeAlbum(album),
    photos: inserted.map((p) => serializePhoto(p, { title: album.title, slug: album.slug })),
  };
}

export async function bulkManageAlbumPhotos(params: {
  albumId: string;
  input: GalleryPhotoBulkActionInput;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.albumId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid album ID');
  }
  const album = await GalleryAlbumModel.findById(params.albumId);
  if (!album) {
    throw new AppError(404, 'ALBUM_NOT_FOUND', 'Gallery album not found');
  }

  const validIds = params.input.photoIds
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (validIds.length === 0) {
    throw new AppError(400, 'INVALID_ID', 'No valid photo IDs provided');
  }

  let affected = 0;
  if (params.input.action === 'delete') {
    const res = await GalleryPhotoModel.deleteMany({
      _id: { $in: validIds },
      albumId: album._id,
    });
    affected = res.deletedCount ?? 0;
    album.photoCount = await GalleryPhotoModel.countDocuments({ albumId: album._id });
    await album.save();
  } else if (params.input.action === 'move_section') {
    const targetSection = params.input.section?.trim() || undefined;
    const res = await GalleryPhotoModel.updateMany(
      { _id: { $in: validIds }, albumId: album._id },
      targetSection ? { $set: { section: targetSection } } : { $unset: { section: 1 } },
    );
    affected = res.modifiedCount ?? 0;
    if (targetSection) {
      album.set('sections', appendSectionIfMissing(album.sections ?? [], targetSection));
      await album.save();
    }
  }

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action:
      params.input.action === 'delete'
        ? 'media.photos_bulk_deleted'
        : 'media.photos_bulk_moved',
    entity: 'gallery_album',
    entityId: String(album._id),
    diff: {
      action: params.input.action,
      affected,
      section: params.input.section?.trim() || null,
    },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return {
    album: serializeAlbum(album),
    affected,
  };
}

export async function updatePhoto(params: {
  photoId: string;
  input: GalleryPhotoUpdateInput;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.photoId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid photo ID');
  }
  const photo = await GalleryPhotoModel.findById(params.photoId);
  if (!photo) {
    throw new AppError(404, 'PHOTO_NOT_FOUND', 'Gallery photo not found');
  }

  if (params.input.asset !== undefined) photo.set('asset', params.input.asset);
  if (params.input.section !== undefined) {
    const nextSec = params.input.section.trim() || undefined;
    photo.section = nextSec;
    if (nextSec) {
      const album = await GalleryAlbumModel.findById(photo.albumId);
      if (album) {
        album.set('sections', appendSectionIfMissing(album.sections ?? [], nextSec));
        await album.save();
      }
    }
  }
  if (params.input.caption !== undefined) {
    photo.caption = params.input.caption.trim() || undefined;
  }
  if (params.input.credit !== undefined) {
    photo.credit = params.input.credit.trim() || undefined;
  }
  if (params.input.sortOrder !== undefined) photo.sortOrder = params.input.sortOrder;
  if (params.input.featuredInHomeGallery !== undefined) {
    photo.featuredInHomeGallery = params.input.featuredInHomeGallery;
  }

  await photo.save();

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.photo_updated',
    entity: 'gallery_photo',
    entityId: String(photo._id),
    diff: {
      sortOrder: photo.sortOrder,
      featuredInHomeGallery: photo.featuredInHomeGallery,
    },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializePhoto(photo);
}

export async function deletePhoto(params: { photoId: string; audit: AuditActorCtx }) {
  if (!mongoose.isValidObjectId(params.photoId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid photo ID');
  }
  const photo = await GalleryPhotoModel.findByIdAndDelete(params.photoId);
  if (!photo) {
    throw new AppError(404, 'PHOTO_NOT_FOUND', 'Gallery photo not found');
  }

  const remaining = await GalleryPhotoModel.countDocuments({ albumId: photo.albumId });
  await GalleryAlbumModel.updateOne({ _id: photo.albumId }, { $set: { photoCount: remaining } });

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.photo_deleted',
    entity: 'gallery_photo',
    entityId: String(photo._id),
    diff: { albumId: String(photo.albumId) },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return { deleted: true, id: String(photo._id) };
}

/* -------------------------------------------------------------------------- */
/*                                 Highlights                                 */
/* -------------------------------------------------------------------------- */

export async function listHighlights(options: {
  publicOnly: boolean;
  featuredOnly?: boolean;
  page?: number;
  limit?: number;
}) {
  const filter: Record<string, unknown> = {};
  if (options.publicOnly) filter.status = 'published';
  if (options.featuredOnly) filter.featured = true;

  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(50, Math.max(1, options.limit ?? 24));
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    HighlightModel.find(filter).sort({ featured: -1, createdAt: -1 }).skip(skip).limit(limit),
    HighlightModel.countDocuments(filter),
  ]);

  return {
    items: docs.map(serializeHighlight),
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createHighlight(params: {
  input: HighlightInput;
  canPublish: boolean;
  audit: AuditActorCtx;
}) {
  if (params.input.status === 'published' && !params.canPublish) {
    throw new AppError(403, 'FORBIDDEN', 'Missing media:publish permission to publish highlights');
  }

  const doc = await HighlightModel.create({
    ...params.input,
    eventId: toObjectIdIfValid(params.input.eventId),
    albumId: toObjectIdIfValid(params.input.albumId),
  });

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.highlight_created',
    entity: 'highlight',
    entityId: String(doc._id),
    diff: { title: doc.title, kind: doc.kind, status: doc.status },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializeHighlight(doc);
}

export async function updateHighlight(params: {
  id: string;
  input: HighlightUpdateInput;
  canPublish: boolean;
  audit: AuditActorCtx;
}) {
  if (!mongoose.isValidObjectId(params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid highlight ID');
  }
  const doc = await HighlightModel.findById(params.id);
  if (!doc) {
    throw new AppError(404, 'HIGHLIGHT_NOT_FOUND', 'Highlight not found');
  }

  if (
    params.input.status === 'published' &&
    doc.status !== 'published' &&
    !params.canPublish
  ) {
    throw new AppError(403, 'FORBIDDEN', 'Missing media:publish permission to publish highlights');
  }

  if (params.input.title !== undefined) doc.title = params.input.title;
  if (params.input.kind !== undefined) doc.kind = params.input.kind;
  if (params.input.eventId !== undefined) doc.eventId = toObjectIdIfValid(params.input.eventId);
  if (params.input.eventLabel !== undefined) doc.eventLabel = params.input.eventLabel;
  if (params.input.coverImage !== undefined) doc.set('coverImage', params.input.coverImage);
  if (params.input.videoEmbedUrl !== undefined) doc.videoEmbedUrl = params.input.videoEmbedUrl;
  if (params.input.albumId !== undefined) doc.albumId = toObjectIdIfValid(params.input.albumId);
  if (params.input.quoteText !== undefined) doc.quoteText = params.input.quoteText;
  if (params.input.cta !== undefined) doc.set('cta', params.input.cta);
  if (params.input.featured !== undefined) doc.featured = params.input.featured;
  if (params.input.status !== undefined) doc.status = params.input.status;

  await doc.save();

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.highlight_updated',
    entity: 'highlight',
    entityId: String(doc._id),
    diff: { title: doc.title, status: doc.status },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return serializeHighlight(doc);
}

export async function deleteHighlight(params: { id: string; audit: AuditActorCtx }) {
  if (!mongoose.isValidObjectId(params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid highlight ID');
  }
  const doc = await HighlightModel.findByIdAndDelete(params.id);
  if (!doc) {
    throw new AppError(404, 'HIGHLIGHT_NOT_FOUND', 'Highlight not found');
  }

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.highlight_deleted',
    entity: 'highlight',
    entityId: String(doc._id),
    diff: { title: doc.title },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return { deleted: true, id: String(doc._id) };
}

/* -------------------------------------------------------------------------- */
/*                              Homepage Bundle                               */
/* -------------------------------------------------------------------------- */

export async function getHomepageMediaBundle() {
  const [sermonDocs, publishedAlbums] = await Promise.all([
    SermonModel.find({ status: 'published' })
      .sort({ featured: -1, preachedAt: -1, createdAt: -1 })
      .limit(5),
    GalleryAlbumModel.find({ status: 'published' })
      .sort({ featured: -1, date: -1, createdAt: -1 })
      .limit(12),
  ]);

  const publishedAlbumIds = publishedAlbums.map((a) => a._id);
  const albumById = new Map(
    publishedAlbums.map((a) => [String(a._id), { title: a.title, slug: a.slug, eventLabel: a.eventLabel }]),
  );

  // Pull up to 7 photos from published albums (featuredInHomeGallery prioritized first)
  const photoDocs =
    publishedAlbumIds.length > 0
      ? await GalleryPhotoModel.find({ albumId: { $in: publishedAlbumIds } })
          .sort({ featuredInHomeGallery: -1, sortOrder: 1, createdAt: -1 })
          .limit(7)
      : [];

  return {
    sermons: sermonDocs.map(serializeSermon),
    galleryPhotos: photoDocs.map((p) => {
      const meta = albumById.get(String(p.albumId));
      return {
        ...serializePhoto(p, meta ? { title: meta.title, slug: meta.slug } : undefined),
        eventLabel: meta?.eventLabel ?? meta?.title ?? 'NaFFS Gallery',
      };
    }),
  };
}
