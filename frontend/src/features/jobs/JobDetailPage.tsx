import {
  ArrowLeftIcon,
  CircleCheckIcon,
  CircleIcon,
  FileTextIcon,
  MapPinIcon,
  PencilIcon,
  SendIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { getInitials, showFormErrors } from '@/components/shared';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useGetMeQuery, type User } from '@/features/auth/authApi';
import {
  BID_STATUSES,
  calculatePayoutCents,
  formatDeliveryDays,
  PLATFORM_FEE_PERCENT,
  useGetMyBidsQuery,
  usePlaceBidMutation,
} from '@/features/bids/bidsApi';
import { WithdrawBidButton } from '@/features/bids/MyBidsPage';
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

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

interface BidFormValues {
  price: string; // dollars, as typed; sent to the API as whole cents
  deliveryDays: string;
  coverMessage: string;
}

/** The bid form. The price starts at the job's budget; the fee preview updates as you type. */
function BidForm({ job }: { job: Job }) {
  const [placeBid, { isLoading }] = usePlaceBidMutation();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<BidFormValues>({
    defaultValues: { price: String(job.budgetCents / 100), deliveryDays: '', coverMessage: '' },
  });
  const typedPrice = Number(useWatch({ control, name: 'price' }));
  const priceCents = typedPrice > 0 ? Math.round(typedPrice * 100) : 0;
  const payoutCents = calculatePayoutCents(priceCents);

  const onSubmit = handleSubmit(async ({ price, deliveryDays, coverMessage }) => {
    try {
      await placeBid({
        jobId: job.id,
        priceCents: Math.round(Number(price) * 100), // $750.50 → 75050 cents
        deliveryDays: Number(deliveryDays),
        coverMessage,
      }).unwrap();
      toast.success('Bid sent');
    } catch (error) {
      showFormErrors(error, setError, { priceCents: 'price' });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="price">Your price (USD)</Label>
        <div className="relative">
          <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
            $
          </span>
          <Input
            id="price"
            type="number"
            inputMode="decimal"
            min={5}
            step="0.01"
            className="pl-7"
            aria-invalid={!!errors.price}
            {...register('price', {
              validate: (v) => {
                const dollars = Number(v);
                if (!v || Number.isNaN(dollars)) return 'Price is required';
                if (dollars < 5) return 'Price must be at least $5';
                return dollars <= 100_000 || 'Price must be at most $100,000';
              },
            })}
          />
        </div>
        <FieldError message={errors.price?.message} />
        <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Platform fee ({PLATFORM_FEE_PERCENT}%)</span>
            <span>−{formatCents(priceCents - payoutCents)}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span>You’ll receive</span>
            <span>{formatCents(payoutCents)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="deliveryDays">Delivery time (days)</Label>
        <Input
          id="deliveryDays"
          type="number"
          inputMode="numeric"
          min={1}
          max={90}
          step={1}
          placeholder="7"
          aria-invalid={!!errors.deliveryDays}
          {...register('deliveryDays', {
            validate: (v) => {
              const days = Number(v);
              if (!v) return 'Delivery time is required';
              return (Number.isInteger(days) && days >= 1 && days <= 90) || 'Use 1 to 90 days';
            },
          })}
        />
        <FieldError message={errors.deliveryDays?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="coverMessage">Cover message</Label>
        <Textarea
          id="coverMessage"
          rows={6}
          placeholder="Why are you a good fit? How will you do the work?"
          aria-invalid={!!errors.coverMessage}
          {...register('coverMessage', {
            validate: (v) => {
              const length = v.trim().length;
              if (length < 20) return 'Write at least 20 characters';
              return length <= 2000 || 'Write at most 2000 characters';
            },
          })}
        />
        <FieldError message={errors.coverMessage?.message} />
      </div>

      <Button type="submit" className="w-full" disabled={isLoading}>
        <SendIcon /> {isLoading ? 'Sending…' : 'Send bid'}
      </Button>
      <p className="text-xs text-muted-foreground">
        A bid can’t be edited. You can withdraw it while the job is open.
      </p>
    </form>
  );
}

/**
 * The freelancer's part of the job card: their bid if they sent one, else a checklist if
 * they can't bid yet (D-015), else the bid form. The API checks all of this again.
 */
function BidCard({ job, user }: { job: Job; user: User }) {
  const { data: myBids, isLoading, isError, refetch } = useGetMyBidsQuery(undefined);
  const profile = user.freelancerProfile;

  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (isError || !myBids) {
    return (
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>We couldn’t check your bids.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const myBid = myBids.find((bid) => bid.jobId === job.id);
  if (myBid) {
    const status = BID_STATUSES[myBid.status];
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium">Your bid</p>
          <Badge className={cn('border-0', status.className)}>{status.label}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {formatCents(myBid.priceCents)} · {formatDeliveryDays(myBid.deliveryDays)} · sent{' '}
          {formatTimeAgo(myBid.createdAt)}
        </p>
        {myBid.status === 'PENDING' && <WithdrawBidButton bidId={myBid.id} />}
        {myBid.status === 'WITHDRAWN' && (
          <p className="text-xs text-muted-foreground">
            You withdrew this bid, so you can’t bid on this job again.
          </p>
        )}
      </div>
    );
  }

  // Same rules as the API: a complete profile and payouts ready.
  const steps = [
    {
      label: 'Complete your profile',
      done: !!profile && profile.bio !== '' && profile.skills.length > 0 && profile.location !== '',
      to: '/profile?edit=true',
    },
    { label: 'Connect Stripe to get paid', done: !!profile?.payoutsReady, to: '/payouts' },
  ];

  if (steps.some((step) => !step.done)) {
    return (
      <div className="space-y-3">
        <p className="font-medium">Before you can bid</p>
        <ul className="space-y-2 text-sm">
          {steps.map(({ label, done, to }) => (
            <li key={label} className="flex items-center gap-2">
              {done ? (
                <>
                  <CircleCheckIcon className="size-4 text-primary" />
                  <span className="text-muted-foreground">{label}</span>
                </>
              ) : (
                <>
                  <CircleIcon className="size-4 text-muted-foreground" />
                  <Link to={to} className="text-primary underline-offset-4 hover:underline">
                    {label}
                  </Link>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return <BidForm job={job} />;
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

        <div className="space-y-4">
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
                <>
                  {job.contract && (
                    <Button asChild className="w-full">
                      <Link to={`/contracts/${job.contract.id}`}>
                        <FileTextIcon /> View contract
                      </Link>
                    </Button>
                  )}
                  <Button asChild className="w-full" variant={job.contract ? 'outline' : 'default'}>
                    <Link to={`/jobs/${job.id}/bids`}>
                      <UsersIcon /> View bids ({job._count.bids})
                    </Link>
                  </Button>
                  {job.status === 'OPEN' ? (
                    <OwnerActions job={job} />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Only open jobs can be edited or deleted.
                    </p>
                  )}
                </>
              ) : user.role === 'FREELANCER' ? (
                <BidCard job={job} user={user} />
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
