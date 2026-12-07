import { z } from 'zod';
import { ROLES } from '../constants/rbac.js';

export const RoleAssignmentSchema = z.object({
  role: z.enum(ROLES),
  scope: z
    .string()
    .regex(
      /^(national|state:[a-zA-Z0-9_-]+|institution:[a-zA-Z0-9_-]+)$/,
      'Scope must be national, state:<id>, or institution:<id>',
    ),
});

export const LoginInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

export const InviteUserInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  roles: z.array(RoleAssignmentSchema).min(1),
});

export const AcceptInviteInputSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(10).max(128),
});

export const PasswordResetRequestSchema = z.object({
  email: z.string().trim().email(),
});

export const PasswordResetConfirmSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(10).max(128),
});

export const UpdateUserInputSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  roles: z.array(RoleAssignmentSchema).min(1).optional(),
  status: z.enum(['invited', 'active', 'suspended']).optional(),
});

export type LoginInput = z.infer<typeof LoginInputSchema>;
export type InviteUserInput = z.infer<typeof InviteUserInputSchema>;
export type AcceptInviteInput = z.infer<typeof AcceptInviteInputSchema>;
export type PasswordResetRequest = z.infer<typeof PasswordResetRequestSchema>;
export type PasswordResetConfirm = z.infer<typeof PasswordResetConfirmSchema>;
export type UpdateUserInput = z.infer<typeof UpdateUserInputSchema>;
