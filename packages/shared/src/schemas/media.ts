import { z } from 'zod';
import { CloudinaryAssetSchema, CtaLinkSchema, TipTapDocSchema } from './common.js';

export const SermonInputSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(160),
  speaker: z.string().trim().min(2).max(120),
  preachedAt: z.coerce.date(),
  eventId: z.string().optional(),
  seriesTitle: z.string().trim().max(120).optional(),
  coverImage: CloudinaryAssetSchema.optional(),
  videoEmbedUrl: z.string().url().optional(),
  audioEmbedUrl: z.string().url().optional(),
  audioDownloadUrl: z.string().url().optional(),
  durationSec: z.number().int().positive().optional(),
  studyNotes: TipTapDocSchema.optional(),
  transcript: z.string().max(50000).optional(),
  tags: z.array(z.string().trim().max(40)).max(12).default([]),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
});

export const GalleryAlbumInputSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(140),
  eventId: z.string().optional(),
  date: z.coerce.date().optional(),
  description: z.string().trim().max(600).optional(),
  coverImage: CloudinaryAssetSchema,
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
});

export const GalleryPhotoInputSchema = z.object({
  albumId: z.string().min(1),
  asset: CloudinaryAssetSchema,
  credit: z.string().trim().max(100).optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export const HighlightInputSchema = z.object({
  title: z.string().trim().min(2).max(140),
  kind: z.enum(['video_clip', 'photo_spotlight', 'quote_recap']),
  eventId: z.string().optional(),
  coverImage: CloudinaryAssetSchema,
  videoEmbedUrl: z.string().url().optional(),
  albumId: z.string().optional(),
  quoteText: z.string().trim().max(400).optional(),
  cta: CtaLinkSchema.optional(),
  featured: z.boolean().default(false),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
});

export type SermonInput = z.infer<typeof SermonInputSchema>;
export type GalleryAlbumInput = z.infer<typeof GalleryAlbumInputSchema>;
export type HighlightInput = z.infer<typeof HighlightInputSchema>;
