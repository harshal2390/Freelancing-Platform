import { JobCategory, JobStatus } from '@prisma/client';
import { z } from 'zod';
import { imageUrlField, skillsField } from './profile.validator';

/** Query strings send "" for an empty filter; treat it as "not given". */
export const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

/** Used for both creating and editing a job (edit replaces all fields). */
export const jobSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(10, { error: 'Title must be at least 10 characters' })
    .max(120, { error: 'Title must be at most 120 characters' }),
  description: z
    .string({ error: 'Description is required' })
    .trim()
    .min(50, { error: 'Description must be at least 50 characters' })
    .max(5000, { error: 'Description must be at most 5000 characters' }),
  category: z.enum(JobCategory, { error: 'Choose a category' }),
  skills: skillsField(10),
  // Money is whole cents: $5.00 = 500, $100,000 = 10,000,000.
  budgetCents: z
    .number({ error: 'Budget is required' })
    .int({ error: 'Budget must be in whole cents' })
    .min(500, { error: 'Budget must be at least $5' })
    .max(10_000_000, { error: 'Budget must be at most $100,000' }),
  imageUrl: imageUrlField,
});

/** GET /api/jobs?search=&category=&page= */
export const listJobsQuerySchema = z.object({
  search: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  category: z.preprocess(emptyToUndefined, z.enum(JobCategory).optional()),
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(1000).default(1)),
});

/** GET /api/jobs/mine?status= */
export const myJobsQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(JobStatus).optional()),
});

export type JobInput = z.infer<typeof jobSchema>;
export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;
export type MyJobsQuery = z.infer<typeof myJobsQuerySchema>;
