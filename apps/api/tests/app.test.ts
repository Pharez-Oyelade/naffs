import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('API Phase 0 Core & Security Baseline', () => {
  it('returns health status, requestId, and security headers', async () => {
    const { app } = createApp();
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('naffs-api');
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns unified error shape on unknown routes', async () => {
    const { app } = createApp();
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      code: 'NOT_FOUND',
      message: expect.stringContaining('/api/v1/does-not-exist'),
      requestId: expect.any(String),
    });
  });

  it('blocks cross-site non-webhook requests via Fetch Metadata while exempting Paystack webhook path', async () => {
    const { app } = createApp();

    const blocked = await request(app)
      .post('/api/v1/admin/anything')
      .set('Sec-Fetch-Site', 'cross-site')
      .set('Sec-Fetch-Mode', 'cors')
      .send({});
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('CROSS_SITE_REQUEST_BLOCKED');

    const webhookReachable = await request(app)
      .post('/api/v1/webhooks/paystack')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({});
    expect(webhookReachable.status).not.toBe(403);
    expect(webhookReachable.status).toBe(401);
  });

  it('signs and verifies Ed25519 ticket QR tokens and rejects tampered payloads', () => {
    const { signer } = createApp();
    const token = signer.signPayload({
      e: 'evt_abc',
      t: 'NAF-2026-000042',
      c: 'cat_std',
    });

    const ok = signer.verifyToken(token);
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(ok.payload.t).toBe('NAF-2026-000042');
    }

    const tampered = `${token.slice(0, -4)}AAAA`;
    const bad = signer.verifyToken(tampered);
    expect(bad.valid).toBe(false);
  });
});
