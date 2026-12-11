import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import type { JobInput, ListJobsQuery, MyJobsQuery } from '../validators/job.validator';
import type { AuthUser } from './auth.service';

export const JOBS_PAGE_SIZE = 12; // fills a 3-column grid

/**
 * Every job response includes a small, public part of its employer (never the email),
 * its bid count for "N bids" (withdrawn bids don't count), and its contract id once someone
 * is hired ("View contract"; only the owner can see jobs that aren't OPEN).
 */
const withEmployer = {
  employer: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      employerProfile: { select: { companyName: true, location: true } },
    },
  },
  _count: { select: { bids: { where: { status: { not: 'WITHDRAWN' } } } } },
  contract: { select: { id: true } },
} satisfies Prisma.JobInclude;

export type JobWithEmployer = Prisma.JobGetPayload<{ include: typeof withEmployer }>;

export interface JobPage {
  jobs: JobWithEmployer[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export async function createJob(employerId: string, input: JobInput): Promise<JobWithEmployer> {
  return prisma.job.create({ data: { ...input, employerId }, include: withEmployer });
}

/**
 * Open jobs for the "Find work" grid, newest first, one page at a time.
 * The search matches the title (partial, any case) OR one skill exactly (skills are lowercase).
 */
export async function listOpenJobs({ search, category, page }: ListJobsQuery): Promise<JobPage> {
  const where: Prisma.JobWhereInput = {
    status: 'OPEN',
    category,
    ...(search && {
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { skills: { has: search.toLowerCase() } },
      ],
    }),
  };

  const [jobs, total] = await Promise.all([
    prisma.job.findMany({
      where,
      include: withEmployer,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * JOBS_PAGE_SIZE,
      take: JOBS_PAGE_SIZE,
    }),
    prisma.job.count({ where }),
  ]);

  return {
    jobs,
    page,
    pageSize: JOBS_PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / JOBS_PAGE_SIZE)),
  };
}

/** The employer's own jobs ("My jobs"), optionally one status (tab). */
export async function listMyJobs(
  employerId: string,
  { status }: MyJobsQuery,
): Promise<JobWithEmployer[]> {
  return prisma.job.findMany({
    where: { employerId, status },
    include: withEmployer,
    orderBy: { createdAt: 'desc' },
  });
}

/** Anyone logged in can open an OPEN job. Other jobs are visible only to their owner. */
export async function getJobForViewer(jobId: string, viewer: AuthUser): Promise<JobWithEmployer> {
  const job = await prisma.job.findUnique({ where: { id: jobId }, include: withEmployer });
  if (!job || (job.status !== 'OPEN' && job.employerId !== viewer.id)) {
    throw new ApiError(404, 'Job not found');
  }
  return job;
}

/** Edit a job: only the employer who posted it, and only while it is OPEN. */
export async function updateJob(
  jobId: string,
  employerId: string,
  input: JobInput,
): Promise<JobWithEmployer> {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  // Someone else's job gives 404 too, so we don't reveal that it exists.
  if (!job || job.employerId !== employerId) throw new ApiError(404, 'Job not found');
  if (job.status !== 'OPEN') throw new ApiError(409, 'Only open jobs can be edited');

  return prisma.job.update({ where: { id: jobId }, data: input, include: withEmployer });
}

/** Delete a job: same rules as edit. */
export async function deleteJob(jobId: string, employerId: string): Promise<void> {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.employerId !== employerId) throw new ApiError(404, 'Job not found');
  if (job.status !== 'OPEN') throw new ApiError(409, 'Only open jobs can be deleted');

  await prisma.job.delete({ where: { id: jobId } });
}
