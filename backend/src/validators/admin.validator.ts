import { ContractStatus, DisputeOutcome, DisputeStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { emptyToUndefined } from './job.validator';

const pageField = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(1).max(1000).default(1),
);

/** GET /api/admin/disputes?status= (no status = OPEN: the queue) */
export const disputesQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(DisputeStatus).default('OPEN')),
});

/** POST /api/admin/disputes/:id/decide (spec §3.9). The note is optional; empty = no note. */
export const decideDisputeSchema = z.object({
  outcome: z.enum(DisputeOutcome, { error: 'Choose release or refund' }),
  note: z
    .string({ error: 'The note must be text' })
    .trim()
    .max(1000, { error: 'The note can be at most 1000 characters' })
    .optional()
    .transform((note) => note || undefined),
});

/** GET /api/admin/users?search=&role=&page= (the search matches the name or the email) */
export const adminUsersQuerySchema = z.object({
  search: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  role: z.preprocess(emptyToUndefined, z.enum(UserRole).optional()),
  page: pageField,
});

/** GET /api/admin/contracts?status=&page= */
export const adminContractsQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(ContractStatus).optional()),
  page: pageField,
});

export type DisputesQuery = z.infer<typeof disputesQuerySchema>;
export type DecideDisputeInput = z.infer<typeof decideDisputeSchema>;
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
export type AdminContractsQuery = z.infer<typeof adminContractsQuerySchema>;
