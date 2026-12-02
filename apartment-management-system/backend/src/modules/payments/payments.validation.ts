import { z } from 'zod';
import { ChargeType } from '@prisma/client';

export const processPaymentSchema = z.object({
  chargeId: z.string().uuid('Valid Charge ID is required'),
  paymentMethod: z.string().default('SIMULATED_UPI'),
  notes: z.string().optional(),
});

export const createChargeSchema = z.object({
  buildingId: z.string().uuid('Building ID is required'),
  flatId: z.string().uuid('Flat ID is required'),
  type: z.nativeEnum(ChargeType),
  title: z.string().min(2, 'Title is required'),
  description: z.string().optional(),
  amount: z.number().positive('Amount must be greater than zero'),
  dueDate: z.string().or(z.date()),
});

export const generateBulkChargesSchema = z.object({
  buildingId: z.string().uuid('Building ID is required'),
  type: z.nativeEnum(ChargeType).default(ChargeType.MAINTENANCE),
  title: z.string().min(2, 'Title must be at least 2 characters'),
  description: z.string().optional(),
  billingMode: z.enum(['FIXED', 'PER_SQFT']).default('FIXED'),
  amount: z.number().positive('Amount or rate must be greater than zero'),
  dueDate: z.string().min(1, 'Due date is required'),
  targetFilter: z.enum(['ALL', 'OCCUPIED_ONLY']).default('ALL'),
});

export const scanOverdueChargesSchema = z.object({
  buildingId: z.string().uuid('Building ID is required'),
  applyLateFee: z.boolean().default(false),
  lateFeeAmount: z.number().positive('Late fee amount must be positive').optional(),
  lateFeePercentage: z.number().min(0).max(100).optional(),
});

export const waiveChargeSchema = z.object({
  reason: z.string().min(3, 'Waiver reason must be at least 3 characters'),
});

export type ProcessPaymentInput = z.infer<typeof processPaymentSchema>;
export type CreateChargeInput = z.infer<typeof createChargeSchema>;
export type GenerateBulkChargesInput = z.infer<typeof generateBulkChargesSchema>;
export type ScanOverdueChargesInput = z.infer<typeof scanOverdueChargesSchema>;
export type WaiveChargeInput = z.infer<typeof waiveChargeSchema>;
