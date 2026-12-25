import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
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
import {
  ACTIVE_REGISTRATION_STATUSES,
  EventModel,
  PaymentModel,
  RegistrationModel,
  TicketModel,
} from './events.model.js';
import {
  formatEventDateRange,
  generateQrDataUrl,
  renderTicketPassPdfBuffer,
} from './ticketPdf.service.js';

const PENDING_HOLD_MINUTES = 30;
const MAX_CODE_COLLISION_RETRIES = 5;

interface MongoDuplicateKeyError {
  code?: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

function getDuplicateKeyFields(err: unknown): string[] {
  if (!err || typeof err !== 'object') return [];
  const e = err as MongoDuplicateKeyError;
  if (e.code !== 11000) return [];
  if (e.keyPattern && typeof e.keyPattern === 'object') {
    return Object.keys(e.keyPattern);
  }
  if (e.keyValue && typeof e.keyValue === 'object') {
    return Object.keys(e.keyValue);
  }
  return [];
}

function isDuplicateKeyError(err: unknown, field?: string): boolean {
  if (!err || typeof err !== 'object' || (err as MongoDuplicateKeyError).code !== 11000) {
    return false;
  }
  if (!field) return true;
  return getDuplicateKeyFields(err).includes(field);
}

function isRetryableCodeCollision(err: unknown): boolean {
  return (
    isDuplicateKeyError(err, 'registrationCode') ||
    isDuplicateKeyError(err, 'ticketNumber') ||
    isDuplicateKeyError(err, 'reference')
  );
}

async function runInTransaction<T>(
  fn: (session: mongoose.ClientSession) => Promise<T>,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function buildAlreadyRegisteredError(status?: string): AppError {
  if (status === 'awaiting_verification') {
    return new AppError(
      409,
      'ALREADY_REGISTERED',
      'A registration for this email is already awaiting bank transfer verification for this event.',
    );
  }
  if (status === 'pending_payment') {
    return new AppError(
      409,
      'ALREADY_REGISTERED',
      'A registration for this email already has a pending payment for this event. Please complete your payment or wait for the hold to expire.',
    );
  }
  return new AppError(
    409,
    'ALREADY_REGISTERED',
    'This email address is already registered for this event. Use the ticket lookup page to retrieve your event pass.',
  );
}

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

interface TicketConfirmationEmailPayload {
  email: string;
  fullName: string;
  fellowshipName: string;
  stateName: string;
  registrationCode: string;
  ticketNumber: string;
  eventTitle: string;
  eventVenue: string;
  eventStartDate: Date;
  eventEndDate: Date;
}

function sendTicketConfirmationEmail(
  emailProvider: IEmailProvider,
  payload: TicketConfirmationEmailPayload,
): void {
  const validRange = formatEventDateRange(payload.eventStartDate, payload.eventEndDate);
  void emailProvider
    .send({
      to: payload.email,
      subject: `Your NaFFS Pass for ${payload.eventTitle} (${payload.ticketNumber})`,
      text: `Hello ${payload.fullName},\n\nYour registration for ${payload.eventTitle} (${validRange}) is confirmed.\nTicket / Personnel ID: ${payload.ticketNumber}\nRegistration Code: ${payload.registrationCode}\nFellowship: ${payload.fellowshipName}\nState: ${payload.stateName}\nVenue: ${payload.eventVenue}\n\nKeep your ticket pass ready for fast check-in at the venue.`,
    })
    .catch(() => {});
}

/**
 * Lazily expires stale unpaid Paystack holds and returns their seats to the category pool atomically.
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
    await runInTransaction(async (session) => {
      const marked = await RegistrationModel.findOneAndUpdate(
        { _id: reg._id, status: 'pending_payment' },
        { $set: { status: 'expired', holdExpiresAt: null } },
        { new: false, session },
      );
      if (!marked) return;

      await EventModel.updateOne(
        { _id: eventId, 'ticketCategories.id': reg.categoryId, 'ticketCategories.sold': { $gt: 0 } },
        { $inc: { 'ticketCategories.$.sold': -1 } },
        { session },
      );
      if (reg.paymentId) {
        await PaymentModel.updateOne(
          { _id: reg.paymentId, status: 'pending' },
          { $set: { status: 'failed' } },
          { session },
        );
      }
    });
  }
}

async function cancelPendingRegistrationAtomically(params: {
  registrationId: mongoose.Types.ObjectId;
  paymentId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  categoryId: string;
}): Promise<void> {
  await runInTransaction(async (session) => {
    const marked = await RegistrationModel.findOneAndUpdate(
      { _id: params.registrationId, status: 'pending_payment' },
      { $set: { status: 'cancelled', holdExpiresAt: null } },
      { new: false, session },
    );
    if (!marked) return;

    await EventModel.updateOne(
      {
        _id: params.eventId,
        'ticketCategories.id': params.categoryId,
        'ticketCategories.sold': { $gt: 0 },
      },
      { $inc: { 'ticketCategories.$.sold': -1 } },
      { session },
    );

    await PaymentModel.updateOne(
      { _id: params.paymentId, status: 'pending' },
      { $set: { status: 'failed' } },
      { session },
    );
  });
}

async function allocateUniqueTicketNumber(
  role: AttendeeRole,
  session?: mongoose.ClientSession,
): Promise<string> {
  const prefix = ATTENDEE_ROLE_PREFIX[role];

  for (let attempt = 0; attempt < 15; attempt++) {
    const candidate = generateRoleTicketNumber(role);
    const exists = await TicketModel.exists({ ticketNumber: candidate }).session(session ?? null);
    if (!exists) return candidate;
  }

  for (let attempt = 0; attempt < 15; attempt++) {
    const candidate = `${prefix}-${randomInt(100000, 1000000)}`;
    const exists = await TicketModel.exists({ ticketNumber: candidate }).session(session ?? null);
    if (!exists) return candidate;
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = `${prefix}-${randomBytes(4).toString('hex').toUpperCase()}`;
    const exists = await TicketModel.exists({ ticketNumber: candidate }).session(session ?? null);
    if (!exists) return candidate;
  }

  throw new AppError(
    503,
    'TICKET_NUMBER_EXHAUSTED',
    'Could not allocate a unique ticket number. Please try again.',
  );
}

async function issueTicketInSession(
  registrationId: mongoose.Types.ObjectId,
  signer: Ed25519Signer,
  session: mongoose.ClientSession,
) {
  const existingTicket = await TicketModel.findOne({ registrationId }).session(session).lean();
  if (existingTicket) {
    return {
      ticket: existingTicket,
      created: false as const,
      emailPayload: null as TicketConfirmationEmailPayload | null,
    };
  }

  const registration = await RegistrationModel.findById(registrationId).session(session);
  if (!registration) {
    throw new AppError(404, 'REGISTRATION_NOT_FOUND', 'Registration not found');
  }
  const event = await EventModel.findById(registration.eventId).session(session).lean();
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  const ticketNumber = await allocateUniqueTicketNumber(
    registration.attendeeRole as AttendeeRole,
    session,
  );
  const qrToken = signer.signPayload({
    e: event.shortCode.replace(/\s+/g, ''),
    t: ticketNumber,
    c: registration.categoryId.slice(0, 12),
  });

  const [ticket] = await TicketModel.create(
    [
      {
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
      },
    ],
    { session },
  );

  registration.status = 'confirmed';
  registration.holdExpiresAt = null;
  registration.ticketId = ticket!._id;
  await registration.save({ session });

  return {
    ticket: ticket!.toObject(),
    created: true as const,
    emailPayload: {
      email: registration.email,
      fullName: registration.fullName,
      fellowshipName: registration.fellowshipName,
      stateName: registration.stateName,
      registrationCode: registration.registrationCode,
      ticketNumber,
      eventTitle: event.title,
      eventVenue: event.venue,
      eventStartDate: event.startDate,
      eventEndDate: event.endDate,
    } satisfies TicketConfirmationEmailPayload,
  };
}

async function issueTicketForRegistration(
  registrationId: mongoose.Types.ObjectId,
  deps: { signer: Ed25519Signer; emailProvider: IEmailProvider },
) {
  for (let attempt = 0; attempt < MAX_CODE_COLLISION_RETRIES; attempt++) {
    try {
      const outcome = await runInTransaction((session) =>
        issueTicketInSession(registrationId, deps.signer, session),
      );
      if (outcome.created && outcome.emailPayload) {
        sendTicketConfirmationEmail(deps.emailProvider, outcome.emailPayload);
      }
      return outcome.ticket;
    } catch (err) {
      if (isDuplicateKeyError(err, 'registrationId')) {
        const existing = await TicketModel.findOne({ registrationId }).lean();
        if (existing) return existing;
      }
      if (isDuplicateKeyError(err, 'ticketNumber') && attempt < MAX_CODE_COLLISION_RETRIES - 1) {
        continue;
      }
      throw err;
    }
  }

  throw new AppError(
    503,
    'TICKET_ISSUANCE_FAILED',
    'Could not issue a unique ticket pass after multiple attempts. Please try again.',
  );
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

async function markPaymentSucceededAndIssueTicket(params: {
  paymentId: mongoose.Types.ObjectId;
  registrationId: mongoose.Types.ObjectId;
  verifiedBy: string;
  webhookEventId?: string;
  deps: { signer: Ed25519Signer; emailProvider: IEmailProvider };
}) {
  for (let attempt = 0; attempt < MAX_CODE_COLLISION_RETRIES; attempt++) {
    try {
      const outcome = await runInTransaction(async (session) => {
        const payment = await PaymentModel.findById(params.paymentId).session(session);
        if (!payment) {
          throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
        }

        const wasAlreadySucceeded = payment.status === 'succeeded';
        if (!wasAlreadySucceeded) {
          payment.status = 'succeeded';
          payment.verifiedAt = new Date();
          payment.verifiedBy = params.verifiedBy;
        }
        if (params.webhookEventId && !payment.webhookEventIds.includes(params.webhookEventId)) {
          payment.webhookEventIds.push(params.webhookEventId);
        }
        await payment.save({ session });

        const ticketOutcome = await issueTicketInSession(
          params.registrationId,
          params.deps.signer,
          session,
        );

        return {
          payment: payment.toObject(),
          wasAlreadySucceeded,
          ...ticketOutcome,
        };
      });

      if (outcome.created && outcome.emailPayload) {
        sendTicketConfirmationEmail(params.deps.emailProvider, outcome.emailPayload);
      }

      return outcome;
    } catch (err) {
      if (isDuplicateKeyError(err, 'registrationId')) {
        const [existingPayment, existingTicket] = await Promise.all([
          PaymentModel.findById(params.paymentId).lean(),
          TicketModel.findOne({ registrationId: params.registrationId }).lean(),
        ]);
        if (existingPayment && existingTicket) {
          return {
            payment: existingPayment,
            wasAlreadySucceeded: true,
            ticket: existingTicket,
            created: false as const,
            emailPayload: null,
          };
        }
      }
      if (isDuplicateKeyError(err, 'ticketNumber') && attempt < MAX_CODE_COLLISION_RETRIES - 1) {
        continue;
      }
      throw err;
    }
  }

  throw new AppError(
    503,
    'TICKET_ISSUANCE_FAILED',
    'Could not finalize payment and issue a unique ticket pass. Please try again.',
  );
}

export async function createIndividualRegistration(
  slug: string,
  input: CreateIndividualRegistrationInput,
  deps: { env: AppEnv; signer: Ed25519Signer; emailProvider: IEmailProvider },
) {
  const normalizedEmail = input.email.trim().toLowerCase();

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

  const secretKey = deps.env.PAYSTACK_SECRET_KEY;
  if (input.paymentMethod === 'paystack' && !secretKey && deps.env.NODE_ENV === 'production') {
    throw new AppError(
      503,
      'PAYSTACK_UNCONFIGURED',
      'Online card payment is not yet configured. Please use Manual Bank Transfer or contact secretariat.',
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

  const paystackMode: 'live' | 'test' | 'simulated' = secretKey
    ? secretKey.startsWith('sk_live_')
      ? 'live'
      : 'test'
    : 'simulated';

  const categoryMatch: Record<string, unknown> = { id: category.id };
  if (category.capacity != null) {
    categoryMatch.sold = { $lt: category.capacity };
  }

  let txResult!:
    | {
        kind: 'free';
        registrationCode: string;
        paymentReference: string;
        ticket: Awaited<ReturnType<typeof issueTicketInSession>>['ticket'];
        emailPayload: TicketConfirmationEmailPayload | null;
      }
    | {
        kind: 'manual_transfer';
        registrationCode: string;
        paymentReference: string;
      }
    | {
        kind: 'paystack';
        registrationId: mongoose.Types.ObjectId;
        paymentId: mongoose.Types.ObjectId;
        registrationCode: string;
        paymentReference: string;
      };

  for (let attempt = 0; attempt < MAX_CODE_COLLISION_RETRIES; attempt++) {
    try {
      txResult = await runInTransaction(async (session) => {
        const existingActive = await RegistrationModel.findOne({
          eventId: event._id,
          email: normalizedEmail,
          status: { $in: [...ACTIVE_REGISTRATION_STATUSES] },
        })
          .select('status')
          .session(session)
          .lean();

        if (existingActive) {
          throw buildAlreadyRegisteredError(existingActive.status);
        }

        // Atomic conditional seat reservation (enforces capacity only when configured)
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
          { new: true, session },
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

        const [registration] = await RegistrationModel.create(
          [
            {
              eventId: event._id,
              registrationCode,
              type: 'individual',
              delegateCount: 1,
              attendeeRole: input.attendeeRole,
              categoryId: category.id,
              categoryName: category.name,
              fullName: input.fullName,
              email: normalizedEmail,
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
            },
          ],
          { session },
        );

        // Path 1: Free Ticket -> Immediate Ticket Issuance inside the same transaction
        if (input.paymentMethod === 'free') {
          const [payment] = await PaymentModel.create(
            [
              {
                registrationId: registration!._id,
                eventId: event._id,
                provider: 'free',
                mode: 'live',
                reference: paymentReference,
                amountKobo: 0,
                status: 'succeeded',
                verifiedAt: new Date(),
              },
            ],
            { session },
          );
          registration!.paymentId = payment!._id;
          await registration!.save({ session });

          const issued = await issueTicketInSession(registration!._id, deps.signer, session);

          return {
            kind: 'free' as const,
            registrationCode: registration!.registrationCode,
            paymentReference,
            ticket: issued.ticket,
            emailPayload: issued.emailPayload,
          };
        }

        // Path 2: Manual Bank Transfer -> Pending Admin Verification
        if (input.paymentMethod === 'manual_transfer') {
          const [payment] = await PaymentModel.create(
            [
              {
                registrationId: registration!._id,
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
              },
            ],
            { session },
          );
          registration!.paymentId = payment!._id;
          await registration!.save({ session });

          return {
            kind: 'manual_transfer' as const,
            registrationCode: registration!.registrationCode,
            paymentReference,
          };
        }

        // Path 3: Paystack -> Persist pending hold atomically, initialize Paystack outside TX
        const [payment] = await PaymentModel.create(
          [
            {
              registrationId: registration!._id,
              eventId: event._id,
              provider: 'paystack',
              mode: paystackMode,
              reference: paymentReference,
              amountKobo: category.priceKobo,
              status: 'pending',
              authorizationUrl: null,
            },
          ],
          { session },
        );
        registration!.paymentId = payment!._id;
        await registration!.save({ session });

        return {
          kind: 'paystack' as const,
          registrationId: registration!._id as mongoose.Types.ObjectId,
          paymentId: payment!._id as mongoose.Types.ObjectId,
          registrationCode: registration!.registrationCode,
          paymentReference,
        };
      });
      break;
    } catch (err) {
      if (isDuplicateKeyError(err, 'email')) {
        const existing = await RegistrationModel.findOne({
          eventId: event._id,
          email: normalizedEmail,
          status: { $in: [...ACTIVE_REGISTRATION_STATUSES] },
        })
          .select('status')
          .lean();
        throw buildAlreadyRegisteredError(existing?.status);
      }
      if (isRetryableCodeCollision(err) && attempt < MAX_CODE_COLLISION_RETRIES - 1) {
        continue;
      }
      throw err;
    }
  }

  if (txResult.kind === 'free') {
    if (txResult.emailPayload) {
      sendTicketConfirmationEmail(deps.emailProvider, txResult.emailPayload);
    }
    const qrDataUrl = await generateQrDataUrl(txResult.ticket.qrToken);

    return {
      status: 'confirmed' as const,
      registrationCode: txResult.registrationCode,
      paymentReference: txResult.paymentReference,
      ticket: {
        ticketNumber: txResult.ticket.ticketNumber,
        qrToken: txResult.ticket.qrToken,
        qrDataUrl,
        fullName: txResult.ticket.fullName,
        attendeeRole: txResult.ticket.attendeeRole,
        categoryName: txResult.ticket.categoryName,
        fellowshipName: txResult.ticket.fellowshipName,
        stateName: txResult.ticket.stateName,
        email: txResult.ticket.email,
        issuedAt: txResult.ticket.issuedAt,
      },
    };
  }

  if (txResult.kind === 'manual_transfer') {
    return {
      status: 'awaiting_verification' as const,
      registrationCode: txResult.registrationCode,
      paymentReference: txResult.paymentReference,
      message:
        'Your registration is recorded and your bank transfer details have been submitted for admin verification. Once approved, you can retrieve your event pass using your email address.',
    };
  }

  // Paystack external initialization happens outside the DB transaction;
  // on failure, atomically cancel the pending registration and release the seat.
  let authorizationUrl: string | null = null;
  if (secretKey) {
    try {
      const primaryOrigin =
        deps.env.CORS_ORIGINS.split(',')
          .map((o) => o.trim())
          .find(Boolean) ?? 'http://localhost:3000';
      const callbackUrl = `${primaryOrigin.replace(/\/$/, '')}/events/${event.slug}/register?verifyRef=${encodeURIComponent(txResult.paymentReference)}`;

      const initRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: normalizedEmail,
          amount: category.priceKobo,
          reference: txResult.paymentReference,
          callback_url: callbackUrl,
          metadata: {
            registrationId: String(txResult.registrationId),
            registrationCode: txResult.registrationCode,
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
      await PaymentModel.updateOne({ _id: txResult.paymentId }, { $set: { authorizationUrl } });
    } catch (err) {
      await cancelPendingRegistrationAtomically({
        registrationId: txResult.registrationId,
        paymentId: txResult.paymentId,
        eventId: event._id as mongoose.Types.ObjectId,
        categoryId: category.id,
      });
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(
        502,
        'PAYSTACK_INIT_FAILED',
        'Could not initialize Paystack checkout. Please try again.',
      );
    }
  }

  return {
    status: 'pending_payment' as const,
    registrationCode: txResult.registrationCode,
    paymentReference: txResult.paymentReference,
    amountKobo: category.priceKobo,
    paymentMode: paystackMode,
    authorizationUrl,
    simulatedCheckout: paystackMode === 'simulated',
  };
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
      await cancelPendingRegistrationAtomically({
        registrationId: registration._id as mongoose.Types.ObjectId,
        paymentId: payment._id as mongoose.Types.ObjectId,
        eventId: registration.eventId as mongoose.Types.ObjectId,
        categoryId: registration.categoryId,
      });
      return {
        status: 'failed' as const,
        registrationCode: registration.registrationCode,
      };
    }

    const { ticket } = await markPaymentSucceededAndIssueTicket({
      paymentId: payment._id as mongoose.Types.ObjectId,
      registrationId: registration._id as mongoose.Types.ObjectId,
      verifiedBy: 'simulated-test-checkout',
      deps,
    });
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
    const { ticket } = await markPaymentSucceededAndIssueTicket({
      paymentId: payment._id as mongoose.Types.ObjectId,
      registrationId: registration._id as mongoose.Types.ObjectId,
      verifiedBy: 'paystack-verify',
      webhookEventId: verifyJson.data.id ? String(verifyJson.data.id) : undefined,
      deps,
    });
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

  const outcome = await markPaymentSucceededAndIssueTicket({
    paymentId: payment._id as mongoose.Types.ObjectId,
    registrationId: payment.registrationId as mongoose.Types.ObjectId,
    verifiedBy: 'paystack-webhook',
    webhookEventId: eventId,
    deps,
  });

  if (outcome.wasAlreadySucceeded) {
    return { duplicate: true };
  }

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

  const payment = await PaymentModel.findById(paymentId).lean();
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
  }
  if (payment.provider !== 'manual_transfer') {
    throw new AppError(400, 'INVALID_PROVIDER', 'Only manual bank transfer payments can be manually approved');
  }

  const outcome = await markPaymentSucceededAndIssueTicket({
    paymentId: payment._id as mongoose.Types.ObjectId,
    registrationId: payment.registrationId as mongoose.Types.ObjectId,
    verifiedBy: audit.actorEmail ?? 'admin',
    deps,
  });

  if (!outcome.wasAlreadySucceeded) {
    await recordAudit({
      actorId: audit.actorId,
      actorEmail: audit.actorEmail,
      action: 'payment.manual_approved',
      entity: 'payment',
      entityId: String(payment._id),
      diff: { reference: payment.reference, ticketNumber: outcome.ticket.ticketNumber },
      requestId: audit.requestId,
      ip: audit.ip,
    });
  }

  return { payment: outcome.payment, ticket: outcome.ticket };
}

export async function rejectManualTransferPayment(
  paymentId: string,
  reason: string | undefined,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid payment id');
  }

  const rejectedPayment = await runInTransaction(async (session) => {
    const payment = await PaymentModel.findById(paymentId).session(session);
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
    await payment.save({ session });

    const reg = await RegistrationModel.findOneAndUpdate(
      { _id: payment.registrationId, status: { $ne: 'cancelled' } },
      { $set: { status: 'cancelled', holdExpiresAt: null } },
      { new: false, session },
    );
    if (reg) {
      await EventModel.updateOne(
        { _id: reg.eventId, 'ticketCategories.id': reg.categoryId, 'ticketCategories.sold': { $gt: 0 } },
        { $inc: { 'ticketCategories.$.sold': -1 } },
        { session },
      );
    }

    return payment.toObject();
  });

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'payment.manual_rejected',
    entity: 'payment',
    entityId: String(rejectedPayment._id),
    diff: { reference: rejectedPayment.reference, reason: rejectedPayment.rejectionReason },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return { payment: rejectedPayment };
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
      usedAt: ticket.usedAt ?? null,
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
