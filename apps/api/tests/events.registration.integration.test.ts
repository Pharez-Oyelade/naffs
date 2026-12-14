import { createHmac } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';
import {
  EventModel,
  PaymentModel,
  RegistrationModel,
  TicketModel,
} from '../src/modules/events/events.model.js';
import {
  approveManualTransferPayment,
  createIndividualRegistration,
  handlePaystackWebhook,
  rejectManualTransferPayment,
  verifyPaystackPayment,
} from '../src/modules/events/events.service.js';
import { createEd25519Signer } from '../src/services/crypto/ed25519.js';
import type { IEmailProvider } from '../src/services/email/email.provider.js';

let replSet: MongoMemoryReplSet;

function createTestEnv(mongoUri: string, overrides: Record<string, string> = {}) {
  return loadEnv({
    NODE_ENV: 'test',
    MONGO_URI: mongoUri,
    CORS_ORIGINS: 'http://localhost:3000',
    JWT_ACCESS_SECRET: 'test-access-secret-key-at-least-32-chars-long',
    JWT_REFRESH_SECRET: 'test-refresh-secret-key-at-least-32-chars-long',
    CLOUDINARY_CLOUD_NAME: 'naffs-test-cloud',
    CLOUDINARY_API_KEY: '1234567890',
    CLOUDINARY_API_SECRET: 'cloudinary-test-secret',
    ...overrides,
  });
}

describe('Events Registration Atomicity, Duplicate Email Protection & Ticket Uniqueness', () => {
  let uri: string;
  let app: ReturnType<typeof createApp>['app'];
  let sentEmails: Array<{ to: string; subject: string; text: string }> = [];
  const emailProvider: IEmailProvider = {
    async send(msg) {
      sentEmails.push(msg);
    },
  };
  const signer = createEd25519Signer({ keyId: 'test-k1' });

  beforeAll(async () => {
    const externalUri = process.env.TEST_MONGO_URI;
    if (externalUri) {
      uri = externalUri;
    } else {
      replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
      uri = replSet.getUri();
    }
    await connectDb(uri);
    await Promise.all([
      EventModel.syncIndexes(),
      RegistrationModel.syncIndexes(),
      PaymentModel.syncIndexes(),
      TicketModel.syncIndexes(),
    ]);
    app = createApp({ env: createTestEnv(uri), emailProvider, signer }).app;
  });

  afterAll(async () => {
    await disconnectDb();
    if (replSet) {
      await replSet.stop();
    }
  });

  beforeEach(async () => {
    sentEmails = [];
    await Promise.all([
      EventModel.deleteMany({}),
      RegistrationModel.deleteMany({}),
      PaymentModel.deleteMany({}),
      TicketModel.deleteMany({}),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function seedEvent(overrides: Partial<{
    slug: string;
    shortCode: string;
    priceKobo: number;
    capacity: number | null;
    allowManualTransfer: boolean;
  }> = {}) {
    return EventModel.create({
      slug: overrides.slug ?? 'summit-2026',
      shortCode: overrides.shortCode ?? 'LS2026',
      title: 'Leadership Summit 2026',
      type: 'leadership_summit',
      startDate: new Date('2026-10-28T09:00:00.000Z'),
      endDate: new Date('2026-10-31T16:00:00.000Z'),
      venue: 'Foursquare Camp, Ajebo',
      status: 'published',
      registrationOpen: true,
      allowManualTransfer: overrides.allowManualTransfer ?? true,
      ticketCategories: [
        {
          id: 'general',
          name: 'General Pass',
          priceKobo: overrides.priceKobo ?? 0,
          capacity: overrides.capacity !== undefined ? overrides.capacity : 10,
          sold: 0,
          allowedRoles: [],
        },
      ],
    });
  }

  function makePayload(overrides: Record<string, unknown> = {}) {
    return {
      categoryId: 'general',
      attendeeRole: 'student' as const,
      fullName: 'Pharez Oyelade',
      email: 'pharez@example.com',
      phone: '+2348012345678',
      stateSlug: 'oyo',
      fellowshipName: 'FSF LAUTECH',
      paymentMethod: 'free' as const,
      consentAccepted: true as const,
      ...overrides,
    };
  }

  it('allows only one active registration per email per event (case-insensitive), while allowing the same email on another event', async () => {
    await seedEvent({ slug: 'summit-2026', shortCode: 'LS26', priceKobo: 0, capacity: 5 });
    await seedEvent({ slug: 'congress-2026', shortCode: 'GC26', priceKobo: 0, capacity: 5 });

    const first = await request(app)
      .post('/api/v1/events/summit-2026/register')
      .send(makePayload({ email: 'pharez@example.com' }));
    expect(first.status).toBe(201);
    expect(first.body.status).toBe('confirmed');
    expect(first.body.ticket.ticketNumber).toMatch(/^STUD-/);

    // Same email with different case on same event must be rejected with 409
    const duplicate = await request(app)
      .post('/api/v1/events/summit-2026/register')
      .send(makePayload({ email: '  PHAREZ@Example.COM  ' }));
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('ALREADY_REGISTERED');

    const ev1 = await EventModel.findOne({ slug: 'summit-2026' }).lean();
    expect(ev1?.ticketCategories[0]?.sold).toBe(1);
    expect(await RegistrationModel.countDocuments({ eventId: ev1!._id })).toBe(1);
    expect(await TicketModel.countDocuments({ eventId: ev1!._id })).toBe(1);

    // Same email on a DIFFERENT event succeeds and gets a distinct ticket number
    const otherEvent = await request(app)
      .post('/api/v1/events/congress-2026/register')
      .send(makePayload({ email: 'pharez@example.com' }));
    expect(otherEvent.status).toBe(201);
    expect(otherEvent.body.ticket.ticketNumber).not.toBe(first.body.ticket.ticketNumber);
  });

  it('prevents concurrent duplicate registrations for the same email and preserves exact seat counts', async () => {
    const event = await seedEvent({ slug: 'concurrent-event', priceKobo: 0, capacity: 10 });

    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post('/api/v1/events/concurrent-event/register')
          .send(makePayload({ email: 'race@example.com' })),
      ),
    );

    const successes = attempts.filter((r) => r.status === 201);
    const conflicts = attempts.filter((r) => r.status === 409 && r.body.code === 'ALREADY_REGISTERED');

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(4);

    const freshEvent = await EventModel.findById(event._id).lean();
    expect(freshEvent?.ticketCategories[0]?.sold).toBe(1);
    expect(await RegistrationModel.countDocuments({ eventId: event._id })).toBe(1);
    expect(await PaymentModel.countDocuments({ eventId: event._id })).toBe(1);
    expect(await TicketModel.countDocuments({ eventId: event._id })).toBe(1);
  });

  it('allows the same email to re-register after a cancelled payment, expired hold, or rejected manual transfer', async () => {
    const event = await seedEvent({ slug: 'paid-summit', priceKobo: 500000, capacity: 5 });

    // 1. Simulated Paystack registration creates pending_payment hold
    const pendingRes = await request(app)
      .post('/api/v1/events/paid-summit/register')
      .send(makePayload({ email: 'retry@example.com', paymentMethod: 'paystack' }));
    expect(pendingRes.status).toBe(201);
    expect(pendingRes.body.status).toBe('pending_payment');

    // Duplicate while pending must be rejected
    const dupWhilePending = await request(app)
      .post('/api/v1/events/paid-summit/register')
      .send(makePayload({ email: 'retry@example.com', paymentMethod: 'paystack' }));
    expect(dupWhilePending.status).toBe(409);
    expect(dupWhilePending.body.code).toBe('ALREADY_REGISTERED');

    // Fail the simulated payment -> cancels registration & releases seat
    const failRes = await request(app)
      .post('/api/v1/events/payments/verify')
      .send({ reference: pendingRes.body.paymentReference, simulatedOutcome: 'failed' });
    expect(failRes.status).toBe(200);
    expect(failRes.body.status).toBe('failed');

    let freshEvent = await EventModel.findById(event._id).lean();
    expect(freshEvent?.ticketCategories[0]?.sold).toBe(0);

    // 2. Same email can now register again; expire its hold manually and retry
    const secondPending = await request(app)
      .post('/api/v1/events/paid-summit/register')
      .send(makePayload({ email: 'retry@example.com', paymentMethod: 'paystack' }));
    expect(secondPending.status).toBe(201);

    await RegistrationModel.updateOne(
      { registrationCode: secondPending.body.registrationCode },
      { $set: { holdExpiresAt: new Date(Date.now() - 60_000) } },
    );

    // 3. Re-register with manual transfer -> expired hold is atomically released first
    const manualRes = await request(app)
      .post('/api/v1/events/paid-summit/register')
      .send(
        makePayload({
          email: 'retry@example.com',
          paymentMethod: 'manual_transfer',
          manualPayment: {
            bankName: 'GTBank',
            senderName: 'Pharez Oyelade',
            transferReference: 'NIP-123456',
          },
        }),
      );
    expect(manualRes.status).toBe(201);
    expect(manualRes.body.status).toBe('awaiting_verification');

    freshEvent = await EventModel.findById(event._id).lean();
    expect(freshEvent?.ticketCategories[0]?.sold).toBe(1);

    // Reject manual transfer -> cancels registration & frees email + seat
    const manualPayment = await PaymentModel.findOne({ reference: manualRes.body.paymentReference }).lean();
    await rejectManualTransferPayment(String(manualPayment!._id), 'Invalid alert', {
      actorId: 'admin-1',
      actorEmail: 'admin@naffs.org.ng',
      requestId: 'req-1',
      ip: '127.0.0.1',
    });

    freshEvent = await EventModel.findById(event._id).lean();
    expect(freshEvent?.ticketCategories[0]?.sold).toBe(0);

    // 4. Same email can register again and complete simulated payment
    const finalPending = await request(app)
      .post('/api/v1/events/paid-summit/register')
      .send(makePayload({ email: 'retry@example.com', paymentMethod: 'paystack' }));
    expect(finalPending.status).toBe(201);

    const verifyOk = await request(app)
      .post('/api/v1/events/payments/verify')
      .send({ reference: finalPending.body.paymentReference, simulatedOutcome: 'success' });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.status).toBe('confirmed');
    expect(verifyOk.body.ticketNumber).toMatch(/^STUD-/);
  });

  it('rolls back seat, registration, and payment atomically when free-tier ticket creation fails', async () => {
    const event = await seedEvent({ slug: 'rollback-free', priceKobo: 0, capacity: 5 });

    const originalCreate = TicketModel.create.bind(TicketModel);
    vi.spyOn(TicketModel, 'create').mockImplementationOnce(async () => {
      throw new Error('Simulated DB write failure during ticket creation');
    });

    await expect(
      createIndividualRegistration('rollback-free', makePayload({ email: 'rollback@example.com' }), {
        env: createTestEnv(uri),
        signer,
        emailProvider,
      }),
    ).rejects.toThrow('Simulated DB write failure during ticket creation');

    const freshEvent = await EventModel.findById(event._id).lean();
    expect(freshEvent?.ticketCategories[0]?.sold).toBe(0);
    expect(await RegistrationModel.countDocuments({ eventId: event._id })).toBe(0);
    expect(await PaymentModel.countDocuments({ eventId: event._id })).toBe(0);
    expect(await TicketModel.countDocuments({ eventId: event._id })).toBe(0);
    expect(sentEmails).toHaveLength(0);

    // Restore and confirm user can immediately register cleanly
    vi.spyOn(TicketModel, 'create').mockImplementation(originalCreate);
    const ok = await createIndividualRegistration(
      'rollback-free',
      makePayload({ email: 'rollback@example.com' }),
      { env: createTestEnv(uri), signer, emailProvider },
    );
    expect(ok.status).toBe('confirmed');
    expect(sentEmails).toHaveLength(1);
  });

  it('atomically cancels registration and releases seat if Paystack initialization fails, without double-decrement', async () => {
    const event = await seedEvent({ slug: 'paystack-fail', priceKobo: 500000, capacity: 5 });
    const paystackEnv = createTestEnv(uri, { PAYSTACK_SECRET_KEY: 'sk_test_1234567890' });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: false, message: 'Paystack temporarily unavailable' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      createIndividualRegistration(
        'paystack-fail',
        makePayload({ email: 'payfail@example.com', paymentMethod: 'paystack' }),
        { env: paystackEnv, signer, emailProvider },
      ),
    ).rejects.toMatchObject({ statusCode: 502, code: 'PAYSTACK_INIT_FAILED' });

    const freshEvent = await EventModel.findById(event._id).lean();
    expect(freshEvent?.ticketCategories[0]?.sold).toBe(0);

    const reg = await RegistrationModel.findOne({ email: 'payfail@example.com' }).lean();
    expect(reg?.status).toBe('cancelled');
    expect(reg?.holdExpiresAt).toBeNull();

    const payment = await PaymentModel.findOne({ registrationId: reg!._id }).lean();
    expect(payment?.status).toBe('failed');

    // User can immediately retry once Paystack recovers
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: true,
          data: { authorization_url: 'https://checkout.paystack.com/test-abc' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const retry = await createIndividualRegistration(
      'paystack-fail',
      makePayload({ email: 'payfail@example.com', paymentMethod: 'paystack' }),
      { env: paystackEnv, signer, emailProvider },
    );
    expect(retry.status).toBe('pending_payment');
    expect(retry.authorizationUrl).toBe('https://checkout.paystack.com/test-abc');
  });

  it('handles concurrent Paystack verify + webhook cleanly and issues exactly one unique ticket', async () => {
    await seedEvent({ slug: 'webhook-race', priceKobo: 500000, capacity: 5 });
    const secret = 'sk_test_webhook_race_secret';
    const paystackEnv = createTestEnv(uri, { PAYSTACK_SECRET_KEY: secret });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: true,
          data: { authorization_url: 'https://checkout.paystack.com/race-1' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const pending = await createIndividualRegistration(
      'webhook-race',
      makePayload({ email: 'webhookrace@example.com', paymentMethod: 'paystack' }),
      { env: paystackEnv, signer, emailProvider },
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: true,
          data: { status: 'success', amount: 500000, id: 998877 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const webhookBody = {
      event: 'charge.success',
      data: { reference: pending.paymentReference, amount: 500000, id: 998877 },
    };
    const rawBody = Buffer.from(JSON.stringify(webhookBody));
    const sig = createHmac('sha512', secret).update(rawBody).digest('hex');

    const [verifyRes, webhookRes] = await Promise.all([
      verifyPaystackPayment(pending.paymentReference, undefined, {
        env: paystackEnv,
        signer,
        emailProvider,
      }),
      handlePaystackWebhook(rawBody, sig, webhookBody, {
        env: paystackEnv,
        signer,
        emailProvider,
      }),
    ]);

    expect(verifyRes.status).toBe('confirmed');
    expect(webhookRes.processed || webhookRes.duplicate).toBe(true);
    expect(await TicketModel.countDocuments({ email: 'webhookrace@example.com' })).toBe(1);
  });

  it('approves manual transfer atomically and issues a unique ticket', async () => {
    await seedEvent({ slug: 'manual-approve', priceKobo: 300000, capacity: 5 });

    const manualRes = await request(app)
      .post('/api/v1/events/manual-approve/register')
      .send(
        makePayload({
          email: 'manual@example.com',
          paymentMethod: 'manual_transfer',
          manualPayment: {
            bankName: 'First Bank',
            senderName: 'Pharez Oyelade',
            transferReference: 'FBN-998877',
          },
        }),
      );
    expect(manualRes.status).toBe(201);

    const payment = await PaymentModel.findOne({ reference: manualRes.body.paymentReference }).lean();
    const approved = await approveManualTransferPayment(
      String(payment!._id),
      {
        actorId: 'admin-1',
        actorEmail: 'admin@naffs.org.ng',
        requestId: 'req-approve-1',
        ip: '127.0.0.1',
      },
      { signer, emailProvider },
    );

    expect(approved.payment.status).toBe('succeeded');
    expect(approved.ticket.ticketNumber).toMatch(/^STUD-/);
    expect(sentEmails).toHaveLength(1);
  });
});
