import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import type { RoleAssignment } from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { IEmailProvider } from '../../services/email/email.provider.js';
import { recordAudit } from '../audit/audit.service.js';
import { UserModel } from '../users/user.model.js';
import { RefreshSessionModel } from './refreshSession.model.js';

const DUMMY_BCRYPT_HASH = '$2b$06$C6UzMDM.H6dfI/f/IKcEeO9q9pE3w7I5mW3uK3sO1x7qN0fQ2Q9yC';
const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

export function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function getBcryptCost(env: AppEnv): number {
  return env.NODE_ENV === 'test' ? 6 : 12;
}

export function toPlainRoles(
  roles: ReadonlyArray<{ role: string; scope: string }>,
): RoleAssignment[] {
  return roles.map((r) => ({
    role: r.role as RoleAssignment['role'],
    scope: r.scope as RoleAssignment['scope'],
  }));
}

export async function signAccessToken(
  user: { id: string; email: string; name: string; roles: ReadonlyArray<{ role: string; scope: string }>; tokenVersion: number },
  env: AppEnv,
): Promise<string> {
  const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  return new SignJWT({
    email: user.email,
    name: user.name,
    roles: toPlainRoles(user.roles),
    tv: user.tokenVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(secret);
}

async function signRefreshToken(
  payload: { userId: string; familyId: string; jti: string; tokenVersion: number },
  env: AppEnv,
): Promise<string> {
  const secret = new TextEncoder().encode(env.JWT_REFRESH_SECRET);
  return new SignJWT({
    fam: payload.familyId,
    jti: payload.jti,
    tv: payload.tokenVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TTL_SECONDS}s`)
    .sign(secret);
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
  env: AppEnv;
  requestId?: string;
  ip?: string;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');

  const passwordMatches = await bcrypt.compare(
    params.password,
    user?.passwordHash ?? DUMMY_BCRYPT_HASH,
  );

  if (!user || !user.passwordHash || !passwordMatches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (user.status === 'suspended') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Account has been suspended');
  }
  if (user.status !== 'active') {
    throw new AppError(401, 'ACCOUNT_NOT_ACTIVE', 'Account invitation has not been accepted yet');
  }

  const familyId = randomUUID();
  const jti = randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

  await RefreshSessionModel.create({
    userId: user._id,
    familyId,
    currentJti: jti,
    tokenVersion: user.tokenVersion,
    expiresAt,
  });

  user.lastLoginAt = new Date();
  await user.save();

  const userDto = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    roles: toPlainRoles(user.roles),
    tokenVersion: user.tokenVersion,
  };

  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken(userDto, params.env),
    signRefreshToken(
      { userId: userDto.id, familyId, jti, tokenVersion: user.tokenVersion },
      params.env,
    ),
  ]);

  await recordAudit({
    actorId: userDto.id,
    actorEmail: userDto.email,
    action: 'auth.login',
    entity: 'user',
    entityId: userDto.id,
    requestId: params.requestId,
    ip: params.ip,
  });

  return {
    user: {
      id: userDto.id,
      name: userDto.name,
      email: userDto.email,
      roles: userDto.roles,
    },
    accessToken,
    refreshToken,
  };
}

export async function rotateRefreshSession(params: {
  refreshToken: string;
  env: AppEnv;
  requestId?: string;
  ip?: string;
}) {
  const secret = new TextEncoder().encode(params.env.JWT_REFRESH_SECRET);
  let verifiedPayload: Record<string, unknown>;

  try {
    const result = await jwtVerify(params.refreshToken, secret, { algorithms: ['HS256'] });
    verifiedPayload = result.payload as Record<string, unknown>;
  } catch {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
  }

  const userId = typeof verifiedPayload.sub === 'string' ? verifiedPayload.sub : null;
  const familyId = typeof verifiedPayload.fam === 'string' ? verifiedPayload.fam : null;
  const jti = typeof verifiedPayload.jti === 'string' ? verifiedPayload.jti : null;
  const tv = typeof verifiedPayload.tv === 'number' ? verifiedPayload.tv : null;

  if (!userId || !familyId || !jti || tv === null) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Malformed refresh token');
  }

  const session = await RefreshSessionModel.findOne({ familyId });
  if (!session || session.revokedAt !== null) {
    throw new AppError(401, 'REFRESH_REVOKED', 'Session has been revoked');
  }

  if (session.currentJti !== jti) {
    session.revokedAt = new Date();
    await session.save();
    await recordAudit({
      actorId: userId,
      action: 'auth.refresh_reuse_detected',
      entity: 'user',
      entityId: userId,
      diff: { familyId },
      requestId: params.requestId,
      ip: params.ip,
    });
    throw new AppError(401, 'REFRESH_REUSE_DETECTED', 'Refresh token reuse detected; session revoked');
  }

  const user = await UserModel.findById(userId);
  if (!user || user.status !== 'active' || user.tokenVersion !== tv) {
    session.revokedAt = new Date();
    await session.save();
    throw new AppError(401, 'SESSION_INVALID', 'User account or token version is invalid');
  }

  const nextJti = randomUUID();
  const updated = await RefreshSessionModel.findOneAndUpdate(
    { _id: session._id, currentJti: jti, revokedAt: null },
    { $set: { currentJti: nextJti } },
    { returnDocument: 'after' },
  );

  if (!updated) {
    throw new AppError(401, 'REFRESH_CONFLICT', 'Concurrent refresh conflict detected');
  }

  const userDto = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    roles: toPlainRoles(user.roles),
    tokenVersion: user.tokenVersion,
  };

  const [accessToken, newRefreshToken] = await Promise.all([
    signAccessToken(userDto, params.env),
    signRefreshToken(
      { userId: userDto.id, familyId, jti: nextJti, tokenVersion: user.tokenVersion },
      params.env,
    ),
  ]);

  return {
    user: {
      id: userDto.id,
      name: userDto.name,
      email: userDto.email,
      roles: userDto.roles,
    },
    accessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutSession(params: { refreshToken?: string; env: AppEnv }): Promise<void> {
  if (!params.refreshToken) return;
  try {
    const secret = new TextEncoder().encode(params.env.JWT_REFRESH_SECRET);
    const { payload } = await jwtVerify(params.refreshToken, secret, { algorithms: ['HS256'] });
    const familyId = typeof payload.fam === 'string' ? payload.fam : null;
    if (familyId) {
      await RefreshSessionModel.updateOne(
        { familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
    }
  } catch {
    // Clearing cookies proceeds even if token was already expired
  }
}

export async function acceptInvite(params: {
  token: string;
  password: string;
  env: AppEnv;
  requestId?: string;
  ip?: string;
}) {
  const tokenHash = sha256Hex(params.token);
  const user = await UserModel.findOne({
    inviteTokenHash: tokenHash,
    status: 'invited',
    inviteExpiresAt: { $gt: new Date() },
  }).select('+inviteTokenHash');

  if (!user) {
    throw new AppError(400, 'INVALID_INVITE_TOKEN', 'Invite token is invalid or has expired');
  }

  user.passwordHash = await bcrypt.hash(params.password, getBcryptCost(params.env));
  user.status = 'active';
  user.inviteTokenHash = null;
  user.inviteExpiresAt = null;
  user.tokenVersion += 1;
  await user.save();

  await recordAudit({
    actorId: String(user._id),
    actorEmail: user.email,
    action: 'user.invite_accepted',
    entity: 'user',
    entityId: String(user._id),
    requestId: params.requestId,
    ip: params.ip,
  });

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    roles: toPlainRoles(user.roles),
    status: user.status,
  };
}

export async function requestPasswordReset(params: {
  email: string;
  env: AppEnv;
  emailProvider: IEmailProvider;
  appBaseUrl: string;
  requestId?: string;
  ip?: string;
}): Promise<{ ok: true; devPreviewToken?: string }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail, status: 'active' });

  if (!user) {
    return { ok: true };
  }

  const rawToken = randomBytes(32).toString('hex');
  user.resetTokenHash = sha256Hex(rawToken);
  user.resetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  const resetUrl = `${params.appBaseUrl.replace(/\/$/, '')}/admin/reset-password?token=${rawToken}`;
  await params.emailProvider.send({
    to: user.email,
    subject: 'NaFFS Admin Password Reset',
    text: `Reset your NaFFS Admin password using this link (expires in 30 minutes): ${resetUrl}`,
  });

  await recordAudit({
    actorId: String(user._id),
    actorEmail: user.email,
    action: 'auth.password_reset_requested',
    entity: 'user',
    entityId: String(user._id),
    requestId: params.requestId,
    ip: params.ip,
  });

  return params.env.NODE_ENV === 'test' ? { ok: true, devPreviewToken: rawToken } : { ok: true };
}

export async function confirmPasswordReset(params: {
  token: string;
  password: string;
  env: AppEnv;
  requestId?: string;
  ip?: string;
}) {
  const tokenHash = sha256Hex(params.token);
  const user = await UserModel.findOne({
    resetTokenHash: tokenHash,
    status: 'active',
    resetExpiresAt: { $gt: new Date() },
  }).select('+resetTokenHash');

  if (!user) {
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
  }

  user.passwordHash = await bcrypt.hash(params.password, getBcryptCost(params.env));
  user.resetTokenHash = null;
  user.resetExpiresAt = null;
  user.tokenVersion += 1;
  await user.save();

  await RefreshSessionModel.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );

  await recordAudit({
    actorId: String(user._id),
    actorEmail: user.email,
    action: 'auth.password_reset_confirmed',
    entity: 'user',
    entityId: String(user._id),
    requestId: params.requestId,
    ip: params.ip,
  });

  return { ok: true };
}
