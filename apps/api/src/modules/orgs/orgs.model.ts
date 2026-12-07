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

export type StateDoc = InferSchemaType<typeof stateSchema>;
export type InstitutionDoc = InferSchemaType<typeof institutionSchema>;
export type FellowshipDoc = InferSchemaType<typeof fellowshipSchema>;

export const StateModel =
  (mongoose.models.State as mongoose.Model<StateDoc>) ||
  mongoose.model<StateDoc>('State', stateSchema);

export const InstitutionModel =
  (mongoose.models.Institution as mongoose.Model<InstitutionDoc>) ||
  mongoose.model<InstitutionDoc>('Institution', institutionSchema);

export const FellowshipModel =
  (mongoose.models.Fellowship as mongoose.Model<FellowshipDoc>) ||
  mongoose.model<FellowshipDoc>('Fellowship', fellowshipSchema);
