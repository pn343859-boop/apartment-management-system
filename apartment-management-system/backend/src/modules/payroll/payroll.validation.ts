import { z } from 'zod';

export const generateMonthlyPayrollSchema = z.object({
  buildingId: z.string().uuid('Invalid building ID'),
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in YYYY-MM format (e.g. 2026-10)'),
  forceRecalculate: z.boolean().optional(),
});

export const adjustSalarySchema = z.object({
  amount: z.number().min(0, 'Salary amount must be greater than or equal to 0'),
  bonus: z.number().min(0, 'Bonus must be non-negative').optional(),
  deductions: z.number().min(0, 'Deductions must be non-negative').optional(),
  notes: z.string().min(3, 'Adjustment reason/note is required').max(500),
});

export const processSalaryPayoutSchema = z.object({
  paymentMethod: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export type GenerateMonthlyPayrollInput = z.infer<typeof generateMonthlyPayrollSchema>;
export type AdjustSalaryInput = z.infer<typeof adjustSalarySchema>;
export type ProcessSalaryPayoutInput = z.infer<typeof processSalaryPayoutSchema>;
