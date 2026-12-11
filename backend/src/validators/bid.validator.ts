import { BidStatus } from '@prisma/client';
import { z } from 'zod';
import { emptyToUndefined } from './job.validator';

/** POST /api/bids. A bid can't be edited later, only withdrawn (spec §3.4). */
export const bidSchema = z.object({
  jobId: z.uuid({ error: 'Choose a job to bid on' }),
  // Same limits as a job budget: $5 to $100,000, in whole cents.
  priceCents: z
    .number({ error: 'Price is required' })
    .int({ error: 'Price must be in whole cents' })
    .min(500, { error: 'Price must be at least $5' })
    .max(10_000_000, { error: 'Price must be at most $100,000' }),
  deliveryDays: z
    .number({ error: 'Delivery time is required' })
    .int({ error: 'Delivery time must be whole days' })
    .min(1, { error: 'Delivery time must be at least 1 day' })
    .max(90, { error: 'Delivery time must be at most 90 days' }),
  coverMessage: z
    .string({ error: 'Cover message is required' })
    .trim()
    .min(20, { error: 'Cover message must be at least 20 characters' })
    .max(2000, { error: 'Cover message must be at most 2000 characters' }),
});

/** GET /api/bids/mine?status= (no status = all my bids) */
export const myBidsQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(BidStatus).optional()),
});

/** GET /api/bids?jobId= (the employer's own job) */
export const jobBidsQuerySchema = z.object({
  jobId: z.uuid({ error: 'jobId must be a valid id' }),
});

export type BidInput = z.infer<typeof bidSchema>;
export type MyBidsQuery = z.infer<typeof myBidsQuerySchema>;
export type JobBidsQuery = z.infer<typeof jobBidsQuerySchema>;
