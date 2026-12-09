import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { SignJWT } from 'jose';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { NIGERIAN_STATES } from '@naffs/shared';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import {
  COOKIE_ACCESS_DEV,
  COOKIE_ACCESS_HOST,
  getCookieNames,
  useHostCookiePrefix,
} from '../src/middleware/auth.js';
import { sha256Hex, signAccessToken } from '../src/modules/auth/auth.service.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { createSignedCloudinaryUpload } from '../src/modules/media/cloudinary.service.js';
import {
  assertScopedOrgAccess,
  slugifyText,
  toPublicFellowshipDto,
} from '../src/modules/orgs/orgs.service.js';

describe('Phase 1 Unit & HTTP Security Guardrails', () => {
  it('contains all 37 Nigerian states (36 states + FCT Abuja)', () => {
    expect(NIGERIAN_STATES).toHaveLength(37);
    const slugs = new Set(NIGERIAN_STATES.map((s) => s.slug));
    const codes = new Set(NIGERIAN_STATES.map((s) => s.code));
    expect(slugs.size).toBe(37);
    expect(codes.size).toBe(37);
    expect(slugs.has('fct-abuja')).toBe(true);
    expect(slugs.has('lagos')).toBe(true);
  });

  it('uses __Host- cookie prefix on HTTPS/production and standard prefix on local HTTP', () => {
    const prodEnv = loadEnv({
      NODE_ENV: 'production',
      MONGO_URI: 'mongodb://localhost/prod',
      JWT_ACCESS_SECRET: 'prod-access-secret-at-least-32-chars',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-at-least-32-chars',
      ED25519_PRIVATE_KEY: 'priv',
      ED25519_PUBLIC_KEY: 'pub',
    });
    const testEnv = loadEnv({ NODE_ENV: 'test' });

    const httpReq = { secure: false, header: () => undefined } as unknown as Request;
    const proxiedHttpsReq = {
      secure: false,
      header: (h: string) => (h.toLowerCase() === 'x-forwarded-proto' ? 'https' : undefined),
    } as unknown as Request;

    expect(useHostCookiePrefix(httpReq, prodEnv)).toBe(true);
    expect(getCookieNames(httpReq, prodEnv)).toEqual({
      secure: true,
      accessName: COOKIE_ACCESS_HOST,
      refreshName: '__Host-naffs_refresh',
    });

    expect(useHostCookiePrefix(httpReq, testEnv)).toBe(false);
    expect(getCookieNames(httpReq, testEnv).accessName).toBe(COOKIE_ACCESS_DEV);

    expect(useHostCookiePrefix(proxiedHttpsReq, testEnv)).toBe(true);
    expect(getCookieNames(proxiedHttpsReq, testEnv).accessName).toBe(COOKIE_ACCESS_HOST);
  });

  it('treats empty-string env placeholders as undefined so defaults apply cleanly', () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      PORT: '',
      ED25519_KEY_ID: '',
      ED25519_PRIVATE_KEY: '',
    });
    expect(env.PORT).toBe(4000);
    expect(env.ED25519_KEY_ID).toBe('naffs-k1');
    expect(env.ED25519_PRIVATE_KEY).toBeUndefined();
  });

  it('signs access JWT cleanly when given a Mongoose DocumentArray of roles', async () => {
    const env = loadEnv({ NODE_ENV: 'test' });
    const doc = new UserModel({
      name: 'Seeded Admin',
      email: 'seeded@naffs.org.ng',
      roles: [{ role: 'national_admin', scope: 'national' }],
      status: 'active',
    });

    // Mongoose doc.roles is a DocumentArray that fails raw structuredClone() inside jose v6
    const jwt = await signAccessToken(
      {
        id: String(doc._id),
        name: doc.name,
        email: doc.email,
        roles: doc.roles,
        tokenVersion: doc.tokenVersion,
      },
      env,
    );
    expect(jwt.split('.')).toHaveLength(3);
  });

  it('enforces national, state, and institution scoped RBAC checks', () => {
    const stateAdminRoles = [{ role: 'event_manager' as const, scope: 'state:lagos_id' as const }];

    expect(() =>
      assertScopedOrgAccess(stateAdminRoles, 'orgs:read', { stateId: 'lagos_id' }),
    ).not.toThrow();

    expect(() =>
      assertScopedOrgAccess(stateAdminRoles, 'orgs:read', { stateId: 'abuja_id' }),
    ).toThrow(/Missing scoped permission/);

    expect(() =>
      assertScopedOrgAccess(stateAdminRoles, 'orgs:write', { stateId: 'lagos_id' }),
    ).toThrow(/Missing scoped permission/);

    const nationalAdmin = [{ role: 'national_admin' as const, scope: 'national' as const }];
    expect(() =>
      assertScopedOrgAccess(nationalAdmin, 'orgs:verify', { stateId: 'any_id' }),
    ).not.toThrow();
  });

  it('strips adminContacts in public fellowship DTOs and slugifies cleanly', () => {
    const dto = toPublicFellowshipDto({
      _id: 'f1',
      slug: 'idi-araba',
      campusName: 'CMUL',
      adminContacts: [{ name: 'Secret', phone: '0800' }],
    });
    expect('adminContacts' in dto).toBe(false);
    expect(dto.slug).toBe('idi-araba');
    expect(slugifyText('  University of Lagos (Akoka)  ')).toBe('university-of-lagos-akoka');
  });

  it('hashes tokens deterministically with SHA-256 and computes valid Cloudinary upload signatures', async () => {
    expect(sha256Hex('abc')).toHaveLength(64);
    expect(sha256Hex('abc')).toBe(sha256Hex('abc'));

    const unconfiguredEnv = loadEnv({ NODE_ENV: 'test' });
    await expect(
      createSignedCloudinaryUpload({
        input: { folder: 'hero' },
        env: unconfiguredEnv,
        audit: { actorId: null, actorEmail: null },
      }),
    ).rejects.toMatchObject({ statusCode: 503, code: 'CLOUDINARY_NOT_CONFIGURED' });

    const configuredEnv = loadEnv({
      NODE_ENV: 'test',
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: 'key123',
      CLOUDINARY_API_SECRET: 'secret456',
    });

    // Mock AuditLogModel.create so unit test does not touch MongoDB
    const { AuditLogModel } = await import('../src/modules/audit/audit.model.js');
    const createSpy = vi.spyOn(AuditLogModel, 'create').mockResolvedValueOnce({} as never);

    const signed = await createSignedCloudinaryUpload({
      input: { folder: 'fellowships', publicIdHint: 'unilag-banner' },
      env: configuredEnv,
      audit: { actorId: null, actorEmail: 'admin@naffs.org.ng' },
    });

    const expectedStr = `folder=naffs/fellowships&public_id=unilag-banner&timestamp=${signed.timestamp}secret456`;
    const expectedSig = createHash('sha1').update(expectedStr, 'utf8').digest('hex');

    expect(signed.signature).toBe(expectedSig);
    expect(signed.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(createSpy).toHaveBeenCalledOnce();
    createSpy.mockRestore();
  });

  it('rejects unauthenticated requests to protected admin endpoints and validates login payload', async () => {
    const { app } = createApp();

    const adminUsersRes = await request(app).get('/api/v1/admin/users');
    expect(adminUsersRes.status).toBe(401);
    expect(adminUsersRes.body.code).toBe('UNAUTHORIZED');

    const adminOrgsRes = await request(app).post('/api/v1/admin/orgs/states/seed').send({});
    expect(adminOrgsRes.status).toBe(401);

    const auditRes = await request(app).get('/api/v1/admin/audit-logs');
    expect(auditRes.status).toBe(401);

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: '123' });
    expect(badLogin.status).toBe(400);
    expect(badLogin.body.code).toBe('VALIDATION_ERROR');

    // Forged JWT signed with wrong secret is rejected with 401
    const forgedJwt = await new SignJWT({ tv: 0 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('507f1f77bcf86cd799439011')
      .setExpirationTime('10m')
      .sign(new TextEncoder().encode('wrong-secret-at-least-32-chars-long'));

    const forgedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`${COOKIE_ACCESS_DEV}=${forgedJwt}`]);
    expect(forgedRes.status).toBe(401);
  });
});
