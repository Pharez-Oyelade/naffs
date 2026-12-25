import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const duplicateScanSubSchema = new Schema(
  {
    clientScanId: { type: String, required: true, trim: true },
    scannedAt: { type: Date, required: true },
    syncedAt: { type: Date, required: true, default: () => new Date() },
    scannedByEmail: { type: String, required: true, trim: true, lowercase: true },
    deviceId: { type: String, required: true, trim: true },
    method: { type: String, enum: ['qr_online', 'qr_offline', 'manual'], required: true },
  },
  { _id: false },
);

const checkInSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    ticketId: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    ticketNumber: { type: String, required: true, trim: true, uppercase: true, index: true },
    session: { type: String, required: true, trim: true, lowercase: true, default: 'arrival' },
    clientScanId: { type: String, required: true, trim: true, unique: true },
    allClientScanIds: { type: [String], default: [], index: true },
    scannedAt: { type: Date, required: true, index: true },
    syncedAt: { type: Date, required: true, default: () => new Date() },
    scannedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    scannedByEmail: { type: String, required: true, trim: true, lowercase: true },
    deviceId: { type: String, required: true, trim: true },
    method: { type: String, enum: ['qr_online', 'qr_offline', 'manual'], required: true },
    conflictFlag: { type: Boolean, default: false, index: true },
    conflictResolvedAt: { type: Date, default: null },
    conflictResolvedBy: { type: String, trim: true, default: null },
    conflictResolutionNote: { type: String, trim: true, default: null },
    duplicateScans: { type: [duplicateScanSubSchema], default: [] },
  },
  { timestamps: true, versionKey: false },
);

// Strictly one canonical arrival check-in per ticket (single-use pass)
checkInSchema.index({ ticketId: 1, session: 1 }, { unique: true });
checkInSchema.index({ eventId: 1, session: 1, scannedAt: -1 });
checkInSchema.index({ eventId: 1, conflictFlag: 1 });

export type CheckInDoc = InferSchemaType<typeof checkInSchema>;

export const CheckInModel =
  (mongoose.models.CheckIn as mongoose.Model<CheckInDoc>) ||
  mongoose.model<CheckInDoc>('CheckIn', checkInSchema);
