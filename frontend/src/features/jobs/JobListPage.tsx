import { ChevronLeftIcon, ChevronRightIcon, SearchIcon, SearchXIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetMeQuery } from '@/features/auth/authApi';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';
import {
  formatCents,
  formatTimeAgo,
  getEmployerName,
  JOB_CATEGORIES,
  JOB_STATUSES,
  useBrowseJobsQuery,
  type Job,
  type JobCategory,
} from './jobsApi';

const ALL_CATEGORIES = 'ALL'; // a Select item can't have an empty value

/** The job's cover image, or a coloured placeholder with the category icon. */
export function JobImage({
  job,
  width,
  height,
  className,
}: {
  job: Pick<Job, 'imageUrl' | 'category'>;
  width: number;
  height: number;
  className?: string;
}) {
  if (job.imageUrl) {
    return (
      <img
        src={getCloudinaryThumbnail(job.imageUrl, width, height)}
        alt=""
        loading="lazy"
        className={cn('w-full bg-muted object-cover', className)}
      />
    );
  }
  const { icon: Icon, tone } = JOB_CATEGORIES[job.category];
  return (
    <div
      className={cn('flex w-full items-center justify-center bg-gradient-to-br', tone, className)}
    >
      <Icon className="size-10 opacity-80" />
    </div>
  );
}

/**
 * One job in a grid: image, category, budget, title, skills, employer. Also used by My jobs,
 * where `showStatus` adds the owner's details: the status badge and the bid count.
 */
export function JobCard({ job, showStatus = false }: { job: Job; showStatus?: boolean }) {
  const extraSkills = job.skills.length - 3;
  const bidCount = `${job._count.bids} ${job._count.bids === 1 ? 'bid' : 'bids'}`;
  return (
    <Link
      to={`/jobs/${job.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative">
        <JobImage job={job} width={640} height={360} className="aspect-video" />
        {showStatus && (
          <Badge
            className={cn('absolute top-3 left-3 border-0', JOB_STATUSES[job.status].className)}
          >
            {JOB_STATUSES[job.status].label}
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="secondary">{JOB_CATEGORIES[job.category].label}</Badge>
          <span className="font-semibold">{formatCents(job.budgetCents)}</span>
        </div>
        <h3 className="line-clamp-2 font-medium group-hover:text-primary">{job.title}</h3>
        <div className="flex flex-wrap gap-1.5">
          {job.skills.slice(0, 3).map((skill) => (
            <Badge key={skill} variant="outline" className="font-normal">
              {skill}
            </Badge>
          ))}
          {extraSkills > 0 && (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              +{extraSkills}
            </Badge>
          )}
        </div>
        <p className="mt-auto text-xs text-muted-foreground">
          {getEmployerName(job)} · {formatTimeAgo(job.createdAt)}
          {showStatus && ` · ${bidCount}`}
        </p>
      </div>
    </Link>
  );
}

/** Skeleton cards while a list loads. */
export function JobGridSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="overflow-hidden rounded-xl border bg-card">
          <Skeleton className="aspect-video rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** "Find work" for freelancers, "Browse jobs" for employers. Filters live in the URL, so F5 keeps them. */
export default function JobListPage() {
  const { data: user } = useGetMeQuery();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') ?? '';
  const category = (searchParams.get('category') as JobCategory | null) ?? undefined;
  const page = Number(searchParams.get('page')) || 1;
  const [searchText, setSearchText] = useState(search); // what is typed in the box
  const debouncedSearch = useDebouncedValue(searchText.trim(), 400);

  const { data, isLoading, isFetching, isError, refetch } = useBrowseJobsQuery({
    search: search || undefined,
    category,
    page,
  });

  /** Changes one filter in the URL. Any new filter goes back to page 1. */
  const updateFilters = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setSearchParams(next);
  };

  // 400 ms after the user stops typing, put the search into the URL, which loads the results.
  // `replace` = no new browser-history entry for every word typed.
  // It only re-runs when the typed text settles (not on other filter changes), on purpose.
  useEffect(() => {
    if (debouncedSearch === (searchParams.get('search') ?? '')) return;
    const next = new URLSearchParams(searchParams);
    if (debouncedSearch) next.set('search', debouncedSearch);
    else next.delete('search');
    next.delete('page');
    setSearchParams(next, { replace: true });
  }, [debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const isFreelancer = user?.role === 'FREELANCER';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {isFreelancer ? 'Find work' : 'Browse jobs'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isFreelancer
            ? 'Open jobs from employers. Every job is paid through escrow.'
            : 'All open jobs on FreelanceHub. Only freelancers can bid.'}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search a title word or a skill, e.g. react"
            className="pl-9"
            aria-label="Search jobs"
          />
        </div>
        <Select
          value={category ?? ALL_CATEGORIES}
          onValueChange={(value) =>
            updateFilters({ category: value === ALL_CATEGORIES ? undefined : value })
          }
        >
          <SelectTrigger className="sm:w-52" aria-label="Category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
            {Object.entries(JOB_CATEGORIES).map(([value, { label }]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <JobGridSkeleton />
      ) : isError || !data ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load the jobs.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : data.jobs.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <SearchXIcon className="size-8 text-muted-foreground" />
          <p className="font-medium">No jobs found</p>
          <p className="text-sm text-muted-foreground">Try another word, or clear the filters.</p>
          {(search || category) && (
            <Button
              variant="outline"
              onClick={() => {
                setSearchText('');
                setSearchParams({});
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {data.total} open {data.total === 1 ? 'job' : 'jobs'}
          </p>
          <div
            className={cn('grid gap-5 sm:grid-cols-2 lg:grid-cols-3', isFetching && 'opacity-60')}
          >
            {data.jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
          {data.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateFilters({ page: String(page - 1) })}
              >
                <ChevronLeftIcon /> Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => updateFilters({ page: String(page + 1) })}
              >
                Next <ChevronRightIcon />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
