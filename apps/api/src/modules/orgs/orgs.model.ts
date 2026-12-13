import mongoose, { Schema, type InferSchemaType } from 'mongoose';
import { InstitutionTypes } from '@naffs/shared';

const stateSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, unique: true },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    zone: { type: String, trim: true, default: null },
  },
  { timestamps: true, versionKey: false },
);

const institutionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    abbreviation: { type: String, trim: true, uppercase: true, default: null, index: true },
    stateId: { type: Schema.Types.ObjectId, ref: 'State', required: true, index: true },
    type: { type: String, enum: InstitutionTypes, required: true },
    verified: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

institutionSchema.index({ stateId: 1, slug: 1 }, { unique: true });
institutionSchema.index({ name: 'text' });

const adminContactSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, trim: true, default: null },
    phone: { type: String, trim: true, default: null },
    email: { type: String, trim: true, lowercase: true, default: null },
  },
  { _id: false },
);

const meetingScheduleSubSchema = new Schema(
  {
    label: { type: String, trim: true, default: null },
    day: { type: String, required: true, trim: true },
    time: { type: String, required: true, trim: true },
    venue: { type: String, trim: true, default: null },
  },
  { _id: false },
);

const fellowshipSchema = new Schema(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    stateId: { type: Schema.Types.ObjectId, ref: 'State', required: true, index: true },
    slug: { type: String, required: true, trim: true },
    campusName: { type: String, trim: true, default: null },
    about: { type: String, trim: true, default: null },
    meetingInfo: {
      days: { type: String, trim: true, default: null },
      time: { type: String, trim: true, default: null },
      venue: { type: String, trim: true, default: null },
      notes: { type: String, trim: true, default: null },
      schedules: { type: [meetingScheduleSubSchema], default: [] },
    },
    publicChannels: {
      whatsappUrl: { type: String, trim: true, default: null },
      phone: { type: String, trim: true, default: null },
      email: { type: String, trim: true, lowercase: true, default: null },
      instagram: { type: String, trim: true, default: null },
      facebook: { type: String, trim: true, default: null },
      telegram: { type: String, trim: true, default: null },
    },
    adminContacts: { type: [adminContactSchema], default: [] },
    verified: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ['active', 'pending_review', 'inactive'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

// Multi-campus support: multiple fellowships per institution differentiated by slug
fellowshipSchema.index({ institutionId: 1, slug: 1 }, { unique: true });

const connectionRequestSchema = new Schema(
  {
    fellowshipId: { type: Schema.Types.ObjectId, ref: 'Fellowship', required: true, index: true },
    stateId: { type: Schema.Types.ObjectId, ref: 'State', required: true, index: true },
    studentName: { type: String, required: true, trim: true },
    contact: { type: String, required: true, trim: true },
    message: { type: String, trim: true, default: null },
    status: {
      type: String,
      enum: ['new', 'contacted', 'resolved'],
      default: 'new',
      index: true,
    },
    /** NDPA 2023 data minimization: auto-purged by MongoDB TTL index after 90 days */
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true, versionKey: false },
);

connectionRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
connectionRequestSchema.index({ status: 1, createdAt: -1 });

const fellowshipSubmissionSchema = new Schema(
  {
    stateId: { type: Schema.Types.ObjectId, ref: 'State', required: true, index: true },
    institutionName: { type: String, required: true, trim: true },
    institutionType: { type: String, enum: InstitutionTypes, default: 'university' },
    campusName: { type: String, trim: true, default: null },
    meetingSummary: { type: String, trim: true, default: null },
    contactName: { type: String, required: true, trim: true },
    contactChannel: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewNote: { type: String, trim: true, default: null },
    reviewedBy: { type: String, trim: true, default: null },
    reviewedAt: { type: Date, default: null },
    createdFellowshipId: { type: Schema.Types.ObjectId, ref: 'Fellowship', default: null },
  },
  { timestamps: true, versionKey: false },
);

fellowshipSubmissionSchema.index({ status: 1, createdAt: -1 });

export type StateDoc = InferSchemaType<typeof stateSchema>;
export type InstitutionDoc = InferSchemaType<typeof institutionSchema>;
export type FellowshipDoc = InferSchemaType<typeof fellowshipSchema>;
export type ConnectionRequestDoc = InferSchemaType<typeof connectionRequestSchema>;
export type FellowshipSubmissionDoc = InferSchemaType<typeof fellowshipSubmissionSchema>;

export const StateModel =
  (mongoose.models.State as mongoose.Model<StateDoc>) ||
  mongoose.model<StateDoc>('State', stateSchema);

export const InstitutionModel =
  (mongoose.models.Institution as mongoose.Model<InstitutionDoc>) ||
  mongoose.model<InstitutionDoc>('Institution', institutionSchema);

export const FellowshipModel =
  (mongoose.models.Fellowship as mongoose.Model<FellowshipDoc>) ||
  mongoose.model<FellowshipDoc>('Fellowship', fellowshipSchema);

export const ConnectionRequestModel =
  (mongoose.models.ConnectionRequest as mongoose.Model<ConnectionRequestDoc>) ||
  mongoose.model<ConnectionRequestDoc>('ConnectionRequest', connectionRequestSchema);

export const FellowshipSubmissionModel =
  (mongoose.models.FellowshipSubmission as mongoose.Model<FellowshipSubmissionDoc>) ||
  mongoose.model<FellowshipSubmissionDoc>('FellowshipSubmission', fellowshipSubmissionSchema);
