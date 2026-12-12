import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import {
  ATTENDEE_ROLE_PREFIX,
  NIGERIAN_STATES,
  type AttendeeRole,
  type CreateIndividualRegistrationInput,
  type EventInput,
  type EventType,
  type ToggleEventRegistrationInput,
  type UpdateEventInput,
} from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { Ed25519Signer } from '../../services/crypto/ed25519.js';
import type { IEmailProvider } from '../../services/email/email.provider.js';
import { recordAudit } from '../audit/audit.service.js';
import { InstitutionModel } from '../orgs/orgs.model.js';
import { slugifyText } from '../orgs/orgs.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import { EventModel, PaymentModel, RegistrationModel, TicketModel } from './events.model.js';
import {
  formatEventDateRange,
  generateQrDataUrl,
  renderTicketPassPdfBuffer,
} from './ticketPdf.service.js';

const PENDING_HOLD_MINUTES = 30;

export function generateRoleTicketNumber(role: AttendeeRole): string {
  const prefix = ATTENDEE_ROLE_PREFIX[role];
  const digits = String(randomInt(1000, 10000));
  return `${prefix}-${digits}`;
}

export function generateRegistrationCode(shortCode: string): string {
  const clean = shortCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'NAFFS';
  const rand = String(randomInt(100000, 1000000));
  return `${clean}-${rand}`;
}

export function verifyPaystackWebhookSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  secretKey: string | undefined,
): boolean {
  if (!rawBody || !signatureHeader || !secretKey) return false;
  const computed = createHmac('sha512', secretKey).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(computed, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return timingSafeEqual(expectedBuf, receivedBuf);
}

export function isRegistrationAllowedForEvent(event: {
  status: string;
  registrationOpen: boolean;
}): { allowed: true } | { allowed: false; code: string; message: string } {
  if (event.status !== 'published') {
    return {
      allowed: false,
      code: 'EVENT_NOT_PUBLISHED',
      message: 'This event is not currently open for public registration.',
    };
  }
  if (!event.registrationOpen) {
    return {
      allowed: false,
      code: 'REGISTRATION_PAUSED',
      message: 'Registration for this event is currently paused by the organizers.',
    };
  }
  return { allowed: true };
}

export function isCategoryEligibleForRole(
  category: { allowedRoles?: readonly string[] },
  role: AttendeeRole,
): boolean {
  if (!category.allowedRoles || category.allowedRoles.length === 0) {
    return true;
  }
  return category.allowedRoles.includes(role);
}

function normalizeEventType(raw: unknown): EventType {
  switch (String(raw ?? '')) {
    case 'leadership_summit':
    case 'zonal_summit':
      return 'leadership_summit';
    case 'global_congress':
    case 'national_camp':
      return 'global_congress';
    case 'webinar':
      return 'webinar';
    case 'conference':
    case 'other':
    default:
      return 'conference';
  }
}

function normalizeTicketCategories(
  categories: EventInput['ticketCategories'],
  existingSoldById: Map<string, number> = new Map(),
) {
  const seenIds = new Set<string>();
  return categories.map((cat, idx) => {
    const baseId = cat.id?.trim() ? slugifyText(cat.id) : slugifyText(cat.name) || `tier-${idx + 1}`;
    let id = baseId;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = `${baseId}-${suffix++}`;
    }
    seenIds.add(id);

    const existingSold = existingSoldById.get(id) ?? 0;
    const capacity = cat.capacity ?? null;
    if (capacity !== null && capacity < existingSold) {
      throw new AppError(
        400,
        'CAPACITY_BELOW_SOLD',
        `Category "${cat.name}" capacity (${capacity}) cannot be lower than already-sold seats (${existingSold}).`,
      );
    }

    return {
      id,
      name: cat.name,
      description: cat.description ?? null,
      priceKobo: cat.priceKobo,
      capacity,
      sold: existingSold,
      salesStart: cat.salesStart ?? null,
      salesEnd: cat.salesEnd ?? null,
      allowedRoles: cat.allowedRoles ?? [],
      allowsDelegation: cat.allowsDelegation ?? false,
    };
  });
}

function toPublicEventDto(doc: Record<string, unknown>) {
  const categories = Array.isArray(doc.ticketCategories)
    ? (doc.ticketCategories as Array<Record<string, unknown>>).map((cat) => {
        const capacity = cat.capacity != null ? Number(cat.capacity) : null;
        const sold = Number(cat.sold ?? 0);
        return {
          id: String(cat.id),
          name: String(cat.name),
          description: (cat.description as string | null) ?? null,
          priceKobo: Number(cat.priceKobo ?? 0),
          capacity,
          sold,
          remaining: capacity !== null ? Math.max(0, capacity - sold) : null,
          allowedRoles: (cat.allowedRoles as AttendeeRole[]) ?? [],
        };
      })
    : [];

  return {
    id: String(doc._id),
    slug: String(doc.slug),
    shortCode: String(doc.shortCode),
    title: String(doc.title),
    theme: (doc.theme as string | null) ?? null,
    type: normalizeEventType(doc.type),
    startDate: doc.startDate instanceof Date ? doc.startDate.toISOString() : String(doc.startDate),
    endDate: doc.endDate instanceof Date ? doc.endDate.toISOString() : String(doc.endDate),
    validDateRange: formatEventDateRange(
      new Date(doc.startDate as string | Date),
      new Date(doc.endDate as string | Date),
    ),
    venue: String(doc.venue),
    overview: (doc.overview as string | null) ?? null,
    accommodationInfo: (doc.accommodationInfo as string | null) ?? null,
    travelInfo: (doc.travelInfo as string | null) ?? null,
    coverImage: doc.coverImage ?? null,
    ticketCategories: categories,
    status: String(doc.status),
    registrationOpen: Boolean(doc.registrationOpen),
    popupEnabled: Boolean(doc.popupEnabled),
    popupDelaySeconds: Number(doc.popupDelaySeconds ?? 5),
    allowManualTransfer: Boolean(doc.allowManualTransfer),
    bankDetails: doc.allowManualTransfer ? (doc.bankDetails ?? null) : null,
  };
}

/**
 * Lazily expires stale unpaid Paystack holds and returns their seats to the category pool.
 */
async function releaseExpiredHolds(eventId: mongoose.Types.ObjectId): Promise<void> {
  const now = new Date();
  const expiredRegs = await RegistrationModel.find({
    eventId,
    status: 'pending_payment',
    holdExpiresAt: { $ne: null, $lt: now },
  })
    .select('_id categoryId paymentId')
    .lean();

  if (expiredRegs.length === 0) return;

  for (const reg of expiredRegs) {
    const marked = await RegistrationModel.findOneAndUpdate(
      { _id: reg._id, status: 'pending_payment' },
      { $set: { status: 'expired' } },
      { new: false },
    );
    if (!marked) continue;

    await EventModel.updateOne(
      { _id: eventId, 'ticketCategories.id': reg.categoryId, 'ticketCategories.sold': { $gt: 0 } },
      { $inc: { 'ticketCategories.$.sold': -1 } },
    );
    if (reg.paymentId) {
      await PaymentModel.updateOne(
        { _id: reg.paymentId, status: 'pending' },
        { $set: { status: 'failed' } },
      );
    }
  }
}

async function allocateUniqueTicketNumber(role: AttendeeRole): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const candidate = generateRoleTicketNumber(role);
    const exists = await TicketModel.exists({ ticketNumber: candidate });
    if (!exists) return candidate;
  }
  const prefix = ATTENDEE_ROLE_PREFIX[role];
  return `${prefix}-${randomInt(10000, 99999)}`;
}

async function issueTicketForRegistration(
  registrationId: mongoose.Types.ObjectId,
  deps: { signer: Ed25519Signer; emailProvider: IEmailProvider },
) {
  const existingTicket = await TicketModel.findOne({ registrationId }).lean();
  if (existingTicket) {
    return existingTicket;
  }

  const registration = await RegistrationModel.findById(registrationId);
  if (!registration) {
    throw new AppError(404, 'REGISTRATION_NOT_FOUND', 'Registration not found');
  }
  const event = await EventModel.findById(registration.eventId).lean();
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  const ticketNumber = await allocateUniqueTicketNumber(registration.attendeeRole as AttendeeRole);
  const qrToken = deps.signer.signPayload({
    e: event.shortCode.replace(/\s+/g, ''),
    t: ticketNumber,
    c: registration.categoryId.slice(0, 12),
  });

  const ticket = await TicketModel.create({
    registrationId: registration._id,
    eventId: event._id,
    categoryId: registration.categoryId,
    categoryName: registration.categoryName,
    attendeeRole: registration.attendeeRole,
    fullName: registration.fullName,
    email: registration.email,
    fellowshipName: registration.fellowshipName,
    stateName: registration.stateName,
    ticketNumber,
    qrToken,
    status: 'active',
    issuedAt: new Date(),
  });

  registration.status = 'confirmed';
  registration.holdExpiresAt = null;
  registration.ticketId = ticket._id;
  await registration.save();

  // Best-effort confirmation email (never blocks ticket issuance)
  const validRange = formatEventDateRange(event.startDate, event.endDate);
  void deps.emailProvider
    .send({
      to: registration.email,
      subject: `Your NaFFS Pass for ${event.title} (${ticketNumber})`,
      text: `Hello ${registration.fullName},\n\nYour registration for ${event.title} (${validRange}) is confirmed.\nTicket / Personnel ID: ${ticketNumber}\nRegistration Code: ${registration.registrationCode}\nFellowship: ${registration.fellowshipName}\nState: ${registration.stateName}\nVenue: ${event.venue}\n\nKeep your ticket pass ready for fast check-in at the venue.`,
    })
    .catch(() => {});

  return ticket.toObject();
}

// ---------------------------------------------------------------------------
// Admin Event Operations
// ---------------------------------------------------------------------------

export async function listAdminEvents() {
  const events = await EventModel.find().sort({ startDate: -1, createdAt: -1 }).lean();
  const counts = await RegistrationModel.aggregate<{
    _id: mongoose.Types.ObjectId;
    confirmedCount: number;
    awaitingVerificationCount: number;
    totalCount: number;
  }>([
    { $match: { status: { $in: ['confirmed', 'awaiting_verification', 'pending_payment'] } } },
    {
      $group: {
        _id: '$eventId',
        confirmedCount: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
        awaitingVerificationCount: {
          $sum: { $cond: [{ $eq: ['$status', 'awaiting_verification'] }, 1, 0] },
        },
        totalCount: { $sum: 1 },
      },
    },
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c]));

  return events.map((ev) => {
    const stats = countMap.get(String(ev._id));
    return {
      ...toPublicEventDto(ev as unknown as Record<string, unknown>),
      bankDetails: ev.bankDetails ?? null,
      stats: {
        confirmed: stats?.confirmedCount ?? 0,
        awaitingVerification: stats?.awaitingVerificationCount ?? 0,
        totalActive: stats?.totalCount ?? 0,
      },
      createdAt: ev.createdAt,
      updatedAt: ev.updatedAt,
    };
  });
}

export async function createAdminEvent(
  input: EventInput,
  ed25519KeyId: string,
  audit: AuditActorCtx,
) {
  const existing = await EventModel.findOne({ slug: input.slug }).lean();
  if (existing) {
    throw new AppError(409, 'EVENT_SLUG_EXISTS', 'An event with this slug already exists');
  }

  if (input.popupEnabled) {
    await EventModel.updateMany({ popupEnabled: true }, { $set: { popupEnabled: false } });
  }

  const created = await EventModel.create({
    slug: input.slug,
    shortCode: input.shortCode.toUpperCase(),
    title: input.title,
    theme: input.theme ?? null,
    type: input.type,
    startDate: input.startDate,
    endDate: input.endDate,
    venue: input.venue,
    stateId:
      input.stateId && mongoose.isValidObjectId(input.stateId)
        ? new mongoose.Types.ObjectId(input.stateId)
        : null,
    overview: input.overview ?? null,
    accommodationInfo: input.accommodationInfo ?? null,
    travelInfo: input.travelInfo ?? null,
    coverImage: input.coverImage ?? null,
    ed25519KeyId,
    ticketCategories: normalizeTicketCategories(input.ticketCategories),
    status: input.status,
    registrationOpen: input.registrationOpen,
    popupEnabled: input.popupEnabled,
    popupDelaySeconds: input.popupDelaySeconds,
    allowManualTransfer: input.allowManualTransfer,
    bankDetails: input.bankDetails ?? null,
  });

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'event.created',
    entity: 'event',
    entityId: String(created._id),
    diff: {
      slug: created.slug,
      title: created.title,
      status: created.status,
      registrationOpen: created.registrationOpen,
    },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return toPublicEventDto(created.toObject() as unknown as Record<string, unknown>);
}

export async function updateAdminEvent(
  id: string,
  patch: UpdateEventInput,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid event id');
  }

  const event = await EventModel.findById(id);
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  if (patch.slug && patch.slug !== event.slug) {
    const conflict = await EventModel.findOne({ slug: patch.slug, _id: { $ne: event._id } }).lean();
    if (conflict) {
      throw new AppError(409, 'EVENT_SLUG_EXISTS', 'Another event already uses this slug');
    }
    event.slug = patch.slug;
  }

  const before = {
    status: event.status,
    registrationOpen: event.registrationOpen,
    popupEnabled: event.popupEnabled,
    title: event.title,
  };

  if (patch.popupEnabled === true && !event.popupEnabled) {
    await EventModel.updateMany(
      { _id: { $ne: event._id }, popupEnabled: true },
      { $set: { popupEnabled: false } },
    );
  }

  if (patch.shortCode !== undefined) event.shortCode = patch.shortCode.toUpperCase();
  if (patch.title !== undefined) event.title = patch.title;
  if (patch.theme !== undefined) event.theme = patch.theme;
  if (patch.type !== undefined) event.type = patch.type;
  if (patch.startDate !== undefined) event.startDate = patch.startDate;
  if (patch.endDate !== undefined) event.endDate = patch.endDate;
  if (event.endDate < event.startDate) {
    throw new AppError(400, 'INVALID_DATES', 'End date must be on or after start date');
  }
  if (patch.venue !== undefined) event.venue = patch.venue;
  if (patch.stateId !== undefined) {
    event.stateId =
      patch.stateId && mongoose.isValidObjectId(patch.stateId)
        ? new mongoose.Types.ObjectId(patch.stateId)
        : null;
  }
  if (patch.overview !== undefined) event.overview = patch.overview;
  if (patch.accommodationInfo !== undefined) event.accommodationInfo = patch.accommodationInfo;
  if (patch.travelInfo !== undefined) event.travelInfo = patch.travelInfo;
  if (patch.coverImage !== undefined) event.coverImage = patch.coverImage ?? undefined;
  if (patch.status !== undefined) event.status = patch.status;
  if (patch.registrationOpen !== undefined) event.registrationOpen = patch.registrationOpen;
  if (patch.popupEnabled !== undefined) event.popupEnabled = patch.popupEnabled;
  if (patch.popupDelaySeconds !== undefined) event.popupDelaySeconds = patch.popupDelaySeconds;
  if (patch.allowManualTransfer !== undefined) event.allowManualTransfer = patch.allowManualTransfer;
  if (patch.bankDetails !== undefined) event.bankDetails = patch.bankDetails ?? undefined;

  if (patch.ticketCategories !== undefined) {
    const existingSoldMap = new Map(event.ticketCategories.map((c) => [c.id, c.sold]));
    const normalized = normalizeTicketCategories(patch.ticketCategories, existingSoldMap);
    event.set('ticketCategories', normalized);
  }

  await event.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'event.updated',
    entity: 'event',
    entityId: String(event._id),
    diff: {
      before,
      after: {
        status: event.status,
        registrationOpen: event.registrationOpen,
        popupEnabled: event.popupEnabled,
        title: event.title,
      },
    },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return toPublicEventDto(event.toObject() as unknown as Record<string, unknown>);
}

export async function toggleEventRegistration(
  id: string,
  input: ToggleEventRegistrationInput,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid event id');
  }

  const event = await EventModel.findById(id);
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  const before = {
    status: event.status,
    registrationOpen: event.registrationOpen,
    popupEnabled: event.popupEnabled,
  };

  event.registrationOpen = input.registrationOpen;
  // Auto-publish draft event when admin explicitly opens registration
  if (input.registrationOpen && event.status === 'draft') {
    event.status = 'published';
  }
  if (input.popupEnabled !== undefined) {
    if (input.popupEnabled) {
      await EventModel.updateMany(
        { _id: { $ne: event._id }, popupEnabled: true },
        { $set: { popupEnabled: false } },
      );
    }
    event.popupEnabled = input.popupEnabled;
  }

  await event.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: input.registrationOpen ? 'event.registration_opened' : 'event.registration_paused',
    entity: 'event',
    entityId: String(event._id),
    diff: {
      before,
      after: {
        status: event.status,
        registrationOpen: event.registrationOpen,
        popupEnabled: event.popupEnabled,
      },
    },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return toPublicEventDto(event.toObject() as unknown as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Public Event Reads
// ---------------------------------------------------------------------------

export async function listPublicEvents() {
  const events = await EventModel.find({ status: { $in: ['published', 'closed'] } })
    .sort({ registrationOpen: -1, startDate: 1 })
    .lean();

  return events.map((ev) => toPublicEventDto(ev as unknown as Record<string, unknown>));
}

export async function getPublicEventBySlug(slug: string) {
  const event = await EventModel.findOne({
    slug: slug.trim().toLowerCase(),
    status: { $in: ['published', 'closed'] },
  }).lean();

  if (!event) {
    return null;
  }

  await releaseExpiredHolds(event._id as mongoose.Types.ObjectId);
  const fresh = await EventModel.findById(event._id).lean();
  return fresh ? toPublicEventDto(fresh as unknown as Record<string, unknown>) : null;
}

export async function getPublicActivePopupEvent() {
  const event = await EventModel.findOne({
    status: 'published',
    registrationOpen: true,
    popupEnabled: true,
  })
    .sort({ startDate: 1 })
    .lean();

  if (!event) return null;
  return toPublicEventDto(event as unknown as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Individual Registration, Payments & Ticket Issuance
// ---------------------------------------------------------------------------

export async function createIndividualRegistration(
  slug: string,
  input: CreateIndividualRegistrationInput,
  deps: { env: AppEnv; signer: Ed25519Signer; emailProvider: IEmailProvider },
) {
  const event = await EventModel.findOne({ slug: slug.trim().toLowerCase() }).lean();
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  const gate = isRegistrationAllowedForEvent(event);
  if (!gate.allowed) {
    throw new AppError(409, gate.code, gate.message);
  }

  await releaseExpiredHolds(event._id as mongoose.Types.ObjectId);

  const category = event.ticketCategories.find((c) => c.id === input.categoryId);
  if (!category) {
    throw new AppError(400, 'INVALID_CATEGORY', 'Selected ticket category was not found');
  }

  if (!isCategoryEligibleForRole(category, input.attendeeRole)) {
    throw new AppError(
      400,
      'ROLE_NOT_ELIGIBLE',
      `Ticket category "${category.name}" is not available for the selected attendee role.`,
    );
  }

  if (category.priceKobo === 0 && input.paymentMethod !== 'free') {
    throw new AppError(400, 'FREE_EVENT_METHOD', 'Use paymentMethod="free" for free ticket tiers.');
  }
  if (category.priceKobo > 0 && input.paymentMethod === 'free') {
    throw new AppError(
      400,
      'PAYMENT_REQUIRED',
      'This ticket tier requires Paystack or Manual Bank Transfer.',
    );
  }
  if (input.paymentMethod === 'manual_transfer' && !event.allowManualTransfer) {
    throw new AppError(
      400,
      'MANUAL_TRANSFER_DISABLED',
      'Manual bank transfer is not enabled for this event.',
    );
  }

  const stateEntry = NIGERIAN_STATES.find((s) => s.slug === input.stateSlug);
  if (!stateEntry) {
    throw new AppError(400, 'INVALID_STATE', 'Selected state is not a valid Nigerian state');
  }

  let institutionObjectId: mongoose.Types.ObjectId | null = null;
  if (input.institutionId && mongoose.isValidObjectId(input.institutionId)) {
    const inst = await InstitutionModel.findById(input.institutionId).select('_id').lean();
    if (inst) institutionObjectId = inst._id as mongoose.Types.ObjectId;
  }

  // Atomic conditional seat reservation (enforces capacity only when configured)
  const categoryMatch: Record<string, unknown> = { id: category.id };
  if (category.capacity != null) {
    categoryMatch.sold = { $lt: category.capacity };
  }

  const reserved = await EventModel.findOneAndUpdate(
    {
      _id: event._id,
      status: 'published',
      registrationOpen: true,
      ticketCategories: {
        $elemMatch: categoryMatch,
      },
    },
    { $inc: { 'ticketCategories.$.sold': 1 } },
    { new: true },
  );

  if (!reserved) {
    throw new AppError(
      409,
      'CATEGORY_SOLD_OUT',
      category.capacity != null
        ? `Sorry, "${category.name}" has reached capacity or registration was just paused.`
        : 'Registration for this event was just paused.',
    );
  }

  const registrationCode = generateRegistrationCode(event.shortCode);
  const paymentReference = `NAFFS-${Date.now().toString(36).toUpperCase()}-${randomInt(1000, 9999)}`;

  try {
    const initialStatus =
      input.paymentMethod === 'free'
        ? 'confirmed'
        : input.paymentMethod === 'manual_transfer'
          ? 'awaiting_verification'
          : 'pending_payment';

    const holdExpiresAt =
      input.paymentMethod === 'paystack'
        ? new Date(Date.now() + PENDING_HOLD_MINUTES * 60 * 1000)
        : null;

    const registration = await RegistrationModel.create({
      eventId: event._id,
      registrationCode,
      type: 'individual',
      delegateCount: 1,
      attendeeRole: input.attendeeRole,
      categoryId: category.id,
      categoryName: category.name,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      stateSlug: stateEntry.slug,
      stateName: stateEntry.name,
      fellowshipName: input.fellowshipName,
      institutionId: institutionObjectId,
      amountKobo: category.priceKobo,
      paymentMethod: input.paymentMethod,
      status: initialStatus,
      holdExpiresAt,
      consentAcceptedAt: new Date(),
    });

    // Path 1: Free Ticket -> Immediate Ticket Issuance
    if (input.paymentMethod === 'free') {
      const payment = await PaymentModel.create({
        registrationId: registration._id,
        eventId: event._id,
        provider: 'free',
        mode: 'live',
        reference: paymentReference,
        amountKobo: 0,
        status: 'succeeded',
        verifiedAt: new Date(),
      });
      registration.paymentId = payment._id;
      await registration.save();

      const ticket = await issueTicketForRegistration(registration._id, deps);
      const qrDataUrl = await generateQrDataUrl(ticket.qrToken);

      return {
        status: 'confirmed' as const,
        registrationCode: registration.registrationCode,
        paymentReference,
        ticket: {
          ticketNumber: ticket.ticketNumber,
          qrToken: ticket.qrToken,
          qrDataUrl,
          fullName: ticket.fullName,
          attendeeRole: ticket.attendeeRole,
          categoryName: ticket.categoryName,
          fellowshipName: ticket.fellowshipName,
          stateName: ticket.stateName,
          email: ticket.email,
          issuedAt: ticket.issuedAt,
        },
      };
    }

    // Path 2: Manual Bank Transfer -> Pending Admin Verification
    if (input.paymentMethod === 'manual_transfer') {
      const payment = await PaymentModel.create({
        registrationId: registration._id,
        eventId: event._id,
        provider: 'manual_transfer',
        mode: 'live',
        reference: paymentReference,
        amountKobo: category.priceKobo,
        status: 'awaiting_verification',
        manualProof: {
          bankName: input.manualPayment!.bankName,
          senderName: input.manualPayment!.senderName,
          transferReference: input.manualPayment!.transferReference,
          submittedAt: new Date(),
        },
      });
      registration.paymentId = payment._id;
      await registration.save();

      return {
        status: 'awaiting_verification' as const,
        registrationCode: registration.registrationCode,
        paymentReference,
        message:
          'Your registration is recorded and your bank transfer details have been submitted for admin verification. Once approved, you can retrieve your event pass using your email address.',
      };
    }

    // Path 3: Paystack (Real Test/Live API when configured, or Dev Simulated Test Checkout)
    let authorizationUrl: string | null = null;
    let paystackMode: 'live' | 'test' | 'simulated' = 'simulated';

    const secretKey = deps.env.PAYSTACK_SECRET_KEY;
    if (secretKey) {
      paystackMode = secretKey.startsWith('sk_live_') ? 'live' : 'test';
      const primaryOrigin =
        deps.env.CORS_ORIGINS.split(',')
          .map((o) => o.trim())
          .find(Boolean) ?? 'http://localhost:3000';
      const callbackUrl = `${primaryOrigin.replace(/\/$/, '')}/events/${event.slug}/register?verifyRef=${encodeURIComponent(paymentReference)}`;

      const initRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: input.email,
          amount: category.priceKobo,
          reference: paymentReference,
          callback_url: callbackUrl,
          metadata: {
            registrationId: String(registration._id),
            registrationCode,
            eventSlug: event.slug,
            attendeeRole: input.attendeeRole,
          },
        }),
        signal: AbortSignal.timeout(10000),
      });

      const initJson = (await initRes.json()) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string };
      };

      if (!initRes.ok || !initJson.status || !initJson.data?.authorization_url) {
        throw new AppError(
          502,
          'PAYSTACK_INIT_FAILED',
          initJson.message ?? 'Could not initialize Paystack checkout. Please try again.',
        );
      }

      authorizationUrl = initJson.data.authorization_url;
    } else if (deps.env.NODE_ENV === 'production') {
      throw new AppError(
        503,
        'PAYSTACK_UNCONFIGURED',
        'Online card payment is not yet configured. Please use Manual Bank Transfer or contact secretariat.',
      );
    }

    const payment = await PaymentModel.create({
      registrationId: registration._id,
      eventId: event._id,
      provider: 'paystack',
      mode: paystackMode,
      reference: paymentReference,
      amountKobo: category.priceKobo,
      status: 'pending',
      authorizationUrl,
    });
    registration.paymentId = payment._id;
    await registration.save();

    return {
      status: 'pending_payment' as const,
      registrationCode: registration.registrationCode,
      paymentReference,
      amountKobo: category.priceKobo,
      paymentMode: paystackMode,
      authorizationUrl,
      simulatedCheckout: paystackMode === 'simulated',
    };
  } catch (err) {
    // Roll back atomically reserved seat if registration/payment creation failed
    await EventModel.updateOne(
      { _id: event._id, 'ticketCategories.id': category.id, 'ticketCategories.sold': { $gt: 0 } },
      { $inc: { 'ticketCategories.$.sold': -1 } },
    );
    throw err;
  }
}

export async function verifyPaystackPayment(
  reference: string,
  simulatedOutcome: 'success' | 'failed' | undefined,
  deps: { env: AppEnv; signer: Ed25519Signer; emailProvider: IEmailProvider },
) {
  const payment = await PaymentModel.findOne({ reference: reference.trim() });
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment reference not found');
  }

  const registration = await RegistrationModel.findById(payment.registrationId);
  if (!registration) {
    throw new AppError(404, 'REGISTRATION_NOT_FOUND', 'Associated registration not found');
  }

  if (payment.status === 'succeeded') {
    const ticket = await issueTicketForRegistration(registration._id, deps);
    const qrDataUrl = await generateQrDataUrl(ticket.qrToken);
    return {
      status: 'confirmed' as const,
      registrationCode: registration.registrationCode,
      ticketNumber: ticket.ticketNumber,
      email: ticket.email,
      qrDataUrl,
    };
  }

  if (payment.mode === 'simulated') {
    if (deps.env.NODE_ENV === 'production') {
      throw new AppError(403, 'SIMULATION_DISABLED', 'Simulated test checkout is disabled in production.');
    }

    if (simulatedOutcome === 'failed') {
      payment.status = 'failed';
      await payment.save();
      if (registration.status === 'pending_payment') {
        registration.status = 'cancelled';
        await registration.save();
        await EventModel.updateOne(
          {
            _id: registration.eventId,
            'ticketCategories.id': registration.categoryId,
            'ticketCategories.sold': { $gt: 0 },
          },
          { $inc: { 'ticketCategories.$.sold': -1 } },
        );
      }
      return {
        status: 'failed' as const,
        registrationCode: registration.registrationCode,
      };
    }

    payment.status = 'succeeded';
    payment.verifiedAt = new Date();
    payment.verifiedBy = 'simulated-test-checkout';
    await payment.save();

    const ticket = await issueTicketForRegistration(registration._id, deps);
    const qrDataUrl = await generateQrDataUrl(ticket.qrToken);
    return {
      status: 'confirmed' as const,
      registrationCode: registration.registrationCode,
      ticketNumber: ticket.ticketNumber,
      email: ticket.email,
      qrDataUrl,
    };
  }

  // Live / Paystack Test API verification
  const secretKey = deps.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    throw new AppError(503, 'PAYSTACK_UNCONFIGURED', 'Paystack secret key is not configured');
  }

  const verifyRes = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(payment.reference)}`,
    {
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(10000),
    },
  );
  const verifyJson = (await verifyRes.json()) as {
    status?: boolean;
    data?: { status?: string; amount?: number; id?: number | string };
  };

  if (
    verifyRes.ok &&
    verifyJson.status &&
    verifyJson.data?.status === 'success' &&
    Number(verifyJson.data.amount) >= payment.amountKobo
  ) {
    payment.status = 'succeeded';
    payment.verifiedAt = new Date();
    payment.verifiedBy = 'paystack-verify';
    if (verifyJson.data.id) {
      const evId = String(verifyJson.data.id);
      if (!payment.webhookEventIds.includes(evId)) {
        payment.webhookEventIds.push(evId);
      }
    }
    await payment.save();

    const ticket = await issueTicketForRegistration(registration._id, deps);
    const qrDataUrl = await generateQrDataUrl(ticket.qrToken);
    return {
      status: 'confirmed' as const,
      registrationCode: registration.registrationCode,
      ticketNumber: ticket.ticketNumber,
      email: ticket.email,
      qrDataUrl,
    };
  }

  return {
    status: 'pending' as const,
    registrationCode: registration.registrationCode,
    gatewayStatus: verifyJson.data?.status ?? 'pending',
  };
}

export async function handlePaystackWebhook(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  body: Record<string, unknown>,
  deps: { env: AppEnv; signer: Ed25519Signer; emailProvider: IEmailProvider },
) {
  if (!verifyPaystackWebhookSignature(rawBody, signatureHeader, deps.env.PAYSTACK_SECRET_KEY)) {
    throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Paystack webhook signature');
  }

  const eventType = String(body.event ?? '');
  const data = (body.data ?? {}) as Record<string, unknown>;
  const reference = typeof data.reference === 'string' ? data.reference : '';
  const eventId = data.id !== undefined ? String(data.id) : `${eventType}:${reference}`;

  if (eventType !== 'charge.success' || !reference) {
    return { ignored: true };
  }

  const payment = await PaymentModel.findOne({ reference });
  if (!payment) {
    return { ignored: true };
  }

  // Idempotent guard against duplicate webhook deliveries
  if (payment.webhookEventIds.includes(eventId) || payment.status === 'succeeded') {
    return { duplicate: true };
  }

  const paidAmount = Number(data.amount ?? 0);
  if (paidAmount < payment.amountKobo) {
    throw new AppError(400, 'AMOUNT_MISMATCH', 'Paid amount is less than required ticket amount');
  }

  payment.webhookEventIds.push(eventId);
  payment.status = 'succeeded';
  payment.verifiedAt = new Date();
  payment.verifiedBy = 'paystack-webhook';
  await payment.save();

  await issueTicketForRegistration(payment.registrationId as mongoose.Types.ObjectId, deps);
  return { processed: true };
}

// ---------------------------------------------------------------------------
// Admin Registrations, Manual Transfer Queue & CSV Export
// ---------------------------------------------------------------------------

export async function listAdminEventRegistrations(
  eventId: string,
  params: { status?: string; role?: string; q?: string },
) {
  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid event id');
  }

  const filter: Record<string, unknown> = { eventId: new mongoose.Types.ObjectId(eventId) };
  if (params.status) filter.status = params.status;
  if (params.role) filter.attendeeRole = params.role;
  if (params.q?.trim()) {
    const escaped = params.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { fullName: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
      { fellowshipName: { $regex: escaped, $options: 'i' } },
      { registrationCode: { $regex: escaped, $options: 'i' } },
    ];
  }

  const items = await RegistrationModel.find(filter)
    .populate('paymentId', 'provider mode reference amountKobo status manualProof verifiedBy verifiedAt')
    .populate('ticketId', 'ticketNumber status issuedAt')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  return { items };
}

export async function approveManualTransferPayment(
  paymentId: string,
  audit: AuditActorCtx,
  deps: { signer: Ed25519Signer; emailProvider: IEmailProvider },
) {
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid payment id');
  }

  const payment = await PaymentModel.findById(paymentId);
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
  }
  if (payment.provider !== 'manual_transfer') {
    throw new AppError(400, 'INVALID_PROVIDER', 'Only manual bank transfer payments can be manually approved');
  }
  if (payment.status === 'succeeded') {
    const existing = await issueTicketForRegistration(
      payment.registrationId as mongoose.Types.ObjectId,
      deps,
    );
    return { payment: payment.toObject(), ticket: existing };
  }

  payment.status = 'succeeded';
  payment.verifiedBy = audit.actorEmail;
  payment.verifiedAt = new Date();
  await payment.save();

  const ticket = await issueTicketForRegistration(
    payment.registrationId as mongoose.Types.ObjectId,
    deps,
  );

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'payment.manual_approved',
    entity: 'payment',
    entityId: String(payment._id),
    diff: { reference: payment.reference, ticketNumber: ticket.ticketNumber },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return { payment: payment.toObject(), ticket };
}

export async function rejectManualTransferPayment(
  paymentId: string,
  reason: string | undefined,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid payment id');
  }

  const payment = await PaymentModel.findById(paymentId);
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
  }
  if (payment.status === 'succeeded') {
    throw new AppError(409, 'ALREADY_APPROVED', 'Cannot reject an already-approved payment');
  }

  payment.status = 'rejected';
  payment.rejectionReason = reason?.trim() || 'Transfer could not be verified against bank alert';
  payment.verifiedBy = audit.actorEmail;
  payment.verifiedAt = new Date();
  await payment.save();

  const reg = await RegistrationModel.findById(payment.registrationId);
  if (reg && reg.status !== 'cancelled') {
    reg.status = 'cancelled';
    await reg.save();
    await EventModel.updateOne(
      { _id: reg.eventId, 'ticketCategories.id': reg.categoryId, 'ticketCategories.sold': { $gt: 0 } },
      { $inc: { 'ticketCategories.$.sold': -1 } },
    );
  }

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'payment.manual_rejected',
    entity: 'payment',
    entityId: String(payment._id),
    diff: { reference: payment.reference, reason: payment.rejectionReason },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return { payment: payment.toObject() };
}

export async function exportEventRegistrationsCsv(eventId: string, audit: AuditActorCtx) {
  const { items } = await listAdminEventRegistrations(eventId, {});

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'registrations.exported_csv',
    entity: 'event',
    entityId: eventId,
    diff: { rowCount: items.length },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const headers = [
    'registrationCode',
    'ticketNumber',
    'fullName',
    'email',
    'phone',
    'attendeeRole',
    'categoryName',
    'fellowshipName',
    'stateName',
    'paymentMethod',
    'amountNaira',
    'status',
    'createdAt',
  ];

  const rows = items.map((row) => {
    const ticketObj = row.ticketId as { ticketNumber?: string } | null | undefined;
    return [
      row.registrationCode,
      ticketObj?.ticketNumber ?? '',
      row.fullName,
      row.email,
      row.phone,
      row.attendeeRole,
      row.categoryName,
      row.fellowshipName,
      row.stateName,
      row.paymentMethod,
      (Number(row.amountKobo ?? 0) / 100).toFixed(2),
      row.status,
      row.createdAt ? new Date(row.createdAt).toISOString() : '',
    ]
      .map(escapeCsv)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

// ---------------------------------------------------------------------------
// Public Ticket Retrieval & PDF Streaming
// ---------------------------------------------------------------------------

async function loadAuthorizedTicket(
  ticketNumber: string,
  guard: { email?: string; code?: string },
) {
  const normalizedTicket = ticketNumber.trim().toUpperCase();
  const ticket = await TicketModel.findOne({ ticketNumber: normalizedTicket }).lean();
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }

  const registration = await RegistrationModel.findById(ticket.registrationId).lean();
  const event = await EventModel.findById(ticket.eventId).lean();
  if (!registration || !event) {
    throw new AppError(404, 'TICKET_INCOMPLETE', 'Associated event or registration not found');
  }

  const emailMatch =
    guard.email?.trim() && guard.email.trim().toLowerCase() === ticket.email.toLowerCase();
  const codeMatch =
    guard.code?.trim() &&
    guard.code.trim().toUpperCase() === registration.registrationCode.toUpperCase();

  if (!emailMatch && !codeMatch) {
    throw new AppError(
      403,
      'TICKET_VERIFICATION_REQUIRED',
      'Provide the registrant email or registration code to view this ticket pass.',
    );
  }

  return { ticket, registration, event };
}

export async function getPublicTicketPass(
  ticketNumber: string,
  guard: { email?: string; code?: string },
) {
  const { ticket, registration, event } = await loadAuthorizedTicket(ticketNumber, guard);
  const qrDataUrl = await generateQrDataUrl(ticket.qrToken);

  return {
    ticket: {
      ticketNumber: ticket.ticketNumber,
      registrationCode: registration.registrationCode,
      qrToken: ticket.qrToken,
      qrDataUrl,
      fullName: ticket.fullName,
      attendeeRole: ticket.attendeeRole as AttendeeRole,
      categoryName: ticket.categoryName,
      fellowshipName: ticket.fellowshipName,
      stateName: ticket.stateName,
      status: ticket.status,
      issuedAt: ticket.issuedAt,
      event: {
        slug: event.slug,
        shortCode: event.shortCode,
        title: event.title,
        venue: event.venue,
        startDate: event.startDate,
        endDate: event.endDate,
        validDateRange: formatEventDateRange(event.startDate, event.endDate),
      },
    },
  };
}

export async function getPublicTicketPdfBuffer(
  ticketNumber: string,
  guard: { email?: string; code?: string },
): Promise<{ filename: string; buffer: Buffer }> {
  const { ticket, event } = await loadAuthorizedTicket(ticketNumber, guard);
  const buffer = await renderTicketPassPdfBuffer({
    eventShortCode: event.shortCode,
    eventTitle: event.title,
    eventVenue: event.venue,
    validDateRange: formatEventDateRange(event.startDate, event.endDate),
    fullName: ticket.fullName,
    attendeeRole: ticket.attendeeRole as AttendeeRole,
    categoryName: ticket.categoryName,
    fellowshipName: ticket.fellowshipName,
    stateName: ticket.stateName,
    ticketNumber: ticket.ticketNumber,
    qrToken: ticket.qrToken,
  });

  return {
    filename: `${ticket.ticketNumber}.pdf`,
    buffer,
  };
}

export async function lookupPublicTicket(params: { email: string; code?: string }) {
  const email = params.email.trim().toLowerCase();
  const code = params.code?.trim().toUpperCase();

  if (code) {
    const reg = await RegistrationModel.findOne({
      email,
      registrationCode: code,
    }).lean();

    if (reg?.ticketId) {
      const ticket = await TicketModel.findById(reg.ticketId).lean();
      if (ticket) {
        const result = await getPublicTicketPass(ticket.ticketNumber, { email });
        return { ...result, tickets: [result.ticket] };
      }
    }

    if (reg) {
      return {
        pendingStatus: reg.status,
        registrationCode: reg.registrationCode,
        message:
          reg.status === 'awaiting_verification'
            ? 'Your manual bank transfer is currently awaiting admin verification.'
            : 'Your payment has not yet been confirmed.',
      };
    }

    // Also allow lookup by ticketNumber directly as `code`
    const byTicket = await TicketModel.findOne({ ticketNumber: code, email }).lean();
    if (byTicket) {
      const result = await getPublicTicketPass(byTicket.ticketNumber, { email });
      return { ...result, tickets: [result.ticket] };
    }

    throw new AppError(
      404,
      'TICKET_NOT_FOUND',
      'No registration or ticket matched that email and code.',
    );
  }

  // Email-only lookup: return all active passes for this email (newest first), or latest pending status
  const activeTickets = await TicketModel.find({ email, status: 'active' })
    .sort({ issuedAt: -1 })
    .limit(10)
    .lean();

  if (activeTickets.length > 0) {
    const passes = await Promise.all(
      activeTickets.map((t) => getPublicTicketPass(t.ticketNumber, { email })),
    );
    return {
      ticket: passes[0]!.ticket,
      tickets: passes.map((p) => p.ticket),
    };
  }

  const latestReg = await RegistrationModel.findOne({ email }).sort({ createdAt: -1 }).lean();
  if (latestReg?.ticketId) {
    const ticket = await TicketModel.findById(latestReg.ticketId).lean();
    if (ticket) {
      const result = await getPublicTicketPass(ticket.ticketNumber, { email });
      return { ...result, tickets: [result.ticket] };
    }
  }

  if (latestReg) {
    return {
      pendingStatus: latestReg.status,
      registrationCode: latestReg.registrationCode,
      message:
        latestReg.status === 'awaiting_verification'
          ? 'Your manual bank transfer is currently awaiting admin verification.'
          : 'Your payment has not yet been confirmed.',
    };
  }

  throw new AppError(
    404,
    'TICKET_NOT_FOUND',
    'No registration or ticket was found for that email address.',
  );
}
