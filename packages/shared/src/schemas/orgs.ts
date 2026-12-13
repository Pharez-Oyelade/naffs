import { z } from 'zod';

export const InstitutionTypes = [
  'university',
  'polytechnic',
  'college_of_education',
  'monotechnic',
  'other',
] as const;

export const StateInputSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  code: z.string().trim().min(2).max(6).toUpperCase(),
  zone: z.string().trim().max(40).optional(),
});

export const InstitutionInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  abbreviation: z.string().trim().min(2).max(24).toUpperCase().optional(),
  stateId: z.string().min(1),
  type: z.enum(InstitutionTypes),
  verified: z.boolean().default(false),
});

export const FellowshipScheduleItemSchema = z.object({
  label: z.string().trim().max(80).optional(),
  day: z.string().trim().min(2).max(60),
  time: z.string().trim().min(2).max(60),
  venue: z.string().trim().max(200).optional(),
});

export const FellowshipInputSchema = z.object({
  institutionId: z.string().min(1),
  stateId: z.string().min(1),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  campusName: z.string().trim().max(120).optional(),
  about: z.string().trim().max(2000).optional(),
  meetingInfo: z
    .object({
      days: z.string().trim().max(120).optional(),
      time: z.string().trim().max(80).optional(),
      venue: z.string().trim().max(200).optional(),
      notes: z.string().trim().max(300).optional(),
      schedules: z.array(FellowshipScheduleItemSchema).max(12).default([]),
    })
    .default({ schedules: [] }),
  publicChannels: z
    .object({
      whatsappUrl: z.string().url().optional(),
      phone: z.string().trim().max(30).optional(),
      email: z.string().trim().email().optional(),
      instagram: z.string().url().optional(),
      facebook: z.string().url().optional(),
      telegram: z.string().url().optional(),
    })
    .default({}),
  adminContacts: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        role: z.string().trim().max(60).optional(),
        phone: z.string().trim().max(30).optional(),
        email: z.string().trim().email().optional(),
      }),
    )
    .default([]),
  verified: z.boolean().default(false),
  status: z.enum(['active', 'pending_review', 'inactive']).default('active'),
});

export const ConnectionRequestInputSchema = z.object({
  fellowshipId: z.string().min(1),
  studentName: z.string().trim().min(2).max(100),
  contact: z.string().trim().min(5).max(120),
  message: z.string().trim().max(600).optional(),
  /** Honeypot field — must stay empty for legitimate requests */
  website: z.string().max(0).optional(),
});

export const FellowshipSubmissionInputSchema = z.object({
  stateId: z.string().min(1),
  institutionName: z.string().trim().min(2).max(160),
  institutionType: z.enum(InstitutionTypes).default('university'),
  campusName: z.string().trim().max(120).optional(),
  meetingSummary: z.string().trim().max(400).optional(),
  contactName: z.string().trim().min(2).max(100),
  contactChannel: z.string().trim().min(5).max(120),
  website: z.string().max(0).optional(),
});

export const UpdateInstitutionInputSchema = InstitutionInputSchema.partial();
export const UpdateFellowshipInputSchema = FellowshipInputSchema.partial();

export type StateInput = z.infer<typeof StateInputSchema>;
export type InstitutionInput = z.infer<typeof InstitutionInputSchema>;
export type UpdateInstitutionInput = z.infer<typeof UpdateInstitutionInputSchema>;
export type FellowshipScheduleItem = z.infer<typeof FellowshipScheduleItemSchema>;
export type FellowshipInput = z.infer<typeof FellowshipInputSchema>;
export type UpdateFellowshipInput = z.infer<typeof UpdateFellowshipInputSchema>;
export type ConnectionRequestInput = z.infer<typeof ConnectionRequestInputSchema>;
export type FellowshipSubmissionInput = z.infer<typeof FellowshipSubmissionInputSchema>;
