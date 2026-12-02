import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters long'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6, 'Current password is required'),
  newPassword: z
    .string()
    .min(6, 'New password must be at least 6 characters')
    .refine((val) => val.trim().length > 0, 'Password cannot be only whitespace'),
});

export const adminRegisterSchema = z
  .object({
    location: z
      .string()
      .trim()
      .min(2, 'Location must be at least 2 characters')
      .max(200, 'Location cannot exceed 200 characters'),
    apartmentName: z
      .string()
      .trim()
      .min(2, 'Apartment / Building name must be at least 2 characters')
      .max(120, 'Apartment / Building name cannot exceed 120 characters'),
    fullName: z
      .string()
      .trim()
      .min(2, 'Admin full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please enter a valid email address')
      .refine((val) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val), {
        message: 'Please enter a valid email address with a valid domain',
      }),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters long')
      .max(128, 'Password cannot exceed 128 characters')
      .refine((val) => val.trim().length >= 6, 'Password cannot be only whitespace'),
    confirmPassword: z.string().min(6, 'Confirm password is required'),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type AdminRegisterInput = z.infer<typeof adminRegisterSchema>;
