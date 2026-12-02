import { z } from 'zod';

export const checkInVisitorSchema = z.object({
  flatId: z.string().uuid({ message: 'Valid flat ID is required' }),
  name: z.string().min(2, { message: 'Visitor name must be at least 2 characters' }),
  phone: z.string().optional(),
  purpose: z.string().min(2, { message: 'Purpose of visit is required' }),
  vehicleNo: z.string().optional(),
  notes: z.string().optional(),
});

export type CheckInVisitorInput = z.infer<typeof checkInVisitorSchema>;
