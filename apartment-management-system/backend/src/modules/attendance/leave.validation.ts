import { z } from 'zod';
import { LeaveType, LeaveStatus } from '@prisma/client';

export const applyLeaveSchema = z.object({
  leaveType: z.nativeEnum(LeaveType, {
    errorMap: () => ({ message: 'Valid leave type (CASUAL, SICK, EMERGENCY, UNPAID) is required' }),
  }),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Start date must be in YYYY-MM-DD format' }),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'End date must be in YYYY-MM-DD format' }),
  reason: z.string().min(3, { message: 'Reason must be at least 3 characters' }),
});

export type ApplyLeaveInput = z.infer<typeof applyLeaveSchema>;

export const reviewLeaveSchema = z.object({
  status: z.enum([LeaveStatus.APPROVED, LeaveStatus.REJECTED], {
    errorMap: () => ({ message: 'Status must be APPROVED or REJECTED' }),
  }),
  reviewNotes: z.string().optional(),
});

export type ReviewLeaveInput = z.infer<typeof reviewLeaveSchema>;
