import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', index: true, default: null },
    actorEmail: { type: String, trim: true, default: null },
    action: { type: String, required: true, trim: true, index: true },
    entity: { type: String, required: true, trim: true, index: true },
    entityId: { type: String, required: true, trim: true },
    diff: { type: Schema.Types.Mixed, default: null },
    requestId: { type: String, trim: true, default: null },
    ip: { type: String, trim: true, default: null },
    at: { type: Date, default: Date.now, index: true },
  },
  {
    versionKey: false,
  },
);

auditLogSchema.index({ entity: 1, entityId: 1, at: -1 });
auditLogSchema.index({ actorId: 1, at: -1 });

export type AuditLogDoc = InferSchemaType<typeof auditLogSchema>;

export const AuditLogModel =
  (mongoose.models.AuditLog as mongoose.Model<AuditLogDoc>) ||
  mongoose.model<AuditLogDoc>('AuditLog', auditLogSchema);
