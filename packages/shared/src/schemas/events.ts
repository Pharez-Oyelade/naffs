import { z } from 'zod';
import { CloudinaryAssetSchema } from './common.js';

export const TicketCategorySchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional(),
  priceKobo: z.number().int().min(0),
  capacity: z.number().int().positive(),
  salesStart: z.coerce.date(),
  salesEnd: z.coerce.date(),
  allowsDelegation: z.boolean().default(true),
});

export const EventInputSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(3).max(160),
  theme: z.string().trim().max(180).optional(),
  type: z.enum(['national_camp', 'conference', 'zonal_summit', 'webinar', 'other']),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  venue: z.string().trim().min(2).max(240),
  stateId: z.string().optional(),
  overview: z.string().trim().max(4000).optional(),
  accommodationInfo: z.string().trim().max(2000).optional(),
  travelInfo: z.string().trim().max(2000).optional(),
  coverImage: CloudinaryAssetSchema.optional(),
  ticketCategories: z.array(TicketCategorySchema).min(1),
  status: z.enum(['draft', 'published', 'closed', 'archived']).default('draft'),
});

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

export const CheckInScanItemSchema = z.object({
  clientScanId: z.string().min(1),
  eventId: z.string().min(1),
  session: z.string().trim().min(1).max(60).default('arrival'),
  qrToken: z.string().optional(),
  ticketNumber: z.string().optional(),
  scannedAt: z.coerce.date(),
  deviceId: z.string().min(1).max(100),
  method: z.enum(['qr_online', 'qr_offline', 'manual']),
});

export const CheckInSyncBatchSchema = z.object({
  scans: z.array(CheckInScanItemSchema).min(1).max(200),
});

export type CreateRegistrationInput = z.infer<typeof CreateRegistrationInputSchema>;
export type SubmitManualPaymentProof = z.infer<typeof SubmitManualPaymentProofSchema>;
export type CheckInScanItem = z.infer<typeof CheckInScanItemSchema>;
