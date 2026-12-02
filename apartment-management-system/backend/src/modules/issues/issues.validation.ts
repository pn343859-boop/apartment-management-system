import { z } from 'zod';
import { IssueCategory, IssuePriority, IssueStatus } from '@prisma/client';

export const createIssueSchema = z.object({
  title: z
    .string()
    .min(3, 'Title must be at least 3 characters long')
    .max(100, 'Title cannot exceed 100 characters')
    .trim(),
  description: z
    .string()
    .min(5, 'Description must be at least 5 characters long')
    .max(2000, 'Description cannot exceed 2000 characters')
    .trim(),
  category: z.nativeEnum(IssueCategory, {
    errorMap: () => ({ message: 'Invalid issue category' }),
  }),
  priority: z
    .nativeEnum(IssuePriority, {
      errorMap: () => ({ message: 'Invalid issue priority' }),
    })
    .optional()
    .default(IssuePriority.MEDIUM),
  flatId: z.string().uuid('Invalid flat ID').optional().nullable(),
  buildingId: z.string().uuid('Invalid building ID').optional(),
});

export const assignIssueSchema = z.object({
  technicianId: z.string().uuid('Valid technician UUID is required'),
  notes: z.string().max(500).optional(),
});

export const updateIssueStatusSchema = z.object({
  status: z.nativeEnum(IssueStatus, {
    errorMap: () => ({ message: 'Invalid issue status' }),
  }),
  resolution: z.string().max(2000).optional(),
  notes: z.string().max(500).optional(),
});

export const residentFeedbackSchema = z.object({
  rating: z
    .number()
    .int('Rating must be an integer')
    .min(1, 'Rating must be at least 1 star')
    .max(5, 'Rating cannot exceed 5 stars'),
  feedback: z.string().max(1000, 'Feedback cannot exceed 1000 characters').optional(),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type AssignIssueInput = z.infer<typeof assignIssueSchema>;
export type UpdateIssueStatusInput = z.infer<typeof updateIssueStatusSchema>;
export type ResidentFeedbackInput = z.infer<typeof residentFeedbackSchema>;
