import { createHmac } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  CreateIndividualRegistrationInputSchema,
  EventInputSchema,
  hasPermission,
  ToggleEventRegistrationSchema,
} from '@naffs/shared';
import { createApp } from '../src/app.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import {
  ACTIVE_REGISTRATION_STATUSES,
  RegistrationModel,
  TicketModel,
} from '../src/modules/events/events.model.js';
import {
  generateRegistrationCode,
  generateRoleTicketNumber,
  isCategoryEligibleForRole,
  isRegistrationAllowedForEvent,
  verifyPaystackWebhookSignature,
} from '../src/modules/events/events.service.js';
import {
  formatEventDateRange,
  generateQrDataUrl,
  renderTicketPassPdfBuffer,
} from '../src/modules/events/ticketPdf.service.js';

describe('Phase 3 Events, Individual Registration, Payments & Ticket Pass Guardrails', () => {
  it('validates EventInputSchema dates, ticket categories, and bank details', () => {
    const valid = EventInputSchema.safeParse({
      slug: 'leadership-summit-2026',
      shortCode: 'LS 2026',
      title: 'NaFFS National Leadership Summit 2026',
      theme: 'Stewards of the Mystery',
      type: 'leadership_summit',
      startDate: '2026-10-28T09:00:00.000Z',
      endDate: '2026-10-31T16:00:00.000Z',
      venue: 'Foursquare Camp, Ajebo, Ogun State',
      status: 'published',
      registrationOpen: true,
      popupEnabled: true,
      allowManualTransfer: true,
      bankDetails: {
        bankName: 'First Bank of Nigeria',
        accountName: 'National Fellowship of Foursquare Students',
        accountNumber: '2034567890',
        instructions: 'Use your registration code as narration.',
      },
      ticketCategories: [
        {
          id: 'student-regular',
          name: 'Student Delegate',
          priceKobo: 500000,
          capacity: 500,
          allowedRoles: ['student'],
        },
        {
          id: 'alumni-partner',
          name: 'Alumni Pass',
          priceKobo: 1500000,
          capacity: null,
          allowedRoles: ['alumni'],
        },
      ],
    });

    expect(valid.success).toBe(true);

    // Universal fee event without capacity must also pass
    const universalNoCapacity = EventInputSchema.safeParse({
      slug: 'global-congress-2026',
      shortCode: 'GSC 2026',
      title: 'Global Students Congress 2026',
      type: 'global_congress',
      startDate: '2026-08-12T08:00:00.000Z',
      endDate: '2026-08-15T18:00:00.000Z',
      venue: 'Foursquare Camp, Ajebo',
      ticketCategories: [{ name: 'General Registration', priceKobo: 0 }],
    });
    expect(universalNoCapacity.success).toBe(true);

    // End date before start date must fail
    const badDates = EventInputSchema.safeParse({
      slug: 'bad-dates',
      shortCode: 'LS 26',
      title: 'Invalid Date Summit',
      type: 'leadership_summit',
      startDate: '2026-11-05T09:00:00.000Z',
      endDate: '2026-11-01T09:00:00.000Z',
      venue: 'Camp Ground',
      ticketCategories: [{ name: 'General', priceKobo: 0 }],
    });
    expect(badDates.success).toBe(false);

    // Toggle schema accepts boolean toggles
    expect(
      ToggleEventRegistrationSchema.safeParse({
        registrationOpen: true,
        popupEnabled: true,
        popupDelaySeconds: 5,
      }).success,
    ).toBe(true);
  });

  it('enforces NDPA consent and manual transfer proof in CreateIndividualRegistrationInputSchema', () => {
    const basePayload = {
      categoryId: 'student-regular',
      attendeeRole: 'student',
      fullName: 'Oyelade, Pharez',
      email: 'pharez@example.com',
      phone: '+2348012345678',
      stateSlug: 'oyo',
      fellowshipName: 'FSF Lautech',
      paymentMethod: 'paystack',
      consentAccepted: true,
    };

    expect(CreateIndividualRegistrationInputSchema.safeParse(basePayload).success).toBe(true);

    // Consent false must be rejected
    expect(
      CreateIndividualRegistrationInputSchema.safeParse({
        ...basePayload,
        consentAccepted: false,
      }).success,
    ).toBe(false);

    // Manual transfer without proof fields must be rejected
    expect(
      CreateIndividualRegistrationInputSchema.safeParse({
        ...basePayload,
        paymentMethod: 'manual_transfer',
      }).success,
    ).toBe(false);

    // Manual transfer with proof passes
    expect(
      CreateIndividualRegistrationInputSchema.safeParse({
        ...basePayload,
        paymentMethod: 'manual_transfer',
        manualPayment: {
          bankName: 'GTBank',
          senderName: 'Pharez Oyelade',
          transferReference: 'NIP-20261015-9988',
        },
      }).success,
    ).toBe(true);
  });

  it('generates role-prefixed ticket numbers, registration codes, and checks registration/category eligibility', () => {
    expect(generateRoleTicketNumber('student')).toMatch(/^STUD-\d{4}$/);
    expect(generateRoleTicketNumber('alumni')).toMatch(/^ALUM-\d{4}$/);
    expect(generateRoleTicketNumber('volunteer')).toMatch(/^VOL-\d{4}$/);
    expect(generateRegistrationCode('LS 2026')).toMatch(/^LS2026-\d{6}$/);

    expect(isRegistrationAllowedForEvent({ status: 'draft', registrationOpen: true }).allowed).toBe(false);
    expect(isRegistrationAllowedForEvent({ status: 'published', registrationOpen: false }).allowed).toBe(false);
    expect(isRegistrationAllowedForEvent({ status: 'published', registrationOpen: true }).allowed).toBe(true);

    expect(isCategoryEligibleForRole({ allowedRoles: [] }, 'volunteer')).toBe(true);
    expect(isCategoryEligibleForRole({ allowedRoles: ['student'] }, 'student')).toBe(true);
    expect(isCategoryEligibleForRole({ allowedRoles: ['student'] }, 'alumni')).toBe(false);
  });

  it('verifies Paystack HMAC-SHA512 webhook signatures securely using timing-safe comparison', () => {
    const secret = 'sk_test_naffs_1234567890abcdef';
    const rawBody = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'NAFFS-TEST-1' } }));
    const validSig = createHmac('sha512', secret).update(rawBody).digest('hex');

    expect(verifyPaystackWebhookSignature(rawBody, validSig, secret)).toBe(true);
    expect(verifyPaystackWebhookSignature(rawBody, validSig.toUpperCase(), secret)).toBe(true);
    expect(verifyPaystackWebhookSignature(rawBody, 'deadbeef', secret)).toBe(false);
    expect(verifyPaystackWebhookSignature(Buffer.from('{"tampered":true}'), validSig, secret)).toBe(false);
    expect(verifyPaystackWebhookSignature(rawBody, undefined, secret)).toBe(false);
    expect(verifyPaystackWebhookSignature(rawBody, validSig, undefined)).toBe(false);
  });

  it('formats event date ranges and renders a real Ed25519 QR data URL and valid PDF ticket pass', async () => {
    const range = formatEventDateRange(
      new Date('2026-10-28T09:00:00.000Z'),
      new Date('2026-10-31T16:00:00.000Z'),
    );
    expect(range).toBe('OCT 28–31, 2026');

    const crossMonth = formatEventDateRange(
      new Date('2026-10-30T09:00:00.000Z'),
      new Date('2026-11-02T16:00:00.000Z'),
    );
    expect(crossMonth).toBe('OCT 30 – NOV 2, 2026');

    const token = 'NAFFS1.eyJ2IjoxLCJ0aWQiOiJBTFVNLTM0MjEifQ.mockSignature1234567890';
    const qrUrl = await generateQrDataUrl(token);
    expect(qrUrl.startsWith('data:image/png;base64,')).toBe(true);

    const pdfBuffer = await renderTicketPassPdfBuffer({
      eventShortCode: 'LS 2026',
      eventTitle: 'Leadership Summit Identification',
      eventVenue: 'Foursquare Camp, Ajebo',
      validDateRange: range,
      fullName: 'Oyelade, Pharez',
      attendeeRole: 'alumni',
      categoryName: 'Alumni Pass',
      fellowshipName: 'FSF Lautech',
      stateName: 'Oyo State',
      ticketNumber: 'ALUM-5527',
      qrToken: token,
    });

    expect(pdfBuffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBuffer.length).toBeGreaterThan(1500);
  });

  it('enforces RBAC & auth guardrails on admin events, registration toggle, manual payment approval, and Paystack webhook', async () => {
    const eventManager = [{ role: 'event_manager' as const, scope: 'national' as const }];
    const contentEditor = [{ role: 'content_editor' as const, scope: 'national' as const }];

    expect(hasPermission(eventManager, 'events:publish')).toBe(true);
    expect(hasPermission(eventManager, 'payments:verify_manual')).toBe(true);
    expect(hasPermission(eventManager, 'registrations:export')).toBe(true);
    expect(hasPermission(contentEditor, 'events:publish')).toBe(false);
    expect(hasPermission(contentEditor, 'payments:verify_manual')).toBe(false);

    const { app } = createApp();

    const adminListRes = await request(app).get('/api/v1/admin/events');
    expect(adminListRes.status).toBe(401);

    const toggleRes = await request(app)
      .patch('/api/v1/admin/events/507f1f77bcf86cd799439011/registration')
      .send({ registrationOpen: true });
    expect(toggleRes.status).toBe(401);

    const approveRes = await request(app)
      .post('/api/v1/admin/events/payments/507f1f77bcf86cd799439011/approve')
      .send({});
    expect(approveRes.status).toBe(401);

    // Webhook with invalid/missing signature must be rejected with 401
    const webhookRes = await request(app)
      .post('/api/v1/webhooks/paystack')
      .set('x-paystack-signature', 'invalid-sig')
      .send({ event: 'charge.success', data: { reference: 'FAKE' } });
    expect(webhookRes.status).toBe(401);
  });

  it('defines unique partial index for active registration per email per event and unique ticket numbers', () => {
    const regIndexes = RegistrationModel.schema.indexes();
    const activeEmailIdx = regIndexes.find(
      ([fields]) => fields.eventId === 1 && fields.email === 1,
    );
    expect(activeEmailIdx).toBeTruthy();
    const [, idxOptions] = activeEmailIdx!;
    expect(idxOptions.unique).toBe(true);
    expect(idxOptions.partialFilterExpression).toEqual({
      status: { $in: [...ACTIVE_REGISTRATION_STATUSES] },
    });

    const ticketNumberPath = TicketModel.schema.path('ticketNumber') as {
      options?: { unique?: boolean };
    };
    const registrationIdPath = TicketModel.schema.path('registrationId') as {
      options?: { unique?: boolean };
    };
    expect(ticketNumberPath.options?.unique).toBe(true);
    expect(registrationIdPath.options?.unique).toBe(true);
  });

  it('maps MongoDB E11000 duplicate-key errors to HTTP 409 DUPLICATE_RESOURCE', () => {
    let statusCode = 0;
    let body: unknown = null;
    const fakeRes = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    };

    errorHandler(
      Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }),
      { requestId: 'req-dup-1' } as never,
      fakeRes as never,
      () => {},
    );

    expect(statusCode).toBe(409);
    expect(body).toEqual({
      code: 'DUPLICATE_RESOURCE',
      message: 'A conflicting record already exists.',
      requestId: 'req-dup-1',
    });
  });
});
