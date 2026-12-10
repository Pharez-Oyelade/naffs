import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const cloudinaryAssetSchema = new Schema(
  {
    publicId: { type: String, required: true, trim: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    altText: { type: String, required: true, trim: true },
    caption: { type: String, trim: true, default: null },
  },
  { _id: false },
);

const ctaLinkSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    href: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const heroSlideSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    image: { type: cloudinaryAssetSchema, required: true },
  },
  { _id: false },
);

const heroConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    eyebrow: { type: String, trim: true, default: null },
    headline: { type: String, required: true, trim: true },
    subheadline: { type: String, required: true, trim: true },
    primaryCta: { type: ctaLinkSchema, required: true },
    secondaryCta: { type: ctaLinkSchema, default: null },
    media: { type: cloudinaryAssetSchema, default: null },
    slides: { type: [heroSlideSchema], default: [] },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

const heroSpotlightSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    badge: { type: String, trim: true, default: null },
    summary: { type: String, trim: true, default: null },
    posterImage: { type: cloudinaryAssetSchema, required: true },
    mobilePosterImage: { type: cloudinaryAssetSchema, default: null },
    announcementBarText: { type: String, trim: true, default: null },
    cta: { type: ctaLinkSchema, required: true },
    linkedEventId: { type: String, trim: true, default: null },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['draft', 'approved', 'archived'],
      default: 'draft',
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

heroSpotlightSchema.index({ status: 1, startAt: 1, endAt: 1 });

export type HeroConfigDoc = InferSchemaType<typeof heroConfigSchema>;
export type HeroSpotlightDoc = InferSchemaType<typeof heroSpotlightSchema>;

export const HeroConfigModel =
  (mongoose.models.HeroConfig as mongoose.Model<HeroConfigDoc>) ||
  mongoose.model<HeroConfigDoc>('HeroConfig', heroConfigSchema);

export const HeroSpotlightModel =
  (mongoose.models.HeroSpotlight as mongoose.Model<HeroSpotlightDoc>) ||
  mongoose.model<HeroSpotlightDoc>('HeroSpotlight', heroSpotlightSchema);
