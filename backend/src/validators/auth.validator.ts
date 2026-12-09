import { z } from 'zod';

/** bcrypt only uses the first 72 bytes of a password, so longer ones are rejected. */
const BCRYPT_MAX_PASSWORD_BYTES = 72;

const emailField = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address' }));

export const signupSchema = z.object({
  fullName: z
    .string({ error: 'Full name is required' })
    .trim()
    .min(2, { error: 'Full name must be at least 2 characters' })
    .max(100, { error: 'Full name must be at most 100 characters' }),
  email: emailField,
  password: z
    .string({ error: 'Password is required' })
    .min(8, { error: 'Password must be at least 8 characters' })
    .refine((password) => Buffer.byteLength(password, 'utf8') <= BCRYPT_MAX_PASSWORD_BYTES, {
      error: `Password must be at most ${BCRYPT_MAX_PASSWORD_BYTES} bytes`,
    }),
  // ADMIN is deliberately not allowed: admins are never created through signup.
  role: z.enum(['FREELANCER', 'EMPLOYER'], { error: 'Role must be FREELANCER or EMPLOYER' }),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string({ error: 'Password is required' }).min(1, { error: 'Password is required' }),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
