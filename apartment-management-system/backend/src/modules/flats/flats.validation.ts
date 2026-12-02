import { z } from 'zod';

export const createFlatSchema = z.object({
  buildingId: z.string().uuid('Valid Building ID is required'),
  flatNumber: z
    .string()
    .min(1, 'Flat number is required')
    .transform((val) => val.toUpperCase().trim()),
  floor: z.number().int().min(0, 'Floor must be 0 or higher'),
  block: z.string().optional().nullable(),
  bhkType: z.string().optional().nullable(), // e.g. "1BHK", "2BHK", "3BHK", "Penthouse"
  areaSqFt: z.number().positive('Area in sq ft must be positive').optional().nullable(),
});

export const updateFlatSchema = createFlatSchema.partial().omit({ buildingId: true });

export type CreateFlatInput = z.infer<typeof createFlatSchema>;
export type UpdateFlatInput = z.infer<typeof updateFlatSchema>;
