import { z } from 'zod';

export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
  requestId: z.string().optional(),
});

export type ApiErrorShape = z.infer<typeof ApiErrorSchema>;

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const CloudinaryAssetSchema = z.object({
  publicId: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  altText: z.string().min(1).max(240),
  caption: z.string().max(300).optional(),
});

export type CloudinaryAsset = z.infer<typeof CloudinaryAssetSchema>;

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

export const TipTapNodeSchema: z.ZodType<TipTapNode> = z.lazy(() =>
  z.object({
    type: z.string().min(1).max(64),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(TipTapNodeSchema).optional(),
    marks: z
      .array(
        z.object({
          type: z.string().min(1).max(64),
          attrs: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .optional(),
    text: z.string().optional(),
  }),
);

export const TipTapDocSchema = z.object({
  type: z.literal('doc'),
  content: z.array(TipTapNodeSchema).default([]),
});

export type TipTapDoc = z.infer<typeof TipTapDocSchema>;

export const CtaLinkSchema = z.object({
  label: z.string().trim().min(1).max(60),
  href: z.string().trim().min(1).max(500),
});

export type CtaLink = z.infer<typeof CtaLinkSchema>;

export const ALLOWED_UPLOAD_FOLDERS = [
  'hero',
  'events',
  'gallery',
  'journal',
  'sermons',
  'fellowships',
  'cms',
  'receipts',
] as const;

export const CloudinarySignUploadSchema = z.object({
  folder: z.enum(ALLOWED_UPLOAD_FOLDERS),
  publicIdHint: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{1,80}$/)
    .optional(),
});

export const AuditLogQuerySchema = PaginationQuerySchema.extend({
  entity: z.string().trim().max(60).optional(),
  actorId: z.string().trim().max(64).optional(),
  action: z.string().trim().max(80).optional(),
});

export type CloudinarySignUploadInput = z.infer<typeof CloudinarySignUploadSchema>;
export type AuditLogQuery = z.infer<typeof AuditLogQuerySchema>;
