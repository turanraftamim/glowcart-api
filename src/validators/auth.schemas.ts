import { z } from 'zod';
import { phone } from './common.js';

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters') // bcrypt limit
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const email = z.string().trim().toLowerCase().email();

export const registerSchema = z.object({
  firstName: z.string().trim().min(1).max(50),
  lastName: z.string().trim().max(50).optional(),
  email,
  password,
  phone: phone.optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(50),
    lastName: z.string().trim().max(50),
    phone,
  })
  .partial()
  .strict();

export const adminUpdateUserSchema = z
  .object({
    firstName: z.string().trim().min(1).max(50),
    lastName: z.string().trim().max(50),
    email,
    phone,
    role: z.enum(['USER', 'ADMIN']),
  })
  .partial()
  .strict();

export const updateRoleSchema = z.object({ role: z.enum(['USER', 'ADMIN']) });

export const listUsersQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: z.enum(['USER', 'ADMIN', 'user', 'admin']).optional(),
  search: z.string().trim().max(100).optional(),
});
