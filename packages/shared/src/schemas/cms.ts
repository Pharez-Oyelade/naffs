import { z } from 'zod';
import { CloudinaryAssetSchema, CtaLinkSchema, TipTapDocSchema } from './common.js';

export const HERO_SLIDES_MIN = 4;
export const HERO_SLIDES_MAX = 8;
export const HERO_SLIDE_MIN_RATIO = 0.55;
export const HERO_SLIDE_MAX_RATIO = 2.0;

export const HeroSlideSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    image: CloudinaryAssetSchema,
  })
  .refine(
    (val) => {
      const ratio = val.image.width / val.image.height;
      return ratio >= HERO_SLIDE_MIN_RATIO && ratio <= HERO_SLIDE_MAX_RATIO;
    },
    {
      message: `Hero slide image aspect ratio must be between ${HERO_SLIDE_MIN_RATIO} (portrait) and ${HERO_SLIDE_MAX_RATIO} (landscape)`,
      path: ['image'],
    },
  );

export type HeroSlide = z.infer<typeof HeroSlideSchema>;

export const HeroConfigSchema = z
  .object({
    eyebrow: z.string().trim().max(60).optional(),
    headline: z.string().trim().min(4).max(140),
    subheadline: z.string().trim().max(300),
    primaryCta: CtaLinkSchema,
    secondaryCta: CtaLinkSchema.optional(),
    media: CloudinaryAssetSchema.optional(),
    slides: z.array(HeroSlideSchema).max(HERO_SLIDES_MAX).optional(),
  })
  .refine(
    (val) =>
      !val.slides ||
      val.slides.length === 0 ||
      (val.slides.length >= HERO_SLIDES_MIN && val.slides.length <= HERO_SLIDES_MAX),
    {
      message: `Configure either 0 slides (to use built-in defaults) or between ${HERO_SLIDES_MIN} and ${HERO_SLIDES_MAX} slides`,
      path: ['slides'],
    },
  );

export type HeroConfig = z.infer<typeof HeroConfigSchema>;

export const HeroSpotlightObjectSchema = z.object({
  title: z.string().trim().min(2).max(100),
  badge: z.string().trim().max(40).optional(),
  summary: z.string().trim().max(220).optional(),
  posterImage: CloudinaryAssetSchema,
  mobilePosterImage: CloudinaryAssetSchema.optional(),
  announcementBarText: z.string().trim().max(140).optional(),
  cta: CtaLinkSchema,
  linkedEventId: z.string().optional(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  status: z.enum(['draft', 'approved', 'archived']).default('draft'),
});

export const HeroSpotlightSchema = HeroSpotlightObjectSchema.refine(
  (val) => val.endAt > val.startAt,
  {
    message: 'endAt must be after startAt',
    path: ['endAt'],
  },
);

export const UpdateHeroSpotlightSchema = HeroSpotlightObjectSchema.omit({ status: true })
  .partial()
  .refine(
    (val) => {
      if (val.startAt && val.endAt) {
        return val.endAt > val.startAt;
      }
      return true;
    },
    {
      message: 'endAt must be after startAt',
      path: ['endAt'],
    },
  );

export type HeroSpotlight = z.infer<typeof HeroSpotlightSchema>;
export type UpdateHeroSpotlightInput = z.infer<typeof UpdateHeroSpotlightSchema>;

export const CmsBlockSchema = z.discriminatedUnion('blockType', [
  z.object({
    id: z.string().min(1),
    blockType: z.literal('hero_structured'),
    variant: z.enum(['default', 'compact']).default('default'),
    showSpotlightSlot: z.boolean().default(true),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('rich_text'),
    heading: z.string().max(120).optional(),
    body: TipTapDocSchema,
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('stats_band'),
    heading: z.string().max(120).optional(),
    items: z
      .array(
        z.object({
          label: z.string().min(1).max(60),
          value: z.string().min(1).max(24),
          note: z.string().max(100).optional(),
        }),
      )
      .min(1)
      .max(6),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('milestone_timeline'),
    heading: z.string().min(1).max(120),
    items: z
      .array(
        z.object({
          year: z.string().min(1).max(20),
          title: z.string().min(1).max(120),
          description: z.string().max(400),
        }),
      )
      .min(1),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('leadership_grid'),
    heading: z.string().min(1).max(120),
    subtitle: z.string().max(240).optional(),
    members: z.array(
      z.object({
        name: z.string().min(1).max(100),
        office: z.string().min(1).max(100),
        tenure: z.string().max(40).optional(),
        bio: z.string().max(400).optional(),
        photo: CloudinaryAssetSchema.optional(),
      }),
    ),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('faq_accordion'),
    heading: z.string().min(1).max(120),
    items: z
      .array(
        z.object({
          question: z.string().min(1).max(200),
          answer: z.string().min(1).max(1500),
        }),
      )
      .min(1),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('cta_banner'),
    eyebrow: z.string().max(60).optional(),
    heading: z.string().min(1).max(120),
    body: z.string().max(300).optional(),
    primaryCta: CtaLinkSchema,
    secondaryCta: CtaLinkSchema.optional(),
    tone: z.enum(['navy', 'ivory', 'amber']).default('navy'),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('fellowship_finder_strip'),
    heading: z.string().min(1).max(120),
    subheading: z.string().max(240).optional(),
    showMissingCampusLink: z.boolean().default(true),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('featured_events'),
    heading: z.string().min(1).max(120),
    maxItems: z.number().int().min(1).max(6).default(3),
    pinnedEventIds: z.array(z.string()).optional(),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('media_highlights'),
    heading: z.string().min(1).max(120),
    maxItems: z.number().int().min(1).max(8).default(4),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('latest_sermons'),
    heading: z.string().min(1).max(120),
    maxItems: z.number().int().min(1).max(6).default(3),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('gallery_preview'),
    heading: z.string().min(1).max(120),
    maxItems: z.number().int().min(1).max(8).default(4),
  }),
  z.object({
    id: z.string().min(1),
    blockType: z.literal('journal_strip'),
    heading: z.string().min(1).max(120),
    maxItems: z.number().int().min(1).max(6).default(3),
  }),
]);

export type CmsBlock = z.infer<typeof CmsBlockSchema>;

export const CmsPageSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional(),
  blocks: z.array(CmsBlockSchema),
  isPlaceholderSample: z.boolean().default(false),
});

export type CmsPageInput = z.infer<typeof CmsPageSchema>;

export const SiteSettingsSchema = z.object({
  organizationName: z.string().trim().min(2).max(140),
  shortName: z.string().trim().min(2).max(30).default('NaFFS'),
  tagline: z.string().trim().max(180).optional(),
  contactEmail: z.string().trim().email().optional(),
  contactPhone: z.string().trim().max(30).optional(),
  navLinks: z.array(CtaLinkSchema).max(10).default([]),
  footerLinks: z.array(CtaLinkSchema).max(20).default([]),
  socials: z
    .object({
      instagram: z.string().url().optional(),
      youtube: z.string().url().optional(),
      facebook: z.string().url().optional(),
      x: z.string().url().optional(),
      telegram: z.string().url().optional(),
    })
    .default({}),
});

export type SiteSettingsInput = z.infer<typeof SiteSettingsSchema>;
