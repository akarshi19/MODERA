import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const client = z.enum(['web', 'mobile']).default('web');

export const registerSchema = z.strictObject({
  email,
  password: z.string().min(10).max(200),
  displayName: z.string().trim().min(1).max(80),
  client,
});

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(200),
  client,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
