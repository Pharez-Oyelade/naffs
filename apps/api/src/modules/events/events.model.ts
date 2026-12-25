import mongoose, { Schema, type InferSchemaType } from 'mongoose';
import { AttendeeRoles, EventStatuses, EventTypes } from '@naffs/shared';

const cloudinaryAssetSubSchema = new Schema(
  {
    publicId: { type: String, required: true, trim: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    altText: { type: String, required: true, trim: true },
    blurDataUrl: { type: String, default: undefined },
  },
  { _id: false },
);

const bankDetailsSubSchema = new Schema(
  {
    bankName: { type: String, required: true, trim: true },
    accountName: { type: String, required: true, trim: true },
    accountNumber: { type: String, required: true, trim: true },
    instructions: { type: String, trim: true, default: null },
  },
  { _id: false },
);

const ticketCategorySubSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: null },
    priceKobo: { type: Number, required: true, min: 0 },
    capacity: { type: Number, default: null, min: 1 },
    sold: { type: Number, required: true, default: 0, min: 0 },
    salesStart: { type: Date, default: null },
    salesEnd: { type: Date, default: null },
    allowedRoles: { type: [String], enum: AttendeeRoles, default: [] },
    allowsDelegation: { type: Boolean, default: false },
  },
  { _id: false },
);

const eventSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    shortCode: { type: String, required: true, trim: true, uppercase: true },
    title: { type: String, required: true, trim: true },
    theme: { type: String, trim: true, default: null },
    type: {
      type: String,
      enum: [...EventTypes, 'national_camp', 'zonal_summit', 'other'],
      default: 'conference',
    },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    venue: { type: String, required: true, trim: true },
    stateId: { type: Schema.Types.ObjectId, ref: 'State', default: null },
    overview: { type: String, trim: true, default: null },
    accommodationInfo: { type: String, trim: true, default: null },
    travelInfo: { type: String, trim: true, default: null },
    coverImage: { type: cloudinaryAssetSubSchema, default: null },
    ed25519KeyId: { type: String, required: true, default: 'naffs-k1' },
    ticketCategories: { type: [ticketCategorySubSchema], required: true, default: [] },
    status: { type: String, enum: EventStatuses, default: 'draft', index: true },
    registrationOpen: { type: Boolean, default: false, index: true },
    popupEnabled: { type: Boolean, default: false, index: true },
    popupDelaySeconds: { type: Number, default: 5, min: 2, max: 30 },
    allowManualTransfer: { type: Boolean, default: true },
    bankDetails: { type: bankDetailsSubSchema, default: null },
  },
  { timestamps: true, versionKey: false },
);

eventSchema.index({ status: 1, registrationOpen: 1, popupEnabled: 1, startDate: 1 });

const registrationSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    registrationCode: { type: String, required: true, trim: true, uppercase: true, unique: true },
    type: { type: String, enum: ['individual', 'delegation'], default: 'individual' },
    delegateCount: { type: Number, default: 1, min: 1 },
    attendeeRole: { type: String, enum: AttendeeRoles, required: true, index: true },
    categoryId: { type: String, required: true, trim: true },
    categoryName: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    stateSlug: { type: String, required: true, trim: true, lowercase: true },
    stateName: { type: String, required: true, trim: true },
    fellowshipName: { type: String, required: true, trim: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', default: null },
    amountKobo: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['free', 'paystack', 'manual_transfer'], required: true },
    status: {
      type: String,
      enum: ['pending_payment', 'awaiting_verification', 'confirmed', 'cancelled', 'expired'],
      default: 'pending_payment',
      index: true,
    },
    holdExpiresAt: { type: Date, default: null, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', default: null },
    ticketId: { type: Schema.Types.ObjectId, ref: 'Ticket', default: null },
    consentAcceptedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true, versionKey: false },
);

export const ACTIVE_REGISTRATION_STATUSES = [
  'pending_payment',
  'awaiting_verification',
  'confirmed',
] as const;

registrationSchema.index({ eventId: 1, status: 1, createdAt: -1 });
registrationSchema.index(
  { eventId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: [...ACTIVE_REGISTRATION_STATUSES] },
    },
    name: 'uniq_active_registration_per_event_email',
  },
);
registrationSchema.index({ email: 1, createdAt: -1 });

const manualProofSubSchema = new Schema(
  {
    bankName: { type: String, required: true, trim: true },
    senderName: { type: String, required: true, trim: true },
    transferReference: { type: String, required: true, trim: true },
    submittedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const paymentSchema = new Schema(
  {
    registrationId: { type: Schema.Types.ObjectId, ref: 'Registration', required: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    provider: { type: String, enum: ['free', 'paystack', 'manual_transfer'], required: true },
    mode: { type: String, enum: ['live', 'test', 'simulated'], default: 'test' },
    reference: { type: String, required: true, trim: true, unique: true },
    amountKobo: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'awaiting_verification', 'succeeded', 'failed', 'rejected'],
      default: 'pending',
      index: true,
    },
    authorizationUrl: { type: String, default: null },
    manualProof: { type: manualProofSubSchema, default: null },
    webhookEventIds: { type: [String], default: [] },
    verifiedBy: { type: String, default: null },
    verifiedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);

const ticketSchema = new Schema(
  {
    registrationId: { type: Schema.Types.ObjectId, ref: 'Registration', required: true, unique: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    categoryId: { type: String, required: true, trim: true },
    categoryName: { type: String, required: true, trim: true },
    attendeeRole: { type: String, enum: AttendeeRoles, required: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    fellowshipName: { type: String, required: true, trim: true },
    stateName: { type: String, required: true, trim: true },
    ticketNumber: { type: String, required: true, trim: true, uppercase: true, unique: true },
    qrToken: { type: String, required: true, trim: true },
    status: { type: String, enum: ['active', 'used', 'revoked'], default: 'active', index: true },
    usedAt: { type: Date, default: null },
    issuedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true, versionKey: false },
);

export type EventDoc = InferSchemaType<typeof eventSchema>;
export type RegistrationDoc = InferSchemaType<typeof registrationSchema>;
export type PaymentDoc = InferSchemaType<typeof paymentSchema>;
export type TicketDoc = InferSchemaType<typeof ticketSchema>;

export const EventModel =
  (mongoose.models.Event as mongoose.Model<EventDoc>) ||
  mongoose.model<EventDoc>('Event', eventSchema);

export const RegistrationModel =
  (mongoose.models.Registration as mongoose.Model<RegistrationDoc>) ||
  mongoose.model<RegistrationDoc>('Registration', registrationSchema);

export const PaymentModel =
  (mongoose.models.Payment as mongoose.Model<PaymentDoc>) ||
  mongoose.model<PaymentDoc>('Payment', paymentSchema);

export const TicketModel =
  (mongoose.models.Ticket as mongoose.Model<TicketDoc>) ||
  mongoose.model<TicketDoc>('Ticket', ticketSchema);
