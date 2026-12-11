import { ContractStatus } from '@prisma/client';
import { z } from 'zod';
import { emptyToUndefined } from './job.validator';

/** POST /api/contracts: hire the freelancer of one bid on your job (spec §3.4, D-016). */
export const hireSchema = z.object({
  bidId: z.uuid({ error: 'Choose a bid to accept' }),
});

/** GET /api/contracts?status= (no status = all my contracts) */
export const contractsQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(ContractStatus).optional()),
});

export type HireInput = z.infer<typeof hireSchema>;
export type ContractsQuery = z.infer<typeof contractsQuerySchema>;
