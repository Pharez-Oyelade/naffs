import mongoose from 'mongoose';
import {
  AttendeeRoles,
  type AttendeeRole,
  type CheckInAttendanceReport,
  type CheckInRosterPayload,
  type CheckInScanItem,
  type CheckInSyncResultItem,
  type EventStatus,
  type ResolveCheckInConflictInput,
} from '@naffs/shared';
import { AppError } from '../../middleware/errorHandler.js';
import type { Ed25519Signer } from '../../services/crypto/ed25519.js';
import { recordAudit } from '../audit/audit.service.js';
import { EventModel, RegistrationModel, TicketModel } from '../events/events.model.js';
import { formatEventDateRange } from '../events/ticketPdf.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import { CheckInModel } from './checkin.model.js';

const CANONICAL_SESSION = 'arrival';

export function normalizeEventShortCode(shortCode: string): string {
  return shortCode.replace(/\s+/g, '').toUpperCase();
}

export interface ScanTimestampSnapshot {
  clientScanId: string;
  scannedAt: Date;
  deviceId: string;
  scannedByEmail: string;
  method: 'qr_online' | 'qr_offline' | 'manual';
}

/**
 * Pure deterministic earliest-scan-wins conflict reconciliation helper.
 * Returns whether the incoming scan predates the existing canonical scan and should become canonical.
 */
export function reconcileEarliestScan(
  existing: ScanTimestampSnapshot,
  incoming: ScanTimestampSnapshot,
): {
  promoteIncoming: boolean;
  canonical: ScanTimestampSnapshot;
  duplicate: ScanTimestampSnapshot;
} {
  if (incoming.scannedAt.getTime() < existing.scannedAt.getTime()) {
    return {
      promoteIncoming: true,
      canonical: incoming,
      duplicate: existing,
    };
  }
  return {
    promoteIncoming: false,
    canonical: existing,
    duplicate: incoming,
  };
}

export async function listCheckInEvents() {
  const events = await EventModel.find({
    status: { $in: ['published', 'closed'] },
  })
    .sort({ startDate: -1 })
    .limit(25)
    .lean();

  if (events.length === 0) {
    return { items: [] };
  }

  const eventIds = events.map((e) => e._id);
  const [ticketAgg, checkInAgg] = await Promise.all([
    TicketModel.aggregate<{
      _id: mongoose.Types.ObjectId;
      total: number;
      used: number;
    }>([
      { $match: { eventId: { $in: eventIds }, status: { $ne: 'revoked' } } },
      {
        $group: {
          _id: '$eventId',
          total: { $sum: 1 },
          used: { $sum: { $cond: [{ $eq: ['$status', 'used'] }, 1, 0] } },
        },
      },
    ]),
    CheckInModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { eventId: { $in: eventIds }, session: CANONICAL_SESSION } },
      { $group: { _id: '$eventId', count: { $sum: 1 } } },
    ]),
  ]);

  const ticketMap = new Map(ticketAgg.map((r) => [String(r._id), r]));
  const checkInMap = new Map(checkInAgg.map((r) => [String(r._id), r.count]));

  return {
    items: events.map((ev) => {
      const id = String(ev._id);
      const tStats = ticketMap.get(id);
      const checkedIn = Math.max(tStats?.used ?? 0, checkInMap.get(id) ?? 0);
      return {
        id,
        slug: ev.slug,
        shortCode: ev.shortCode,
        eventShortCodeNormalized: normalizeEventShortCode(ev.shortCode),
        title: ev.title,
        validDateRange: formatEventDateRange(ev.startDate, ev.endDate),
        venue: ev.venue,
        status: ev.status as EventStatus,
        totalTickets: tStats?.total ?? 0,
        checkedInCount: checkedIn,
      };
    }),
  };
}

export async function getEventRosterSnapshot(
  eventId: string,
  signer: Ed25519Signer,
): Promise<CheckInRosterPayload> {
  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid event id');
  }

  const event = await EventModel.findById(eventId).lean();
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  const [tickets, registrations, checkIns] = await Promise.all([
    TicketModel.find({ eventId: event._id })
      .select(
        '_id registrationId ticketNumber fullName attendeeRole categoryId categoryName fellowshipName stateName status usedAt',
      )
      .sort({ issuedAt: 1 })
      .lean(),
    RegistrationModel.find({ eventId: event._id })
      .select('_id registrationCode')
      .lean(),
    CheckInModel.find({ eventId: event._id, session: CANONICAL_SESSION })
      .select('ticketNumber session scannedAt deviceId scannedByEmail conflictFlag')
      .lean(),
  ]);

  const regCodeById = new Map(registrations.map((r) => [String(r._id), r.registrationCode]));

  return {
    event: {
      id: String(event._id),
      slug: event.slug,
      shortCode: event.shortCode,
      eventShortCodeNormalized: normalizeEventShortCode(event.shortCode),
      title: event.title,
      validDateRange: formatEventDateRange(event.startDate, event.endDate),
      venue: event.venue,
      status: event.status as EventStatus,
    },
    crypto: {
      keyId: signer.keyId,
      publicKeyB64Url: signer.publicKeyB64Url,
    },
    tickets: tickets.map((t) => ({
      ticketId: String(t._id),
      ticketNumber: t.ticketNumber,
      registrationCode: regCodeById.get(String(t.registrationId)) ?? '',
      fullName: t.fullName,
      attendeeRole: t.attendeeRole as AttendeeRole,
      categoryId: t.categoryId,
      categoryName: t.categoryName,
      fellowshipName: t.fellowshipName,
      stateName: t.stateName,
      status: t.status as 'active' | 'used' | 'revoked',
      usedAt: t.usedAt ? t.usedAt.toISOString() : null,
    })),
    checkIns: checkIns.map((c) => ({
      ticketNumber: c.ticketNumber,
      session: c.session,
      scannedAt: c.scannedAt.toISOString(),
      deviceId: c.deviceId,
      scannedByEmail: c.scannedByEmail,
      conflictFlag: Boolean(c.conflictFlag),
    })),
    syncedAt: new Date().toISOString(),
  };
}

export async function syncCheckInBatch(
  scans: CheckInScanItem[],
  audit: AuditActorCtx,
  deps: { signer: Ed25519Signer },
): Promise<{
  results: CheckInSyncResultItem[];
  summary: {
    synced: number;
    alreadySynced: number;
    conflicts: number;
    rejected: number;
  };
}> {
  // Process chronologically so earliest scans within a batch naturally settle first
  const orderedScans = [...scans].sort(
    (a, b) => new Date(a.scannedAt).getTime() - new Date(b.scannedAt).getTime(),
  );

  // Cache events referenced in this batch
  const eventCache = new Map<string, { _id: mongoose.Types.ObjectId; shortCode: string } | null>();
  const results: CheckInSyncResultItem[] = [];

  let syncedCount = 0;
  let alreadySyncedCount = 0;
  let conflictsCount = 0;
  let rejectedCount = 0;

  for (const scan of orderedScans) {
    const clientScanId = scan.clientScanId.trim();
    const scannedAt = new Date(scan.scannedAt);
    const now = new Date();

    // 1. Idempotency check by clientScanId
    const existingByClientId = await CheckInModel.findOne({
      $or: [{ clientScanId }, { allClientScanIds: clientScanId }],
    })
      .select('ticketNumber scannedAt deviceId')
      .lean();

    if (existingByClientId) {
      alreadySyncedCount += 1;
      results.push({
        clientScanId,
        ticketNumber: existingByClientId.ticketNumber,
        outcome: 'already_synced',
        canonicalScannedAt: existingByClientId.scannedAt.toISOString(),
        canonicalDeviceId: existingByClientId.deviceId,
      });
      continue;
    }

    // 2. Load event
    if (!mongoose.isValidObjectId(scan.eventId)) {
      rejectedCount += 1;
      results.push({ clientScanId, outcome: 'rejected', reason: 'INVALID_EVENT_ID' });
      continue;
    }
    if (!eventCache.has(scan.eventId)) {
      const ev = await EventModel.findById(scan.eventId).select('_id shortCode').lean();
      eventCache.set(scan.eventId, ev);
    }
    const event = eventCache.get(scan.eventId);
    if (!event) {
      rejectedCount += 1;
      results.push({ clientScanId, outcome: 'rejected', reason: 'EVENT_NOT_FOUND' });
      continue;
    }

    // 3. Verify Ed25519 QR token if provided
    let resolvedTicketNumber = scan.ticketNumber?.trim().toUpperCase();
    if (scan.qrToken) {
      const verified = deps.signer.verifyToken(scan.qrToken);
      if (!verified.valid) {
        rejectedCount += 1;
        results.push({
          clientScanId,
          ticketNumber: resolvedTicketNumber,
          outcome: 'rejected',
          reason: verified.reason,
        });
        continue;
      }

      const expectedEventCode = normalizeEventShortCode(event.shortCode);
      if (verified.payload.e.toUpperCase() !== expectedEventCode) {
        rejectedCount += 1;
        results.push({
          clientScanId,
          ticketNumber: verified.payload.t.toUpperCase(),
          outcome: 'rejected',
          reason: 'WRONG_EVENT',
        });
        continue;
      }
      resolvedTicketNumber = verified.payload.t.toUpperCase();
    }

    if (!resolvedTicketNumber) {
      rejectedCount += 1;
      results.push({ clientScanId, outcome: 'rejected', reason: 'MISSING_TICKET_NUMBER' });
      continue;
    }

    // 4. Resolve Ticket in DB
    const ticket = await TicketModel.findOne({
      eventId: event._id,
      ticketNumber: resolvedTicketNumber,
    });
    if (!ticket) {
      rejectedCount += 1;
      results.push({
        clientScanId,
        ticketNumber: resolvedTicketNumber,
        outcome: 'rejected',
        reason: 'TICKET_NOT_FOUND',
      });
      continue;
    }
    if (ticket.status === 'revoked') {
      rejectedCount += 1;
      results.push({
        clientScanId,
        ticketNumber: ticket.ticketNumber,
        outcome: 'rejected',
        reason: 'TICKET_REVOKED',
        attendeeName: ticket.fullName,
      });
      continue;
    }

    // 5. Check existing arrival check-in for single-use / earliest-scan-wins reconciliation
    const existingCheckIn = await CheckInModel.findOne({
      ticketId: ticket._id,
      session: CANONICAL_SESSION,
    });

    if (!existingCheckIn) {
      try {
        await CheckInModel.create({
          eventId: event._id,
          ticketId: ticket._id,
          ticketNumber: ticket.ticketNumber,
          session: CANONICAL_SESSION,
          clientScanId,
          allClientScanIds: [clientScanId],
          scannedAt,
          syncedAt: now,
          scannedBy:
            audit.actorId && mongoose.isValidObjectId(audit.actorId)
              ? new mongoose.Types.ObjectId(audit.actorId)
              : null,
          scannedByEmail: audit.actorEmail ?? 'unknown@naffs.org.ng',
          deviceId: scan.deviceId,
          method: scan.method,
          conflictFlag: false,
          duplicateScans: [],
        });

        // Mark ticket code & QR as permanently used
        if (ticket.status !== 'used' || !ticket.usedAt) {
          ticket.status = 'used';
          ticket.usedAt = scannedAt;
          await ticket.save();
        }

        syncedCount += 1;
        results.push({
          clientScanId,
          ticketNumber: ticket.ticketNumber,
          outcome: 'synced',
          attendeeName: ticket.fullName,
          attendeeRole: ticket.attendeeRole as AttendeeRole,
          fellowshipName: ticket.fellowshipName,
          stateName: ticket.stateName,
          categoryName: ticket.categoryName,
          canonicalScannedAt: scannedAt.toISOString(),
          canonicalDeviceId: scan.deviceId,
        });
        continue;
      } catch (err: unknown) {
        const mongoErr = err as { code?: number };
        if (mongoErr?.code !== 11000) {
          throw err;
        }
        // Race condition on concurrent gate upload — fall through to conflict reconciliation below
      }
    }

    // Re-fetch authoritative existing check-in for conflict reconciliation
    const current =
      existingCheckIn ??
      (await CheckInModel.findOne({ ticketId: ticket._id, session: CANONICAL_SESSION }));
    if (!current) {
      rejectedCount += 1;
      results.push({ clientScanId, ticketNumber: ticket.ticketNumber, outcome: 'rejected', reason: 'SYNC_CONFLICT' });
      continue;
    }

    const reconciled = reconcileEarliestScan(
      {
        clientScanId: current.clientScanId,
        scannedAt: current.scannedAt,
        deviceId: current.deviceId,
        scannedByEmail: current.scannedByEmail,
        method: current.method as 'qr_online' | 'qr_offline' | 'manual',
      },
      {
        clientScanId,
        scannedAt,
        deviceId: scan.deviceId,
        scannedByEmail: audit.actorEmail ?? 'unknown@naffs.org.ng',
        method: scan.method,
      },
    );

    if (reconciled.promoteIncoming) {
      current.duplicateScans.push({
        clientScanId: reconciled.duplicate.clientScanId,
        scannedAt: reconciled.duplicate.scannedAt,
        syncedAt: current.syncedAt,
        scannedByEmail: reconciled.duplicate.scannedByEmail,
        deviceId: reconciled.duplicate.deviceId,
        method: reconciled.duplicate.method,
      });
      current.scannedAt = reconciled.canonical.scannedAt;
      current.deviceId = reconciled.canonical.deviceId;
      current.scannedByEmail = reconciled.canonical.scannedByEmail;
      current.method = reconciled.canonical.method;
      current.syncedAt = now;
      current.conflictFlag = true;
      current.allClientScanIds.push(clientScanId);
      await current.save();

      ticket.status = 'used';
      ticket.usedAt = current.scannedAt;
      await ticket.save();

      conflictsCount += 1;
      results.push({
        clientScanId,
        ticketNumber: ticket.ticketNumber,
        outcome: 'conflict_resolved',
        reason: 'EARLIER_OFFLINE_SCAN_PROMOTED',
        attendeeName: ticket.fullName,
        attendeeRole: ticket.attendeeRole as AttendeeRole,
        fellowshipName: ticket.fellowshipName,
        stateName: ticket.stateName,
        categoryName: ticket.categoryName,
        canonicalScannedAt: current.scannedAt.toISOString(),
        canonicalDeviceId: current.deviceId,
      });
    } else {
      current.duplicateScans.push({
        clientScanId,
        scannedAt,
        syncedAt: now,
        scannedByEmail: audit.actorEmail ?? 'unknown@naffs.org.ng',
        deviceId: scan.deviceId,
        method: scan.method,
      });
      current.conflictFlag = true;
      current.allClientScanIds.push(clientScanId);
      await current.save();

      conflictsCount += 1;
      results.push({
        clientScanId,
        ticketNumber: ticket.ticketNumber,
        outcome: 'duplicate_conflict',
        reason: 'ALREADY_CHECKED_IN',
        attendeeName: ticket.fullName,
        attendeeRole: ticket.attendeeRole as AttendeeRole,
        fellowshipName: ticket.fellowshipName,
        stateName: ticket.stateName,
        categoryName: ticket.categoryName,
        canonicalScannedAt: current.scannedAt.toISOString(),
        canonicalDeviceId: current.deviceId,
      });
    }
  }

  if (syncedCount > 0 || conflictsCount > 0) {
    await recordAudit({
      actorId: audit.actorId,
      actorEmail: audit.actorEmail,
      action: 'checkin.batch_synced',
      entity: 'checkin',
      entityId: orderedScans[0]?.eventId ?? 'batch',
      diff: {
        batchSize: scans.length,
        synced: syncedCount,
        alreadySynced: alreadySyncedCount,
        conflicts: conflictsCount,
        rejected: rejectedCount,
      },
      requestId: audit.requestId,
      ip: audit.ip,
    });
  }

  return {
    results,
    summary: {
      synced: syncedCount,
      alreadySynced: alreadySyncedCount,
      conflicts: conflictsCount,
      rejected: rejectedCount,
    },
  };
}

export async function getEventAttendanceReport(
  eventId: string,
): Promise<CheckInAttendanceReport> {
  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid event id');
  }

  const event = await EventModel.findById(eventId).lean();
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  const [tickets, checkIns] = await Promise.all([
    TicketModel.find({ eventId: event._id })
      .select('_id ticketNumber fullName attendeeRole categoryName fellowshipName stateName status')
      .lean(),
    CheckInModel.find({ eventId: event._id, session: CANONICAL_SESSION })
      .sort({ scannedAt: -1 })
      .lean(),
  ]);

  const ticketById = new Map(tickets.map((t) => [String(t._id), t]));
  const checkedInTicketIds = new Set(checkIns.map((c) => String(c.ticketId)));

  let totalTickets = 0;
  let revokedCount = 0;

  const roleStats = new Map<AttendeeRole, { total: number; checkedIn: number }>();
  for (const r of AttendeeRoles) roleStats.set(r, { total: 0, checkedIn: 0 });
  const catStats = new Map<string, { total: number; checkedIn: number }>();

  for (const t of tickets) {
    if (t.status === 'revoked') {
      revokedCount += 1;
      continue;
    }
    totalTickets += 1;
    const isCheckedIn = t.status === 'used' || checkedInTicketIds.has(String(t._id));
    const role = t.attendeeRole as AttendeeRole;
    const rBucket = roleStats.get(role) ?? { total: 0, checkedIn: 0 };
    rBucket.total += 1;
    if (isCheckedIn) rBucket.checkedIn += 1;
    roleStats.set(role, rBucket);

    const cBucket = catStats.get(t.categoryName) ?? { total: 0, checkedIn: 0 };
    cBucket.total += 1;
    if (isCheckedIn) cBucket.checkedIn += 1;
    catStats.set(t.categoryName, cBucket);
  }

  const checkedInCount = checkIns.length;
  const unresolvedConflicts = checkIns.filter((c) => c.conflictFlag);

  return {
    event: {
      id: String(event._id),
      shortCode: event.shortCode,
      title: event.title,
      validDateRange: formatEventDateRange(event.startDate, event.endDate),
      venue: event.venue,
    },
    summary: {
      totalTickets,
      checkedInCount,
      remainingCount: Math.max(0, totalTickets - checkedInCount),
      revokedCount,
      unresolvedConflictsCount: unresolvedConflicts.length,
    },
    byRole: AttendeeRoles.map((role) => ({
      role,
      total: roleStats.get(role)?.total ?? 0,
      checkedIn: roleStats.get(role)?.checkedIn ?? 0,
    })),
    byCategory: Array.from(catStats.entries()).map(([categoryName, s]) => ({
      categoryName,
      total: s.total,
      checkedIn: s.checkedIn,
    })),
    conflicts: unresolvedConflicts.map((c) => {
      const t = ticketById.get(String(c.ticketId));
      return {
        checkInId: String(c._id),
        ticketNumber: c.ticketNumber,
        fullName: t?.fullName ?? c.ticketNumber,
        attendeeRole: (t?.attendeeRole as AttendeeRole) ?? 'student',
        fellowshipName: t?.fellowshipName ?? '—',
        canonicalScannedAt: c.scannedAt.toISOString(),
        canonicalDeviceId: c.deviceId,
        canonicalScannedBy: c.scannedByEmail,
        duplicateScans: c.duplicateScans.map((d) => ({
          clientScanId: d.clientScanId,
          scannedAt: d.scannedAt.toISOString(),
          deviceId: d.deviceId,
          scannedByEmail: d.scannedByEmail,
          method: d.method,
        })),
      };
    }),
    recentCheckIns: checkIns.slice(0, 50).map((c) => {
      const t = ticketById.get(String(c.ticketId));
      return {
        checkInId: String(c._id),
        ticketNumber: c.ticketNumber,
        fullName: t?.fullName ?? c.ticketNumber,
        attendeeRole: (t?.attendeeRole as AttendeeRole) ?? 'student',
        categoryName: t?.categoryName ?? '—',
        fellowshipName: t?.fellowshipName ?? '—',
        stateName: t?.stateName ?? '—',
        scannedAt: c.scannedAt.toISOString(),
        deviceId: c.deviceId,
        scannedByEmail: c.scannedByEmail,
        method: c.method,
        conflictFlag: Boolean(c.conflictFlag),
      };
    }),
  };
}

export async function resolveCheckInConflict(
  checkInId: string,
  input: ResolveCheckInConflictInput,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(checkInId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid check-in id');
  }

  const checkIn = await CheckInModel.findById(checkInId);
  if (!checkIn) {
    throw new AppError(404, 'CHECKIN_NOT_FOUND', 'Check-in record not found');
  }

  if (input.action === 'dismiss_flag') {
    checkIn.conflictFlag = false;
    checkIn.conflictResolvedAt = new Date();
    checkIn.conflictResolvedBy = audit.actorEmail;
    checkIn.conflictResolutionNote = input.note?.trim() || 'Reviewed and cleared by admin';
    await checkIn.save();

    await recordAudit({
      actorId: audit.actorId,
      actorEmail: audit.actorEmail,
      action: 'checkin.conflict_dismissed',
      entity: 'checkin',
      entityId: String(checkIn._id),
      diff: { ticketNumber: checkIn.ticketNumber, note: checkIn.conflictResolutionNote },
      requestId: audit.requestId,
      ip: audit.ip,
    });

    return { resolved: true, action: 'dismiss_flag' as const };
  }

  // action === 'revoke_checkin': undo accidental check-in & restore ticket to active
  const ticketId = checkIn.ticketId;
  const ticketNumber = checkIn.ticketNumber;
  await CheckInModel.deleteOne({ _id: checkIn._id });
  await TicketModel.updateOne(
    { _id: ticketId, status: 'used' },
    { $set: { status: 'active', usedAt: null } },
  );

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'checkin.revoked',
    entity: 'checkin',
    entityId: checkInId,
    diff: { ticketNumber, note: input.note?.trim() || 'Revoked by event manager' },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return { resolved: true, action: 'revoke_checkin' as const };
}
