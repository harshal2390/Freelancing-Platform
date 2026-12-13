import { ContractStatus } from '@prisma/client';
import { z } from 'zod';

/** POST /api/contracts: hire the freelancer of one bid on your job (spec §3.4, D-016). */
export const hireSchema = z.object({
  bidId: z.uuid({ error: 'Choose a bid to accept' }),
});

/**
 * GET /api/contracts?status= (no status = all my contracts). One status, or several separated
 * by commas: the Active tab asks for "ACTIVE,DELIVERED" (D-020).
 */
export const contractsQuerySchema = z.object({
  status: z.preprocess(
    (value) => (typeof value === 'string' && value !== '' ? value.split(',') : undefined),
    z.array(z.enum(ContractStatus)).max(6).optional(),
  ),
});

/** POST /api/contracts/:id/deliver: an optional note, up to 2000 characters (spec §3.6). Saved
 * trimmed; empty or only spaces = no note. */
export const deliverSchema = z.object({
  message: z
    .string({ error: 'The message must be text' })
    .trim()
    .max(2000, { error: 'The message can be at most 2000 characters' })
    .optional()
    .transform((message) => message || undefined),
});

export type HireInput = z.infer<typeof hireSchema>;
export type ContractsQuery = z.infer<typeof contractsQuerySchema>;
export type DeliverInput = z.infer<typeof deliverSchema>;
