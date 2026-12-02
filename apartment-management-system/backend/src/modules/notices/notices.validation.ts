import { z } from 'zod';
import { NoticeAudience, NoticePriority, NoticeCategory } from '@prisma/client';

export const createNoticeSchema = z.object({
  title: z
    .string()
    .min(3, 'Title must be at least 3 characters long')
    .max(150, 'Title cannot exceed 150 characters')
    .trim(),
  content: z
    .string()
    .min(5, 'Content must be at least 5 characters long')
    .max(5000, 'Content cannot exceed 5000 characters')
    .trim(),
  audience: z
    .nativeEnum(NoticeAudience, {
      errorMap: () => ({ message: 'Invalid notice audience' }),
    })
    .optional()
    .default(NoticeAudience.ALL),
  priority: z
    .nativeEnum(NoticePriority, {
      errorMap: () => ({ message: 'Invalid notice priority' }),
    })
    .optional()
    .default(NoticePriority.NORMAL),
  category: z
    .nativeEnum(NoticeCategory, {
      errorMap: () => ({ message: 'Invalid notice category' }),
    })
    .optional()
    .default(NoticeCategory.GENERAL),
  isPinned: z.boolean().optional().default(false),
  isEmergency: z.boolean().optional().default(false),
  attachmentUrl: z
    .string()
    .url('Attachment URL must be a valid URL')
    .max(1000)
    .optional()
    .nullable(),
  expiresAt: z.string().datetime({ offset: true }).optional().nullable().or(z.string().datetime().optional().nullable()),
  buildingId: z.string().uuid('Invalid building ID').optional(),
});

export const updateNoticeSchema = z.object({
  title: z
    .string()
    .min(3, 'Title must be at least 3 characters long')
    .max(150, 'Title cannot exceed 150 characters')
    .trim()
    .optional(),
  content: z
    .string()
    .min(5, 'Content must be at least 5 characters long')
    .max(5000, 'Content cannot exceed 5000 characters')
    .trim()
    .optional(),
  audience: z.nativeEnum(NoticeAudience).optional(),
  priority: z.nativeEnum(NoticePriority).optional(),
  category: z.nativeEnum(NoticeCategory).optional(),
  isPinned: z.boolean().optional(),
  isEmergency: z.boolean().optional(),
  attachmentUrl: z
    .string()
    .url('Attachment URL must be a valid URL')
    .max(1000)
    .optional()
    .nullable(),
  expiresAt: z.string().datetime({ offset: true }).optional().nullable().or(z.string().datetime().optional().nullable()),
});

export type CreateNoticeInput = z.infer<typeof createNoticeSchema>;
export type UpdateNoticeInput = z.infer<typeof updateNoticeSchema>;

export interface NoticeFilters {
  buildingId?: string;
  audience?: NoticeAudience;
  category?: NoticeCategory;
  priority?: NoticePriority;
  isEmergency?: boolean;
  isPinned?: boolean;
  activeOnly?: boolean;
  search?: string;
}
