import type { Request } from 'express';
import mongoose from 'mongoose';
import type { AuditLogQuery } from '@naffs/shared';
import { AuditLogModel } from './audit.model.js';

export interface RecordAuditInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entity: string;
  entityId: string;
  diff?: unknown;
  requestId?: string;
  ip?: string;
}

export async function recordAudit(input: RecordAuditInput): Promise<void> {
  await AuditLogModel.create({
    actorId:
      input.actorId && mongoose.isValidObjectId(input.actorId)
        ? new mongoose.Types.ObjectId(input.actorId)
        : null,
    actorEmail: input.actorEmail ?? null,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    diff: input.diff ?? null,
    requestId: input.requestId ?? null,
    ip: input.ip ?? null,
    at: new Date(),
  });
}

export function buildAuditContext(req: Request): {
  actorId: string | null;
  actorEmail: string | null;
  requestId: string | undefined;
  ip: string | undefined;
} {
  return {
    actorId: req.authUser?.id ?? null,
    actorEmail: req.authUser?.email ?? null,
    requestId: req.requestId,
    ip: req.ip,
  };
}

export async function listAuditLogs(query: AuditLogQuery) {
  const filter: Record<string, unknown> = {};
  if (query.entity) filter.entity = query.entity;
  if (query.action) filter.action = query.action;
  if (query.actorId && mongoose.isValidObjectId(query.actorId)) {
    filter.actorId = new mongoose.Types.ObjectId(query.actorId);
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    AuditLogModel.find(filter).sort({ at: -1 }).skip(skip).limit(query.limit).lean(),
    AuditLogModel.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
