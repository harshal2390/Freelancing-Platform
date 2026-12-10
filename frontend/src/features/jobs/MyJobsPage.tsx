import { BriefcaseIcon, PlusIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { JobCard, JobGridSkeleton } from './JobListPage';
import { JOB_STATUSES, useGetMyJobsQuery, type JobStatus } from './jobsApi';

const EMPTY_TEXT: Record<JobStatus, string> = {
  OPEN: 'You have no open jobs. Post one to start getting bids.',
  IN_PROGRESS: 'No jobs in progress yet. A job moves here when you hire a freelancer.',
  COMPLETED: 'No completed jobs yet.',
  CANCELLED: 'No cancelled jobs.',
};

/** The employer's own jobs, one tab per status. The tab is kept in the URL (?status=). */
export default function MyJobsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status') as JobStatus | null;
  const status: JobStatus = statusParam && statusParam in JOB_STATUSES ? statusParam : 'OPEN';
  const { data: jobs, isLoading, isFetching, isError, refetch } = useGetMyJobsQuery(status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My jobs</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Jobs you posted. Open jobs can be edited or deleted.
          </p>
        </div>
        <Button asChild>
          <Link to="/jobs/new">
            <PlusIcon /> Post a job
          </Link>
        </Button>
      </div>

      <Tabs value={status} onValueChange={(value) => setSearchParams({ status: value })}>
        <TabsList>
          {Object.entries(JOB_STATUSES).map(([value, { label }]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {isLoading ? (
        <JobGridSkeleton />
      ) : isError || !jobs ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load your jobs.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : jobs.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <BriefcaseIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{EMPTY_TEXT[status]}</p>
          {status === 'OPEN' && (
            <Button asChild variant="outline">
              <Link to="/jobs/new">Post a job</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className={cn('grid gap-5 sm:grid-cols-2 lg:grid-cols-3', isFetching && 'opacity-60')}>
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} showStatus />
          ))}
        </div>
      )}
    </div>
  );
}
