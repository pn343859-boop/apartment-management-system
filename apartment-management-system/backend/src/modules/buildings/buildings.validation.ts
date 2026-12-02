import { z } from 'zod';

export const createBuildingSchema = z.object({
  name: z.string().min(2, 'Building name must be at least 2 characters'),
  code: z
    .string()
    .min(2, 'Code must be at least 2 characters')
    .max(10, 'Code cannot exceed 10 characters')
    .transform((val) => val.toUpperCase().trim()),
  address: z.string().min(3, 'Address is required'),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  pincode: z.string().min(4, 'Pincode must be at least 4 characters').max(10),
  totalFloors: z.number().int().min(1, 'Total floors must be at least 1').default(1),
});

export const updateBuildingSchema = createBuildingSchema.partial();

export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;
