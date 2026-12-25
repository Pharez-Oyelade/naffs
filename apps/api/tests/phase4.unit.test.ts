import { webcrypto } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  CheckInSyncBatchSchema,
  fromBase64Url,
  hasPermission,
  parseSignedQrToken,
  ResolveCheckInConflictSchema,
} from '@naffs/shared';
import { createApp } from '../src/app.js';
import {
  normalizeEventShortCode,
  reconcileEarliestScan,
} from '../src/modules/checkin/checkin.service.js';

describe('Phase 4 Offline-First PWA Check-In — Crypto Parity, Reconciliation & Guardrails', () => {
  it('validates CheckInSyncBatchSchema and ResolveCheckInConflictSchema', () => {
    // Missing both qrToken and ticketNumber must fail
    expect(
      CheckInSyncBatchSchema.safeParse({
        scans: [
          {
            clientScanId: 'scan-000001',
            eventId: '507f1f77bcf86cd799439011',
            scannedAt: '2026-10-28T08:15:00.000Z',
            deviceId: 'gate-phone-1',
            method: 'qr_offline',
          },
        ],
      }).success,
    ).toBe(false);

    // Valid batch passes
    expect(
      CheckInSyncBatchSchema.safeParse({
        scans: [
          {
            clientScanId: 'scan-000002',
            eventId: '507f1f77bcf86cd799439011',
            ticketNumber: 'STUD-4821',
            scannedAt: '2026-10-28T08:15:00.000Z',
            deviceId: 'gate-phone-1',
            method: 'manual',
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      ResolveCheckInConflictSchema.safeParse({ action: 'dismiss_flag', note: 'Verified at gate' })
        .success,
    ).toBe(true);
    expect(
      ResolveCheckInConflictSchema.safeParse({ action: 'revoke_checkin' }).success,
    ).toBe(true);
  });

  it('normalizes event short codes and enforces earliest-scan-wins conflict reconciliation', () => {
    expect(normalizeEventShortCode('LS 2026')).toBe('LS2026');
    expect(normalizeEventShortCode('gsc 2026')).toBe('GSC2026');

    const later = {
      clientScanId: 'scan-gate-b',
      scannedAt: new Date('2026-10-28T09:04:00.000Z'),
      deviceId: 'gate-b',
      scannedByEmail: 'officer.b@naffs.org.ng',
      method: 'qr_offline' as const,
    };
    const earlier = {
      clientScanId: 'scan-gate-a',
      scannedAt: new Date('2026-10-28T09:01:00.000Z'),
      deviceId: 'gate-a',
      scannedByEmail: 'officer.a@naffs.org.ng',
      method: 'qr_offline' as const,
    };

    // Earlier offline scan syncing after a later scan promotes the earlier scan to canonical
    const promoted = reconcileEarliestScan(later, earlier);
    expect(promoted.promoteIncoming).toBe(true);
    expect(promoted.canonical.deviceId).toBe('gate-a');
    expect(promoted.duplicate.deviceId).toBe('gate-b');

    // Later scan syncing after an earlier scan preserves the earlier canonical scan
    const kept = reconcileEarliestScan(earlier, later);
    expect(kept.promoteIncoming).toBe(false);
    expect(kept.canonical.deviceId).toBe('gate-a');
    expect(kept.duplicate.deviceId).toBe('gate-b');
  });

  it('verifies Node-signed NAFFS1 Ed25519 QR tokens via WebCrypto SPKI (browser PWA parity)', async () => {
    const { signer } = createApp();
    const token = signer.signPayload({
      e: 'LS2026',
      t: 'ALUM-5527',
      c: 'alumni-pass',
    });

    const parsed = parseSignedQrToken(token);
    expect(parsed).not.toBeNull();
    expect(parsed!.payload.e).toBe('LS2026');
    expect(parsed!.payload.t).toBe('ALUM-5527');

    // Import exact SPKI publicKeyB64Url exported by GET /checkin/events/:id/roster into WebCrypto
    const spkiBytes = fromBase64Url(signer.publicKeyB64Url);
    const cryptoKey = await webcrypto.subtle.importKey(
      'spki',
      spkiBytes,
      { name: 'Ed25519' },
      false,
      ['verify'],
    );
    const sigBytes = fromBase64Url(parsed!.signatureB64Url);
    const msgBytes = new TextEncoder().encode(parsed!.signingMessage);

    const valid = await webcrypto.subtle.verify({ name: 'Ed25519' }, cryptoKey, sigBytes, msgBytes);
    expect(valid).toBe(true);

    // Tampered message must fail verification
    const tamperedBytes = new TextEncoder().encode(`${parsed!.signingMessage}x`);
    const invalid = await webcrypto.subtle.verify(
      { name: 'Ed25519' },
      cryptoKey,
      sigBytes,
      tamperedBytes,
    );
    expect(invalid).toBe(false);
  });

  it('enforces RBAC & authentication guardrails across all /api/v1/checkin endpoints', async () => {
    const officer = [{ role: 'checkin_officer' as const, scope: 'national' as const }];
    const manager = [{ role: 'event_manager' as const, scope: 'national' as const }];
    const editor = [{ role: 'content_editor' as const, scope: 'national' as const }];

    expect(hasPermission(officer, 'checkin:scan')).toBe(true);
    expect(hasPermission(officer, 'checkin:override')).toBe(false);
    expect(hasPermission(manager, 'checkin:scan')).toBe(true);
    expect(hasPermission(manager, 'checkin:override')).toBe(true);
    expect(hasPermission(editor, 'checkin:scan')).toBe(false);

    const { app } = createApp();

    expect((await request(app).get('/api/v1/checkin/events')).status).toBe(401);
    expect(
      (await request(app).get('/api/v1/checkin/events/507f1f77bcf86cd799439011/roster')).status,
    ).toBe(401);
    expect((await request(app).post('/api/v1/checkin/sync-batch').send({ scans: [] })).status).toBe(
      401,
    );
    expect(
      (await request(app).get('/api/v1/checkin/events/507f1f77bcf86cd799439011/report')).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .patch('/api/v1/checkin/507f1f77bcf86cd799439011/resolve')
          .send({ action: 'dismiss_flag' })
      ).status,
    ).toBe(401);
  });
});
