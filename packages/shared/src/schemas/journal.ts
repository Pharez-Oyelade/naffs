import { z } from 'zod';
import { CloudinaryAssetSchema, TipTapDocSchema } from './common.js';

export const ArticleInputSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(4).max(160),
  excerpt: z.string().trim().max(320).optional(),
  categoryId: z.string().min(1),
  authorId: z.string().min(1),
  coverImage: CloudinaryAssetSchema.optional(),
  body: TipTapDocSchema,
  featured: z.boolean().default(false),
  status: z.enum(['draft', 'in_review', 'scheduled', 'published', 'archived']).default('draft'),
  publishedAt: z.coerce.date().optional(),
  seoTitle: z.string().trim().max(70).optional(),
  seoDescription: z.string().trim().max(170).optional(),
});

export type ArticleInput = z.infer<typeof ArticleInputSchema>;
