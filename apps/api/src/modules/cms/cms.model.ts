import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const ctaLinkSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    href: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const siteSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    organizationName: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true, default: 'NaFFS' },
    tagline: { type: String, trim: true, default: null },
    contactEmail: { type: String, trim: true, lowercase: true, default: null },
    contactPhone: { type: String, trim: true, default: null },
    navLinks: { type: [ctaLinkSchema], default: [] },
    footerLinks: { type: [ctaLinkSchema], default: [] },
    socials: {
      instagram: { type: String, trim: true, default: null },
      youtube: { type: String, trim: true, default: null },
      facebook: { type: String, trim: true, default: null },
      x: { type: String, trim: true, default: null },
      telegram: { type: String, trim: true, default: null },
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

const cmsPageSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true, unique: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: null },
    draftBlocks: { type: [Schema.Types.Mixed], default: [] },
    publishedBlocks: { type: [Schema.Types.Mixed], default: [] },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    isPlaceholderSample: { type: Boolean, default: false },
    publishedAt: { type: Date, default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

export type SiteSettingsDoc = InferSchemaType<typeof siteSettingsSchema>;
export type CmsPageDoc = InferSchemaType<typeof cmsPageSchema>;

export const SiteSettingsModel =
  (mongoose.models.SiteSettings as mongoose.Model<SiteSettingsDoc>) ||
  mongoose.model<SiteSettingsDoc>('SiteSettings', siteSettingsSchema);

export const CmsPageModel =
  (mongoose.models.CmsPage as mongoose.Model<CmsPageDoc>) ||
  mongoose.model<CmsPageDoc>('CmsPage', cmsPageSchema);
