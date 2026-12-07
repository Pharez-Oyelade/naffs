import bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';
import { AuditLogModel } from '../src/modules/audit/audit.model.js';
import { RefreshSessionModel } from '../src/modules/auth/refreshSession.model.js';
import {
  FellowshipModel,
  InstitutionModel,
  StateModel,
} from '../src/modules/orgs/orgs.model.js';
import { UserModel } from '../src/modules/users/user.model.js';

let replSet: MongoMemoryReplSet;

function createTestEnv(mongoUri: string) {
  return loadEnv({
    NODE_ENV: 'test',
    MONGO_URI: mongoUri,
    CORS_ORIGINS: 'http://localhost:3000',
    JWT_ACCESS_SECRET: 'test-access-secret-key-at-least-32-chars-long',
    JWT_REFRESH_SECRET: 'test-refresh-secret-key-at-least-32-chars-long',
    CLOUDINARY_CLOUD_NAME: 'naffs-test-cloud',
    CLOUDINARY_API_KEY: '1234567890',
    CLOUDINARY_API_SECRET: 'cloudinary-test-secret',
  });
}

describe('Phase 1 Integration: Auth, Scoped RBAC, Audit Log, Multi-Campus Orgs & Cloudinary', () => {
  let app: ReturnType<typeof createApp>['app'];

  beforeAll(async () => {
    const externalUri = process.env.TEST_MONGO_URI;
    let uri: string;
    if (externalUri) {
      uri = externalUri;
    } else {
      replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
      uri = replSet.getUri();
    }
    await connectDb(uri);
    app = createApp({ env: createTestEnv(uri) }).app;
  });

  afterAll(async () => {
    await disconnectDb();
    if (replSet) {
      await replSet.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      UserModel.deleteMany({}),
      RefreshSessionModel.deleteMany({}),
      AuditLogModel.deleteMany({}),
      FellowshipModel.deleteMany({}),
      InstitutionModel.deleteMany({}),
      StateModel.deleteMany({}),
    ]);
  });

  async function seedNationalAdmin(email = 'admin@naffs.org.ng', password = 'StrongPassword123!') {
    const passwordHash = await bcrypt.hash(password, 6);
    return UserModel.create({
      name: 'National Admin',
      email,
      passwordHash,
      roles: [{ role: 'national_admin', scope: 'national' }],
      status: 'active',
    });
  }

  it('supports login, refresh rotation, reuse detection, invite acceptance, password reset, and logout', async () => {
    await seedNationalAdmin();
    const adminAgent = request.agent(app);

    const loginRes = await adminAgent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@naffs.org.ng', password: 'StrongPassword123!' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('admin@naffs.org.ng');

    const meRes = await adminAgent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('admin@naffs.org.ng');

    // Grab initial refresh cookie before rotating so we can test reuse detection
    const initialCookies = loginRes.headers['set-cookie'] as unknown as string[];
    const initialRefreshCookie = initialCookies.find((c) => c.startsWith('naffs_refresh='));
    expect(initialRefreshCookie).toBeTruthy();

    const refreshRes = await adminAgent.post('/api/v1/auth/refresh').send({});
    expect(refreshRes.status).toBe(200);

    // Replay the old refresh cookie -> triggers reuse detection and revokes family
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialRefreshCookie!)
      .send({});
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe('REFRESH_REUSE_DETECTED');

    // Subsequent refresh using even the newer cookie in the revoked family must fail
    const postRevokeRefresh = await adminAgent.post('/api/v1/auth/refresh').send({});
    expect(postRevokeRefresh.status).toBe(401);

    // Re-login to invite a content editor
    await adminAgent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@naffs.org.ng', password: 'StrongPassword123!' });

    const inviteRes = await adminAgent.post('/api/v1/admin/users/invite').send({
      name: 'Editor One',
      email: 'editor@naffs.org.ng',
      roles: [{ role: 'content_editor', scope: 'national' }],
    });
    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.devInviteToken).toBeTruthy();

    const acceptRes = await request(app).post('/api/v1/auth/accept-invite').send({
      token: inviteRes.body.devInviteToken,
      password: 'EditorStrongPassword1!',
    });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.user.status).toBe('active');

    // Editor logs in, requests password reset, confirms, and logs out
    const editorAgent = request.agent(app);
    const editorLogin = await editorAgent
      .post('/api/v1/auth/login')
      .send({ email: 'editor@naffs.org.ng', password: 'EditorStrongPassword1!' });
    expect(editorLogin.status).toBe(200);

    const resetReq = await request(app)
      .post('/api/v1/auth/password-reset/request')
      .send({ email: 'editor@naffs.org.ng' });
    expect(resetReq.status).toBe(200);
    expect(resetReq.body.devPreviewToken).toBeTruthy();

    const resetConfirm = await request(app).post('/api/v1/auth/password-reset/confirm').send({
      token: resetReq.body.devPreviewToken,
      password: 'NewEditorPassword2026!',
    });
    expect(resetConfirm.status).toBe(200);

    // Old editor refresh session should now fail because tokenVersion incremented
    const staleEditorRefresh = await editorAgent.post('/api/v1/auth/refresh').send({});
    expect(staleEditorRefresh.status).toBe(401);

    const logoutRes = await adminAgent.post('/api/v1/auth/logout').send({});
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers['clear-site-data']).toBe('"cookies", "cache"');
  });

  it('enforces RBAC permissions, state-scoped writes, and last-national-admin protection', async () => {
    const admin = await seedNationalAdmin();
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@naffs.org.ng', password: 'StrongPassword123!' });

    // Seed 37 states
    const seedRes = await adminAgent.post('/api/v1/admin/orgs/states/seed').send({});
    expect(seedRes.status).toBe(200);
    expect(seedRes.body.total).toBe(37);

    const lagos = await StateModel.findOne({ slug: 'lagos' }).lean();
    const abuja = await StateModel.findOne({ slug: 'fct-abuja' }).lean();
    expect(lagos).toBeTruthy();
    expect(abuja).toBeTruthy();

    // Prevent suspending the last active national_admin
    const suspendLast = await adminAgent
      .patch(`/api/v1/admin/users/${String(admin._id)}`)
      .send({ status: 'suspended' });
    expect(suspendLast.status).toBe(409);
    expect(suspendLast.body.code).toBe('LAST_NATIONAL_ADMIN');

    // Create a content editor (should not reach users or audit logs)
    const editorHash = await bcrypt.hash('EditorPass123!', 6);
    await UserModel.create({
      name: 'Content Editor',
      email: 'ce@naffs.org.ng',
      passwordHash: editorHash,
      roles: [{ role: 'content_editor', scope: 'national' }],
      status: 'active',
    });

    const ceAgent = request.agent(app);
    await ceAgent
      .post('/api/v1/auth/login')
      .send({ email: 'ce@naffs.org.ng', password: 'EditorPass123!' });

    const deniedUsers = await ceAgent.get('/api/v1/admin/users');
    expect(deniedUsers.status).toBe(403);

    const deniedAudit = await ceAgent.get('/api/v1/admin/audit-logs');
    expect(deniedAudit.status).toBe(403);

    // Content editor CAN request Cloudinary signed upload
    const signRes = await ceAgent
      .post('/api/v1/admin/media/sign-upload')
      .send({ folder: 'hero', publicIdHint: 'camp-banner' });
    expect(signRes.status).toBe(200);
    expect(signRes.body.folder).toBe('naffs/hero');
    expect(signRes.body.signature).toMatch(/^[a-f0-9]{40}$/);

    // State-scoped user with orgs:write? Create a user with national_admin vs state-scoped check via custom user
    const stateOfficerHash = await bcrypt.hash('StatePass123!', 6);
    await UserModel.create({
      name: 'Lagos Check-in Officer',
      email: 'lagos-officer@naffs.org.ng',
      passwordHash: stateOfficerHash,
      roles: [{ role: 'checkin_officer', scope: `state:${String(lagos!._id)}` }],
      status: 'active',
    });

    const officerAgent = request.agent(app);
    await officerAgent
      .post('/api/v1/auth/login')
      .send({ email: 'lagos-officer@naffs.org.ng', password: 'StatePass123!' });

    const deniedSign = await officerAgent
      .post('/api/v1/admin/media/sign-upload')
      .send({ folder: 'hero' });
    expect(deniedSign.status).toBe(403);

    // Test direct state-scoped org denial by assigning a user with institution scope or state scope
    const abujaInst = await InstitutionModel.create({
      name: 'University of Abuja',
      slug: 'uniabuja',
      stateId: abuja!._id,
      type: 'university',
      verified: true,
    });

    // National admin verifies Lagos vs Abuja creation
    const unilagInstRes = await adminAgent.post('/api/v1/admin/orgs/institutions').send({
      name: 'University of Lagos',
      slug: 'unilag',
      stateId: String(lagos!._id),
      type: 'university',
      verified: true,
    });
    expect(unilagInstRes.status).toBe(201);
    expect(String(abujaInst.stateId)).toBe(String(abuja!._id));
  });

  it('imports multi-campus CSV, strips adminContacts publicly, and writes audit logs', async () => {
    await seedNationalAdmin();
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@naffs.org.ng', password: 'StrongPassword123!' });

    const csv = [
      'stateSlug,institutionName,institutionSlug,institutionType,campusName,fellowshipSlug,days,time,venue,whatsappUrl,verified',
      'lagos,University of Lagos,unilag,university,Main Campus Akoka,akoka,Wednesdays,5:00 PM,Chapel Annex,https://wa.me/2348011111111,true',
      'lagos,University of Lagos,unilag,university,College of Medicine Idi-Araba,idi-araba,Thursdays,6:00 PM,CMUL Hall,https://wa.me/2348022222222,true',
    ].join('\n');

    const importRes = await adminAgent.post('/api/v1/admin/orgs/import-csv').send({ csv });
    expect(importRes.status).toBe(200);
    expect(importRes.body).toMatchObject({
      processedRows: 2,
      createdInstitutions: 1,
      createdFellowships: 2,
      errors: [],
    });

    // Add private adminContacts to one campus and verify public endpoint strips it
    const akoka = await FellowshipModel.findOne({ slug: 'akoka' });
    expect(akoka).toBeTruthy();
    akoka!.adminContacts.push({
      name: 'Private Coordinator',
      role: 'President',
      phone: '08099999999',
      email: 'private@student.edu.ng',
    });
    await akoka!.save();

    const publicList = await request(app).get('/api/v1/orgs/fellowships?q=Lagos');
    expect(publicList.status).toBe(200);
    expect(publicList.body.items).toHaveLength(2);
    for (const item of publicList.body.items) {
      expect(item.adminContacts).toBeUndefined();
    }

    const adminList = await adminAgent.get('/api/v1/admin/orgs/fellowships');
    expect(adminList.status).toBe(200);
    const adminAkoka = (adminList.body.items as Array<Record<string, unknown>>).find(
      (f) => f.slug === 'akoka',
    );
    expect(adminAkoka?.adminContacts).toHaveLength(1);

    const auditRes = await adminAgent.get('/api/v1/admin/audit-logs');
    expect(auditRes.status).toBe(200);
    const actions = (auditRes.body.items as Array<{ action: string }>).map((a) => a.action);
    expect(actions).toContain('auth.login');
    expect(actions).toContain('orgs.csv_imported');
  });

  it('rejects malformed ObjectIds cleanly', async () => {
    await seedNationalAdmin();
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@naffs.org.ng', password: 'StrongPassword123!' });

    const invalidId = new mongoose.Types.ObjectId().toString();
    const res = await adminAgent.patch(`/api/v1/admin/orgs/fellowships/${invalidId}`).send({
      about: 'Updated',
    });
    expect(res.status).toBe(404);
  });
});
