import {
  BrainIcon,
  CodeIcon,
  LayersIcon,
  PaletteIcon,
  PenLineIcon,
  ServerIcon,
  SmartphoneIcon,
  type LucideIcon,
} from 'lucide-react';
import { baseApi } from '@/app/api';

export type JobCategory =
  'WEB_DEVELOPMENT' | 'MOBILE_DEVELOPMENT' | 'DESIGN' | 'WRITING' | 'DATA_AI' | 'DEVOPS' | 'OTHER';

export type JobStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

/** Label, icon and placeholder colours for each category (used when a job has no image). */
export const JOB_CATEGORIES: Record<
  JobCategory,
  { label: string; icon: LucideIcon; tone: string }
> = {
  WEB_DEVELOPMENT: {
    label: 'Web development',
    icon: CodeIcon,
    tone: 'from-sky-500/25 to-sky-500/5 text-sky-600',
  },
  MOBILE_DEVELOPMENT: {
    label: 'Mobile development',
    icon: SmartphoneIcon,
    tone: 'from-violet-500/25 to-violet-500/5 text-violet-600',
  },
  DESIGN: {
    label: 'Design',
    icon: PaletteIcon,
    tone: 'from-pink-500/25 to-pink-500/5 text-pink-600',
  },
  WRITING: {
    label: 'Writing',
    icon: PenLineIcon,
    tone: 'from-amber-500/25 to-amber-500/5 text-amber-600',
  },
  DATA_AI: {
    label: 'Data & AI',
    icon: BrainIcon,
    tone: 'from-emerald-500/25 to-emerald-500/5 text-emerald-600',
  },
  DEVOPS: {
    label: 'DevOps',
    icon: ServerIcon,
    tone: 'from-orange-500/25 to-orange-500/5 text-orange-600',
  },
  OTHER: {
    label: 'Other',
    icon: LayersIcon,
    tone: 'from-slate-500/25 to-slate-500/5 text-slate-600',
  },
};

export const JOB_STATUSES: Record<JobStatus, { label: string; className: string }> = {
  OPEN: { label: 'Open', className: 'bg-primary/10 text-primary' },
  IN_PROGRESS: { label: 'In progress', className: 'bg-blue-500/10 text-blue-600' },
  COMPLETED: { label: 'Completed', className: 'bg-emerald-600 text-white' },
  CANCELLED: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
};

export interface Job {
  id: string;
  employerId: string;
  title: string;
  description: string;
  category: JobCategory;
  skills: string[];
  budgetCents: number;
  imageUrl: string | null;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  employer: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    employerProfile: { companyName: string | null; location: string } | null;
  };
  _count: { bids: number }; // bids that aren't withdrawn (Slice 4)
  contract: { id: string } | null; // set once someone is hired (Slice 5)
}

export interface JobPage {
  jobs: Job[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface JobRequest {
  title: string;
  description: string;
  category: JobCategory;
  skills: string[];
  budgetCents: number;
  imageUrl: string | null;
}

export interface BrowseJobsParams {
  search?: string;
  category?: JobCategory;
  page?: number;
}

/** 80000 → "$800", 80050 → "$800.50". Money is always whole cents in the API. */
export function formatCents(cents: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** "3 days ago", in the browser's language and time zone. */
export function formatTimeAgo(isoDate: string) {
  const minutes = Math.round((new Date(isoDate).getTime() - Date.now()) / 60_000);
  const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return format.format(minutes, 'minute');
  if (Math.abs(minutes) < 60 * 24) return format.format(Math.round(minutes / 60), 'hour');
  return format.format(Math.round(minutes / (60 * 24)), 'day');
}

/** The employer's company name, or their own name if they have no company. */
export const getEmployerName = (job: Job) =>
  job.employer.employerProfile?.companyName || job.employer.fullName;

export const jobsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    browseJobs: build.query<JobPage, BrowseJobsParams>({
      query: (params) => ({ url: '/jobs', params }),
      providesTags: ['Job'],
    }),
    getMyJobs: build.query<Job[], JobStatus>({
      query: (status) => ({ url: '/jobs/mine', params: { status } }),
      transformResponse: (response: { jobs: Job[] }) => response.jobs,
      providesTags: ['Job'],
    }),
    getJob: build.query<Job, string>({
      query: (id) => ({ url: `/jobs/${id}` }),
      transformResponse: (response: { job: Job }) => response.job,
      providesTags: (_result, _error, id) => [{ type: 'Job', id }],
    }),
    // Any change refetches every job list and detail on screen ('Job' matches them all).
    createJob: build.mutation<Job, JobRequest>({
      query: (data) => ({ url: '/jobs', method: 'POST', data }),
      transformResponse: (response: { job: Job }) => response.job,
      invalidatesTags: ['Job'],
    }),
    updateJob: build.mutation<Job, { id: string; data: JobRequest }>({
      query: ({ id, data }) => ({ url: `/jobs/${id}`, method: 'PUT', data }),
      transformResponse: (response: { job: Job }) => response.job,
      invalidatesTags: ['Job'],
    }),
    deleteJob: build.mutation<void, string>({
      query: (id) => ({ url: `/jobs/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Job'],
    }),
  }),
});

export const {
  useBrowseJobsQuery,
  useGetMyJobsQuery,
  useGetJobQuery,
  useCreateJobMutation,
  useUpdateJobMutation,
  useDeleteJobMutation,
} = jobsApi;
