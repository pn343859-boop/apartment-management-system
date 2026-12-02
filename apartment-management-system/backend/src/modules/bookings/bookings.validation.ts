import { z } from 'zod';
import { FacilityType, BookingStatus } from '@prisma/client';

export const createFacilitySchema = z.object({
  buildingId: z.string().uuid('Invalid building ID').optional(),
  name: z.string().min(2, 'Facility name must be at least 2 characters').max(100),
  type: z.nativeEnum(FacilityType),
  description: z.string().max(1000).optional(),
  capacity: z.number().int().min(1, 'Capacity must be at least 1 person'),
  bookingFee: z.number().min(0, 'Booking fee cannot be negative').default(0),
  depositAmount: z.number().min(0, 'Deposit cannot be negative').default(0),
  opensAt: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'opensAt must be in HH:mm 24-hour format')
    .default('06:00'),
  closesAt: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'closesAt must be in HH:mm 24-hour format')
    .default('22:00'),
  slotDurationMinutes: z.number().int().min(15).max(1440).default(60),
  maxAdvanceDays: z.number().int().min(1).max(365).default(30),
  requiresApproval: z.boolean().default(false),
  rules: z.string().max(2000).optional(),
  imageUrl: z.string().url().optional().or(z.literal('')),
});

export const updateFacilitySchema = createFacilitySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createBookingSchema = z
  .object({
    facilityId: z.string().uuid('Invalid facility ID format'),
    startTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
      message: 'startTime must be a valid ISO-8601 date string',
    }),
    endTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
      message: 'endTime must be a valid ISO-8601 date string',
    }),
    guestsCount: z.number().int().min(1, 'Must have at least 1 guest').default(1),
    purpose: z.string().min(2, 'Purpose must be at least 2 characters').max(200).optional(),
    specialRequests: z.string().max(500).optional(),
  })
  .refine(
    (data) => new Date(data.startTime).getTime() < new Date(data.endTime).getTime(),
    {
      message: 'startTime must be before endTime',
      path: ['endTime'],
    }
  );

export const reviewBookingSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT']),
    rejectionReason: z.string().max(500).optional(),
  })
  .refine(
    (data) => data.action !== 'REJECT' || (data.rejectionReason && data.rejectionReason.trim().length > 0),
    {
      message: 'rejectionReason is required when rejecting a booking request',
      path: ['rejectionReason'],
    }
  );

export const cancelBookingSchema = z.object({
  cancellationReason: z.string().max(500).optional(),
});

export interface BookingFilters {
  facilityId?: string;
  status?: BookingStatus;
  date?: string; // YYYY-MM-DD
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}
