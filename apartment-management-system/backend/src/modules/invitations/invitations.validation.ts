import { z } from 'zod';
import { Role } from '@prisma/client';

export const createInvitationSchema = z.object({
  buildingId: z.string().uuid('Valid Building ID is required'),
  role: z.enum([Role.RESIDENT, Role.STAFF, Role.SECURITY], {
    errorMap: () => ({ message: 'Role must be RESIDENT, STAFF, or SECURITY' }),
  }),
  flatId: z.string().uuid().optional().nullable(),
  email: z.string().email().optional().nullable(),
  expiresInDays: z.number().int().min(1).max(90).default(7),
  // Role-specific presets
  designation: z.string().optional(),
  monthlySalary: z.number().positive().optional(),
  badgeNumber: z.string().optional(),
}).refine(
  (data) => {
    if (data.role === Role.RESIDENT && !data.flatId) {
      return false;
    }
    return true;
  },
  {
    message: 'Flat ID is required when inviting a Resident',
    path: ['flatId'],
  }
);

export const acceptInvitationSchema = z
  .object({
    token: z.string().min(4, 'Passkey token is required'),
    name: z.string().min(2, 'Full name must be at least 2 characters'),
    email: z.string().email('Valid email address is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    phone: z.string().optional(),
  })
  .strict();

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
