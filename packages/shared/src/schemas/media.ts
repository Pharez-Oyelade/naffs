import { z } from 'zod';
import { CloudinaryAssetSchema, CtaLinkSchema, PaginationQuerySchema, TipTapDocSchema } from './common.js';

export const MEDIA_STATUSES = ['draft', 'published', 'archived'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const AUDIO_STORAGE_DRIVERS = ['local', 's3'] as const;
export type AudioStorageDriver = (typeof AUDIO_STORAGE_DRIVERS)[number];

export const AudioAssetSchema = z.object({
  storageKey: z.string().trim().min(1).max(260),
  storageDriver: z.enum(AUDIO_STORAGE_DRIVERS).default('local'),
  mimeType: z.literal('audio/mpeg').default('audio/mpeg'),
  sizeBytes: z.number().int().positive(),
  durationSec: z.number().int().positive().optional(),
  bitrateKbps: z.number().int().positive().max(512).optional(),
  originalFileName: z.string().trim().max(180).optional(),
});

export const AudioUploadSignInputSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.literal('audio/mpeg'),
  sizeBytes: z.number().int().positive(),
  sermonSlugHint: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,100}$/)
    .optional(),
});

export const SermonInputSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(160),
  speaker: z.string().trim().min(2).max(120),
  preachedAt: z.coerce.date(),
  eventId: z.string().trim().optional(),
  eventLabel: z.string().trim().max(140).optional(),
  seriesTitle: z.string().trim().max(120).optional(),
  summary: z.string().trim().max(500).optional(),
  coverImage: CloudinaryAssetSchema.optional(),
  audioAsset: AudioAssetSchema.optional(),
  allowDownload: z.boolean().default(true),
  featured: z.boolean().default(false),
  videoEmbedUrl: z.string().url().optional(),
  audioEmbedUrl: z.string().url().optional(),
  audioDownloadUrl: z.string().url().optional(),
  durationSec: z.number().int().positive().optional(),
  studyNotes: TipTapDocSchema.optional(),
  transcript: z.string().max(50000).optional(),
  tags: z.array(z.string().trim().max(40)).max(12).default([]),
  status: z.enum(MEDIA_STATUSES).default('draft'),
});

export const SermonUpdateSchema = SermonInputSchema.partial();

export const SERMON_SORT_OPTIONS = ['newest', 'oldest', 'event', 'most_played'] as const;
export type SermonSortOption = (typeof SERMON_SORT_OPTIONS)[number];

export const SermonListQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  speaker: z.string().trim().max(120).optional(),
  event: z.string().trim().max(140).optional(),
  series: z.string().trim().max(120).optional(),
  tag: z.string().trim().max(40).optional(),
  sort: z.enum(SERMON_SORT_OPTIONS).default('newest'),
  status: z.enum(MEDIA_STATUSES).optional(),
  featured: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true'))
    .optional(),
});

export const GalleryAlbumInputSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(140),
  eventId: z.string().trim().optional(),
  eventLabel: z.string().trim().max(140).optional(),
  date: z.coerce.date().optional(),
  description: z.string().trim().max(600).optional(),
  coverImage: CloudinaryAssetSchema.optional(),
  sections: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  featured: z.boolean().default(false),
  status: z.enum(MEDIA_STATUSES).default('draft'),
});

export const GalleryAlbumUpdateSchema = GalleryAlbumInputSchema.partial();

export const GalleryPhotoInputSchema = z.object({
  albumId: z.string().min(1),
  asset: CloudinaryAssetSchema,
  section: z.string().trim().max(80).optional(),
  caption: z.string().trim().max(240).optional(),
  credit: z.string().trim().max(100).optional(),
  sortOrder: z.number().int().min(0).default(0),
  featuredInHomeGallery: z.boolean().default(false),
});

export const GalleryPhotoCreateSchema = GalleryPhotoInputSchema.omit({ albumId: true });
export const GalleryPhotoUpdateSchema = GalleryPhotoCreateSchema.partial();

export const GalleryPhotoBatchCreateSchema = z.object({
  section: z.string().trim().max(80).optional(),
  credit: z.string().trim().max(100).optional(),
  photos: z.array(GalleryPhotoCreateSchema).min(1).max(50),
});

export const GalleryPhotoBulkActionSchema = z.object({
  photoIds: z.array(z.string().min(1)).min(1).max(100),
  action: z.enum(['move_section', 'delete']),
  section: z.string().trim().max(80).optional(),
});

export const HighlightInputSchema = z.object({
  title: z.string().trim().min(2).max(140),
  kind: z.enum(['video_clip', 'photo_spotlight', 'quote_recap']),
  eventId: z.string().trim().optional(),
  eventLabel: z.string().trim().max(140).optional(),
  coverImage: CloudinaryAssetSchema,
  videoEmbedUrl: z.string().url().optional(),
  albumId: z.string().trim().optional(),
  quoteText: z.string().trim().max(400).optional(),
  cta: CtaLinkSchema.optional(),
  featured: z.boolean().default(false),
  status: z.enum(MEDIA_STATUSES).default('draft'),
});

export const HighlightUpdateSchema = HighlightInputSchema.partial();

export type AudioAsset = z.infer<typeof AudioAssetSchema>;
export type AudioUploadSignInput = z.infer<typeof AudioUploadSignInputSchema>;
export type SermonInput = z.infer<typeof SermonInputSchema>;
export type SermonUpdateInput = z.infer<typeof SermonUpdateSchema>;
export type SermonListQuery = z.infer<typeof SermonListQuerySchema>;
export type GalleryAlbumInput = z.infer<typeof GalleryAlbumInputSchema>;
export type GalleryAlbumUpdateInput = z.infer<typeof GalleryAlbumUpdateSchema>;
export type GalleryPhotoInput = z.infer<typeof GalleryPhotoInputSchema>;
export type GalleryPhotoCreateInput = z.infer<typeof GalleryPhotoCreateSchema>;
export type GalleryPhotoUpdateInput = z.infer<typeof GalleryPhotoUpdateSchema>;
export type GalleryPhotoBatchCreateInput = z.infer<typeof GalleryPhotoBatchCreateSchema>;
export type GalleryPhotoBulkActionInput = z.infer<typeof GalleryPhotoBulkActionSchema>;
export type HighlightInput = z.infer<typeof HighlightInputSchema>;
export type HighlightUpdateInput = z.infer<typeof HighlightUpdateSchema>;
