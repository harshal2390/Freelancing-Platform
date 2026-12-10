import { ArrowLeftIcon, MapPinIcon, PencilIcon, SendIcon, Trash2Icon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { getInitials } from '@/components/shared';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetMeQuery } from '@/features/auth/authApi';
import type { ApiError } from '@/lib/axios';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';
import { JobImage } from './JobListPage';
import {
  formatCents,
  formatTimeAgo,
  getEmployerName,
  JOB_CATEGORIES,
  JOB_STATUSES,
  useDeleteJobMutation,
  useGetJobQuery,
  type Job,
} from './jobsApi';

/** Edit + Delete (with a confirm dialog), only for the employer who posted an OPEN job. */
function OwnerActions({ job }: { job: Job }) {
  const navigate = useNavigate();
  const [deleteJob, { isLoading }] = useDeleteJobMutation();

  const onDelete = async () => {
    try {
      await deleteJob(job.id).unwrap();
      toast.success('Job deleted');
      navigate('/my-jobs', { replace: true });
    } catch (error) {
      toast.error((error as ApiError).message);
    }
  };

  return (
    <div className="flex gap-2">
      <Button asChild variant="outline" className="flex-1">
        <Link to={`/jobs/${job.id}/edit`}>
          <PencilIcon /> Edit
        </Link>
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="flex-1 text-destructive hover:text-destructive">
            <Trash2Icon /> Delete
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this job?</AlertDialogTitle>
            <AlertDialogDescription>
              “{job.title}” will be removed for everyone. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={isLoading} onClick={onDelete}>
              Delete job
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function JobDetailPage() {
  const { id = '' } = useParams();
  const { data: user } = useGetMeQuery();
  const { data: job, isLoading, isError } = useGetJobQuery(id);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="aspect-[21/9] w-full rounded-xl" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (isError || !job || !user) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
        <p className="font-medium">This job doesn’t exist or isn’t open any more.</p>
        <Button asChild variant="outline">
          <Link to="/jobs">Back to jobs</Link>
        </Button>
      </div>
    );
  }

  const isOwner = job.employerId === user.id;
  const status = JOB_STATUSES[job.status];
  const { employer } = job;

  return (
    <div className="space-y-6">
      <Link
        to={isOwner ? '/my-jobs' : '/jobs'}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> {isOwner ? 'My jobs' : 'All jobs'}
      </Link>

      <JobImage job={job} width={1400} height={600} className="aspect-[21/9] rounded-xl border" />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{JOB_CATEGORIES[job.category].label}</Badge>
              {job.status !== 'OPEN' && (
                <Badge className={cn('border-0', status.className)}>{status.label}</Badge>
              )}
              <span className="text-sm text-muted-foreground">
                Posted {formatTimeAgo(job.createdAt)}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{job.title}</h1>
          </div>

          <div className="space-y-2">
            <h2 className="font-medium">Skills</h2>
            <div className="flex flex-wrap gap-1.5">
              {job.skills.map((skill) => (
                <Badge key={skill} variant="outline" className="font-normal">
                  {skill}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="font-medium">Description</h2>
            <p className="leading-relaxed whitespace-pre-line text-muted-foreground">
              {job.description}
            </p>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div>
                <p className="text-sm text-muted-foreground">Fixed budget</p>
                <p className="text-3xl font-semibold">{formatCents(job.budgetCents)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Paid into escrow before work starts.
                </p>
              </div>
              {isOwner ? (
                job.status === 'OPEN' ? (
                  <OwnerActions job={job} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Only open jobs can be edited or deleted.
                  </p>
                )
              ) : user.role === 'FREELANCER' ? (
                <>
                  <Button className="w-full" disabled>
                    <SendIcon /> Place a bid
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Bidding opens in the next update (Slice 4).
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Only freelancers can bid on jobs.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center gap-3 pt-6">
              <Avatar className="size-11">
                {employer.avatarUrl && (
                  <AvatarImage src={getCloudinaryThumbnail(employer.avatarUrl, 88, 88)} alt="" />
                )}
                <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                  {getInitials(employer.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{getEmployerName(job)}</p>
                {employer.employerProfile?.companyName && (
                  <p className="truncate text-sm text-muted-foreground">{employer.fullName}</p>
                )}
                {employer.employerProfile?.location && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPinIcon className="size-3" /> {employer.employerProfile.location}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
