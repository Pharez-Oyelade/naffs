import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const refreshSessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    familyId: { type: String, required: true, unique: true },
    currentJti: { type: String, required: true },
    tokenVersion: { type: Number, required: true },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RefreshSessionDoc = InferSchemaType<typeof refreshSessionSchema>;

export const RefreshSessionModel =
  (mongoose.models.RefreshSession as mongoose.Model<RefreshSessionDoc>) ||
  mongoose.model<RefreshSessionDoc>('RefreshSession', refreshSessionSchema);
