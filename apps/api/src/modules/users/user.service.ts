import { randomBytes } from 'node:crypto';
import type { InviteUserInput, PaginationQuery, UpdateUserInput } from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { IEmailProvider } from '../../services/email/email.provider.js';
import { recordAudit } from '../audit/audit.service.js';
import { sha256Hex, toPlainRoles } from '../auth/auth.service.js';
import { RefreshSessionModel } from '../auth/refreshSession.model.js';
import { UserModel } from './user.model.js';

export interface AuditActorCtx {
  actorId: string | null;
  actorEmail: string | null;
  requestId?: string;
  ip?: string;
}

export async function listUsers(query: PaginationQuery) {
  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    UserModel.find().sort({ createdAt: -1 }).skip(skip).limit(query.limit).lean(),
    UserModel.countDocuments(),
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

export async function inviteUser(params: {
  input: InviteUserInput;
  env: AppEnv;
  emailProvider: IEmailProvider;
  appBaseUrl: string;
  audit: AuditActorCtx;
}) {
  const normalizedEmail = params.input.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'A user with this email already exists');
  }

  const rawInviteToken = randomBytes(32).toString('hex');
  const created = await UserModel.create({
    name: params.input.name,
    email: normalizedEmail,
    roles: params.input.roles,
    status: 'invited',
    inviteTokenHash: sha256Hex(rawInviteToken),
    inviteExpiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
  });

  const acceptUrl = `${params.appBaseUrl.replace(/\/$/, '')}/admin/accept-invite?token=${rawInviteToken}`;
  await params.emailProvider.send({
    to: normalizedEmail,
    subject: 'Invitation to NaFFS Digital Platform Admin',
    text: `You have been invited to NaFFS Admin. Set your password within 72 hours: ${acceptUrl}`,
  });

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'user.invited',
    entity: 'user',
    entityId: String(created._id),
    diff: { email: normalizedEmail, roles: params.input.roles },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return {
    user: {
      id: String(created._id),
      name: created.name,
      email: created.email,
      roles: toPlainRoles(created.roles),
      status: created.status,
    },
    ...(params.env.NODE_ENV === 'test' ? { devInviteToken: rawInviteToken } : {}),
  };
}

export async function updateUser(params: {
  userId: string;
  patch: UpdateUserInput;
  audit: AuditActorCtx;
}) {
  const target = await UserModel.findById(params.userId);
  if (!target) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const wasNationalAdmin = target.roles.some(
    (r) => r.role === 'national_admin' && r.scope === 'national',
  );
  const willKeepNationalAdmin = params.patch.roles
    ? params.patch.roles.some((r) => r.role === 'national_admin' && r.scope === 'national')
    : wasNationalAdmin;
  const willStayActive = (params.patch.status ?? target.status) === 'active';

  if (wasNationalAdmin && target.status === 'active' && (!willKeepNationalAdmin || !willStayActive)) {
    const activeNationalAdmins = await UserModel.countDocuments({
      _id: { $ne: target._id },
      status: 'active',
      roles: { $elemMatch: { role: 'national_admin', scope: 'national' } },
    });
    if (activeNationalAdmins === 0) {
      throw new AppError(
        409,
        'LAST_NATIONAL_ADMIN',
        'Cannot remove or suspend the last active national admin',
      );
    }
  }

  const before = {
    name: target.name,
    roles: toPlainRoles(target.roles),
    status: target.status,
  };

  if (params.patch.name !== undefined) target.name = params.patch.name;
  if (params.patch.roles !== undefined) target.roles = params.patch.roles as typeof target.roles;
  if (params.patch.status !== undefined) target.status = params.patch.status;

  if (params.patch.roles !== undefined || params.patch.status === 'suspended') {
    target.tokenVersion += 1;
    await RefreshSessionModel.updateMany(
      { userId: target._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  await target.save();

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'user.updated',
    entity: 'user',
    entityId: String(target._id),
    diff: {
      before,
      after: { name: target.name, roles: toPlainRoles(target.roles), status: target.status },
    },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return {
    id: String(target._id),
    name: target.name,
    email: target.email,
    roles: toPlainRoles(target.roles),
    status: target.status,
  };
}
