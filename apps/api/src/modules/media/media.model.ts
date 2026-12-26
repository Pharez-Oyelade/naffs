import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type { AudioAsset, CloudinaryAsset, CtaLink, MediaStatus, TipTapDoc } from '@naffs/shared';

const CloudinaryAssetSubSchema = new Schema<CloudinaryAsset>(
  {
    publicId: { type: String, required: true, trim: true },
    width: { type: Number, required: true, min: 1 },
    height: { type: Number, required: true, min: 1 },
    altText: { type: String, required: true, trim: true },
    caption: { type: String, trim: true },
  },
  { _id: false },
);

const AudioAssetSubSchema = new Schema<AudioAsset>(
  {
    storageKey: { type: String, required: true, trim: true },
    storageDriver: { type: String, enum: ['local', 's3'], default: 'local', required: true },
    mimeType: { type: String, enum: ['audio/mpeg'], default: 'audio/mpeg', required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    durationSec: { type: Number, min: 1 },
    bitrateKbps: { type: Number, min: 1 },
    originalFileName: { type: String, trim: true },
  },
  { _id: false },
);

const CtaLinkSubSchema = new Schema<CtaLink>(
  {
    label: { type: String, required: true, trim: true },
    href: { type: String, required: true, trim: true },
  },
  { _id: false },
);

export interface SermonDoc extends Document {
  slug: string;
  title: string;
  speaker: string;
  preachedAt: Date;
  eventId?: Types.ObjectId;
  eventLabel?: string;
  seriesTitle?: string;
  summary?: string;
  coverImage?: CloudinaryAsset;
  audioAsset?: AudioAsset;
  allowDownload: boolean;
  featured: boolean;
  videoEmbedUrl?: string;
  audioEmbedUrl?: string;
  audioDownloadUrl?: string;
  durationSec?: number;
  studyNotes?: TipTapDoc;
  transcript?: string;
  tags: string[];
  status: MediaStatus;
  playCount: number;
  downloadCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const SermonSchema = new Schema<SermonDoc>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    speaker: { type: String, required: true, trim: true },
    preachedAt: { type: Date, required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    eventLabel: { type: String, trim: true },
    seriesTitle: { type: String, trim: true },
    summary: { type: String, trim: true },
    coverImage: { type: CloudinaryAssetSubSchema },
    audioAsset: { type: AudioAssetSubSchema },
    allowDownload: { type: Boolean, default: true, required: true },
    featured: { type: Boolean, default: false, required: true },
    videoEmbedUrl: { type: String, trim: true },
    audioEmbedUrl: { type: String, trim: true },
    audioDownloadUrl: { type: String, trim: true },
    durationSec: { type: Number, min: 1 },
    studyNotes: { type: Schema.Types.Mixed },
    transcript: { type: String },
    tags: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      required: true,
    },
    playCount: { type: Number, default: 0, min: 0 },
    downloadCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

SermonSchema.index({ status: 1, featured: -1, preachedAt: -1 });
SermonSchema.index({ speaker: 1, status: 1 });
SermonSchema.index({ seriesTitle: 1, status: 1 });
SermonSchema.index({ tags: 1, status: 1 });

export const SermonModel: Model<SermonDoc> =
  mongoose.models.Sermon ?? mongoose.model<SermonDoc>('Sermon', SermonSchema);

export interface GalleryAlbumDoc extends Document {
  slug: string;
  title: string;
  eventId?: Types.ObjectId;
  eventLabel?: string;
  date?: Date;
  description?: string;
  coverImage?: CloudinaryAsset;
  sections: string[];
  featured: boolean;
  status: MediaStatus;
  photoCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const GalleryAlbumSchema = new Schema<GalleryAlbumDoc>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    eventLabel: { type: String, trim: true },
    date: { type: Date },
    description: { type: String, trim: true },
    coverImage: { type: CloudinaryAssetSubSchema },
    sections: { type: [String], default: [] },
    featured: { type: Boolean, default: false, required: true },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      required: true,
    },
    photoCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

GalleryAlbumSchema.index({ status: 1, featured: -1, date: -1, createdAt: -1 });

export const GalleryAlbumModel: Model<GalleryAlbumDoc> =
  mongoose.models.GalleryAlbum ?? mongoose.model<GalleryAlbumDoc>('GalleryAlbum', GalleryAlbumSchema);

export interface GalleryPhotoDoc extends Document {
  albumId: Types.ObjectId;
  asset: CloudinaryAsset;
  section?: string;
  caption?: string;
  credit?: string;
  sortOrder: number;
  featuredInHomeGallery: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const GalleryPhotoSchema = new Schema<GalleryPhotoDoc>(
  {
    albumId: { type: Schema.Types.ObjectId, ref: 'GalleryAlbum', required: true },
    asset: { type: CloudinaryAssetSubSchema, required: true },
    section: { type: String, trim: true },
    caption: { type: String, trim: true },
    credit: { type: String, trim: true },
    sortOrder: { type: Number, default: 0, min: 0 },
    featuredInHomeGallery: { type: Boolean, default: false, required: true },
  },
  { timestamps: true },
);

GalleryPhotoSchema.index({ albumId: 1, sortOrder: 1, createdAt: 1 });
GalleryPhotoSchema.index({ albumId: 1, section: 1, sortOrder: 1 });
GalleryPhotoSchema.index({ featuredInHomeGallery: 1, createdAt: -1 });

export const GalleryPhotoModel: Model<GalleryPhotoDoc> =
  mongoose.models.GalleryPhoto ?? mongoose.model<GalleryPhotoDoc>('GalleryPhoto', GalleryPhotoSchema);

export interface HighlightDoc extends Document {
  title: string;
  kind: 'video_clip' | 'photo_spotlight' | 'quote_recap';
  eventId?: Types.ObjectId;
  eventLabel?: string;
  coverImage: CloudinaryAsset;
  videoEmbedUrl?: string;
  albumId?: Types.ObjectId;
  quoteText?: string;
  cta?: CtaLink;
  featured: boolean;
  status: MediaStatus;
  createdAt: Date;
  updatedAt: Date;
}

const HighlightSchema = new Schema<HighlightDoc>(
  {
    title: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ['video_clip', 'photo_spotlight', 'quote_recap'],
      required: true,
    },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    eventLabel: { type: String, trim: true },
    coverImage: { type: CloudinaryAssetSubSchema, required: true },
    videoEmbedUrl: { type: String, trim: true },
    albumId: { type: Schema.Types.ObjectId, ref: 'GalleryAlbum' },
    quoteText: { type: String, trim: true },
    cta: { type: CtaLinkSubSchema },
    featured: { type: Boolean, default: false, required: true },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      required: true,
    },
  },
  { timestamps: true },
);

HighlightSchema.index({ status: 1, featured: -1, createdAt: -1 });

export const HighlightModel: Model<HighlightDoc> =
  mongoose.models.Highlight ?? mongoose.model<HighlightDoc>('Highlight', HighlightSchema);
