import { z } from 'zod';

export const logDeliverySchema = z.object({
  flatId: z.string().uuid({ message: 'Valid flat ID is required' }),
  company: z.string().min(2, { message: 'Courier or delivery company name is required' }),
  deliveryPerson: z.string().optional(),
  trackingNo: z.string().optional(),
  notes: z.string().optional(),
});

export type LogDeliveryInput = z.infer<typeof logDeliverySchema>;
