import mongoose, { Schema, type InferSchemaType } from 'mongoose';
import { ROLES } from '@naffs/shared';

const roleAssignmentSchema = new Schema(
  {
    role: { type: String, enum: ROLES, required: true },
    scope: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    passwordHash: { type: String, select: false, default: null },
    roles: { type: [roleAssignmentSchema], required: true, default: [] },
    status: {
      type: String,
      enum: ['invited', 'active', 'suspended'],
      default: 'invited',
      index: true,
    },
    tokenVersion: { type: Number, default: 0 },
    inviteTokenHash: { type: String, select: false, default: null },
    inviteExpiresAt: { type: Date, default: null },
    resetTokenHash: { type: String, select: false, default: null },
    resetExpiresAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export type UserDoc = InferSchemaType<typeof userSchema>;

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDoc>) ||
  mongoose.model<UserDoc>('User', userSchema);
