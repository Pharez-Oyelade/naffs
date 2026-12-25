import { z } from 'zod';
import { CloudinaryAssetSchema } from './common.js';

export const AttendeeRoles = ['student', 'alumni', 'volunteer'] as const;
export type AttendeeRole = (typeof AttendeeRoles)[number];

export const ATTENDEE_ROLE_LABELS: Record<AttendeeRole, string> = {
  student: 'Student / Participant',
  alumni: 'Alumni',
  volunteer: 'Volunteer',
};

export const ATTENDEE_ROLE_PREFIX: Record<AttendeeRole, string> = {
  student: 'STUD',
  alumni: 'ALUM',
  volunteer: 'VOL',
};

export const EventTypes = [
  'leadership_summit',
  'global_congress',
  'conference',
  'webinar',
] as const;
export type EventType = (typeof EventTypes)[number];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  leadership_summit: 'Leadership Summit',
  global_congress: 'Global Congress',
  conference: 'Conference',
  webinar: 'Webinar / Online',
};

export const EventStatuses = ['draft', 'published', 'closed', 'archived'] as const;
export type EventStatus = (typeof EventStatuses)[number];

export const EventBankDetailsSchema = z.object({
  bankName: z.string().trim().min(2).max(100),
  accountName: z.string().trim().min(2).max(140),
  accountNumber: z.string().trim().min(6).max(30),
  instructions: z.string().trim().max(400).optional(),
});

export const TicketCategorySchema = z.object({
  id: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional(),
  priceKobo: z.number().int().min(0),
  capacity: z.number().int().positive().nullable().optional(),
  salesStart: z.coerce.date().optional(),
  salesEnd: z.coerce.date().optional(),
  allowedRoles: z.array(z.enum(AttendeeRoles)).default([]),
  allowsDelegation: z.boolean().default(false),
});

export const EventInputSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
    shortCode: z
      .string()
      .trim()
      .min(2)
      .max(16)
      .regex(/^[A-Za-z0-9 -]+$/, 'Short code must be alphanumeric (e.g. LS 2026)'),
    title: z.string().trim().min(3).max(160),
    theme: z.string().trim().max(180).optional(),
    type: z.enum(EventTypes).default('conference'),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    venue: z.string().trim().min(2).max(240),
    stateId: z.string().optional(),
    overview: z.string().trim().max(4000).optional(),
    accommodationInfo: z.string().trim().max(2000).optional(),
    travelInfo: z.string().trim().max(2000).optional(),
    coverImage: CloudinaryAssetSchema.optional(),
    ticketCategories: z.array(TicketCategorySchema).min(1).max(12),
    status: z.enum(EventStatuses).default('draft'),
    registrationOpen: z.boolean().default(false),
    popupEnabled: z.boolean().default(false),
    popupDelaySeconds: z.number().int().min(2).max(30).default(5),
    allowManualTransfer: z.boolean().default(true),
    bankDetails: EventBankDetailsSchema.optional(),
  })
  .refine((val) => val.endDate >= val.startDate, {
    message: 'Event end date must be on or after the start date.',
    path: ['endDate'],
  });

export const UpdateEventInputSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    shortCode: z
      .string()
      .trim()
      .min(2)
      .max(16)
      .regex(/^[A-Za-z0-9 -]+$/)
      .optional(),
    title: z.string().trim().min(3).max(160).optional(),
    theme: z.string().trim().max(180).nullable().optional(),
    type: z.enum(EventTypes).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    venue: z.string().trim().min(2).max(240).optional(),
    stateId: z.string().nullable().optional(),
    overview: z.string().trim().max(4000).nullable().optional(),
    accommodationInfo: z.string().trim().max(2000).nullable().optional(),
    travelInfo: z.string().trim().max(2000).nullable().optional(),
    coverImage: CloudinaryAssetSchema.nullable().optional(),
    ticketCategories: z.array(TicketCategorySchema).min(1).max(12).optional(),
    status: z.enum(EventStatuses).optional(),
    registrationOpen: z.boolean().optional(),
    popupEnabled: z.boolean().optional(),
    popupDelaySeconds: z.number().int().min(2).max(30).optional(),
    allowManualTransfer: z.boolean().optional(),
    bankDetails: EventBankDetailsSchema.nullable().optional(),
  })
  .refine(
    (val) => {
      if (val.startDate && val.endDate) {
        return val.endDate >= val.startDate;
      }
      return true;
    },
    {
      message: 'Event end date must be on or after the start date.',
      path: ['endDate'],
    },
  );

export const ToggleEventRegistrationSchema = z.object({
  registrationOpen: z.boolean(),
  popupEnabled: z.boolean().optional(),
});

export const ManualTransferDetailsSchema = z.object({
  bankName: z.string().trim().min(2).max(80),
  senderName: z.string().trim().min(2).max(120),
  transferReference: z.string().trim().min(4).max(120),
});

export const CreateIndividualRegistrationInputSchema = z
  .object({
    categoryId: z.string().trim().min(1),
    attendeeRole: z.enum(AttendeeRoles),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().min(7).max(30),
    stateSlug: z.string().trim().min(2).max(60).toLowerCase(),
    fellowshipName: z.string().trim().min(2).max(160),
    institutionId: z.string().trim().min(1).optional(),
    paymentMethod: z.enum(['free', 'paystack', 'manual_transfer']),
    manualPayment: ManualTransferDetailsSchema.optional(),
    consentAccepted: z.literal(true),
  })
  .refine(
    (val) =>
      val.paymentMethod !== 'manual_transfer' ||
      (val.manualPayment !== undefined && val.manualPayment.transferReference.length >= 4),
    {
      message: 'Bank name, sender name, and transfer reference are required for manual transfer.',
      path: ['manualPayment'],
    },
  );

export const DelegateEntrySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional(),
  categoryId: z.string().min(1),
});

export const CreateRegistrationInputSchema = z
  .object({
    eventId: z.string().min(1),
    type: z.enum(['individual', 'delegation']),
    paymentMethod: z.enum(['free', 'paystack', 'manual_transfer']),
    primaryContact: z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email(),
      phone: z.string().trim().min(7).max(30),
      stateId: z.string().min(1),
      institutionId: z.string().min(1),
      fellowshipId: z.string().optional(),
    }),
    delegates: z.array(DelegateEntrySchema).min(1).max(100),
    consentAccepted: z.literal(true),
  })
  .refine(
    (val) => (val.type === 'individual' ? val.delegates.length === 1 : val.delegates.length >= 2),
    {
      message: 'Individual registrations require 1 delegate; delegations require at least 2.',
      path: ['delegates'],
    },
  );

export const SubmitManualPaymentProofSchema = z.object({
  registrationId: z.string().min(1),
  bankName: z.string().trim().min(2).max(80),
  senderName: z.string().trim().min(2).max(120),
  transferReference: z.string().trim().min(4).max(120),
  receiptAsset: CloudinaryAssetSchema.optional(),
});

export const VerifyPaymentInputSchema = z.object({
  reference: z.string().trim().min(4).max(140),
  simulatedOutcome: z.enum(['success', 'failed']).optional(),
});

export const CheckInScanItemSchema = z
  .object({
    clientScanId: z.string().trim().min(6).max(80),
    eventId: z.string().trim().min(1),
    session: z.string().trim().min(1).max(60).default('arrival'),
    qrToken: z.string().trim().max(512).optional(),
    ticketNumber: z.string().trim().max(40).optional(),
    scannedAt: z.coerce.date(),
    deviceId: z.string().trim().min(1).max(100),
    method: z.enum(['qr_online', 'qr_offline', 'manual']),
  })
  .refine((val) => Boolean(val.qrToken || val.ticketNumber), {
    message: 'Either qrToken or ticketNumber is required for a check-in scan.',
    path: ['ticketNumber'],
  });

export const CheckInSyncBatchSchema = z.object({
  scans: z.array(CheckInScanItemSchema).min(1).max(200),
});

export const ResolveCheckInConflictSchema = z.object({
  action: z.enum(['dismiss_flag', 'revoke_checkin']),
  note: z.string().trim().max(300).optional(),
});

export interface CheckInRosterTicket {
  ticketId: string;
  ticketNumber: string;
  registrationCode: string;
  fullName: string;
  attendeeRole: AttendeeRole;
  categoryId: string;
  categoryName: string;
  fellowshipName: string;
  stateName: string;
  status: 'active' | 'used' | 'revoked';
  usedAt?: string | null;
}

export interface CheckInExistingRecord {
  ticketNumber: string;
  session: string;
  scannedAt: string;
  deviceId: string;
  scannedByEmail: string;
  conflictFlag: boolean;
}

export interface CheckInRosterPayload {
  event: {
    id: string;
    slug: string;
    shortCode: string;
    eventShortCodeNormalized: string;
    title: string;
    validDateRange: string;
    venue: string;
    status: EventStatus;
  };
  crypto: {
    keyId: string;
    publicKeyB64Url: string;
  };
  tickets: CheckInRosterTicket[];
  checkIns: CheckInExistingRecord[];
  syncedAt: string;
}

export interface CheckInSyncResultItem {
  clientScanId: string;
  ticketNumber?: string;
  outcome:
    | 'synced'
    | 'already_synced'
    | 'conflict_resolved'
    | 'duplicate_conflict'
    | 'rejected';
  reason?: string;
  attendeeName?: string;
  attendeeRole?: AttendeeRole;
  fellowshipName?: string;
  stateName?: string;
  categoryName?: string;
  canonicalScannedAt?: string;
  canonicalDeviceId?: string;
}

export interface CheckInAttendanceReport {
  event: {
    id: string;
    shortCode: string;
    title: string;
    validDateRange: string;
    venue: string;
  };
  summary: {
    totalTickets: number;
    checkedInCount: number;
    remainingCount: number;
    revokedCount: number;
    unresolvedConflictsCount: number;
  };
  byRole: Array<{ role: AttendeeRole; total: number; checkedIn: number }>;
  byCategory: Array<{ categoryName: string; total: number; checkedIn: number }>;
  conflicts: Array<{
    checkInId: string;
    ticketNumber: string;
    fullName: string;
    attendeeRole: AttendeeRole;
    fellowshipName: string;
    canonicalScannedAt: string;
    canonicalDeviceId: string;
    canonicalScannedBy: string;
    duplicateScans: Array<{
      clientScanId: string;
      scannedAt: string;
      deviceId: string;
      scannedByEmail: string;
      method: string;
    }>;
  }>;
  recentCheckIns: Array<{
    checkInId: string;
    ticketNumber: string;
    fullName: string;
    attendeeRole: AttendeeRole;
    categoryName: string;
    fellowshipName: string;
    stateName: string;
    scannedAt: string;
    deviceId: string;
    scannedByEmail: string;
    method: string;
    conflictFlag: boolean;
  }>;
}

export type EventInput = z.infer<typeof EventInputSchema>;
export type UpdateEventInput = z.infer<typeof UpdateEventInputSchema>;
export type ToggleEventRegistrationInput = z.infer<typeof ToggleEventRegistrationSchema>;
export type TicketCategoryInput = z.infer<typeof TicketCategorySchema>;
export type CreateIndividualRegistrationInput = z.infer<
  typeof CreateIndividualRegistrationInputSchema
>;
export type CreateRegistrationInput = z.infer<typeof CreateRegistrationInputSchema>;
export type SubmitManualPaymentProof = z.infer<typeof SubmitManualPaymentProofSchema>;
export type VerifyPaymentInput = z.infer<typeof VerifyPaymentInputSchema>;
export type CheckInScanItem = z.infer<typeof CheckInScanItemSchema>;
export type CheckInSyncBatchInput = z.infer<typeof CheckInSyncBatchSchema>;
export type ResolveCheckInConflictInput = z.infer<typeof ResolveCheckInConflictSchema>;
