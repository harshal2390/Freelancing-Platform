import {
  ArrowLeftIcon,
  FileTextIcon,
  HandshakeIcon,
  MapPinIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react';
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
import { useHireFreelancerMutation } from '@/features/contracts/contractsApi';
import { formatCents, formatTimeAgo, useGetJobQuery } from '@/features/jobs/jobsApi';
import type { ApiError } from '@/lib/axios';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';
import {
  BID_STATUSES,
  calculatePayoutCents,
  formatDeliveryDays,
  PLATFORM_FEE_PERCENT,
  useGetJobBidsQuery,
  type JobBid,
} from './bidsApi';

/**
 * Hire = accept this bid (D-016). The dialog shows the deal; then the contract page, where
 * the employer funds escrow. The fee here is a preview: the backend saves the real one.
 */
function HireButton({ bid }: { bid: JobBid }) {
  const navigate = useNavigate();
  const [hireFreelancer, { isLoading }] = useHireFreelancerMutation();
  const payoutCents = calculatePayoutCents(bid.priceCents);

  const onHire = async () => {
    try {
      const contract = await hireFreelancer(bid.id).unwrap();
      toast.success(`You hired ${bid.freelancer.fullName}. Fund escrow so the work can start.`);
      navigate(`/contracts/${contract.id}`);
    } catch (error) {
      toast.error((error as ApiError).message); // e.g. 409: the bid was just withdrawn
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm">
          <HandshakeIcon /> Hire
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hire {bid.freelancer.fullName}?</AlertDialogTitle>
          <AlertDialogDescription>
            This creates the contract. Next you fund escrow, and the work starts once the money is
            in. The other bids are marked “Not selected” and the job stops taking bids.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
          <div className="flex justify-between font-medium">
            <span>You pay into escrow</span>
            <span>{formatCents(bid.priceCents)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Freelancer fee ({PLATFORM_FEE_PERCENT}%)</span>
            <span>−{formatCents(bid.priceCents - payoutCents)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Freelancer receives</span>
            <span>{formatCents(payoutCents)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Delivery</span>
            <span>{formatDeliveryDays(bid.deliveryDays)} after funding</span>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction disabled={isLoading} onClick={onHire}>
            Hire and continue
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** One bid: who sent it, their price and time, the cover message, and Hire while possible. */
function JobBidCard({ bid, isJobOpen }: { bid: JobBid; isJobOpen: boolean }) {
  const { freelancer } = bid;
  const profile = freelancer.freelancerProfile;
  const profileUrl = `/freelancers/${freelancer.id}`;
  const skills = profile?.skills ?? [];

  return (
    <Card className={cn(bid.status === 'ACCEPTED' && 'border-primary/40')}>
      <CardContent className="space-y-4 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-11">
              {freelancer.avatarUrl && (
                <AvatarImage src={getCloudinaryThumbnail(freelancer.avatarUrl, 88, 88)} alt="" />
              )}
              <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                {getInitials(freelancer.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={profileUrl} className="font-medium hover:text-primary">
                  {freelancer.fullName}
                </Link>
                {bid.status === 'ACCEPTED' && (
                  <Badge className={cn('border-0', BID_STATUSES.ACCEPTED.className)}>Hired</Badge>
                )}
                {bid.status === 'REJECTED' && (
                  <Badge className={cn('border-0', BID_STATUSES.REJECTED.className)}>
                    {BID_STATUSES.REJECTED.label}
                  </Badge>
                )}
              </div>
              {profile?.location && (
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPinIcon className="size-3" /> {profile.location}
                </p>
              )}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xl font-semibold">{formatCents(bid.priceCents)}</p>
            <p className="text-xs text-muted-foreground">
              in {formatDeliveryDays(bid.deliveryDays)} · sent {formatTimeAgo(bid.createdAt)}
            </p>
          </div>
        </div>

        {skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {skills.slice(0, 3).map((skill) => (
              <Badge key={skill} variant="outline" className="font-normal">
                {skill}
              </Badge>
            ))}
            {skills.length > 3 && (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                +{skills.length - 3}
              </Badge>
            )}
          </div>
        )}

        {/* Plain text (React escapes it), never rendered as HTML. */}
        <p className="text-sm leading-relaxed whitespace-pre-line">{bid.coverMessage}</p>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={profileUrl}>
              <UserIcon /> View profile
            </Link>
          </Button>
          {isJobOpen && bid.status === 'PENDING' && <HireButton bid={bid} />}
          {bid.contract && (
            <Button asChild size="sm">
              <Link to={`/contracts/${bid.contract.id}`}>
                <FileTextIcon /> View contract
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** The bids on one of the employer's jobs (/jobs/:id/bids). Withdrawn bids are not shown. */
export default function JobBidsPage() {
  const { id = '' } = useParams();
  const { data: job, isLoading: isJobLoading, isError: isJobError } = useGetJobQuery(id);
  const { data: bids, isLoading: areBidsLoading, isError: areBidsError } = useGetJobBidsQuery(id);

  if (isJobLoading || areBidsLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-2/3" />
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  // The API answers 404 when the job doesn't exist or belongs to another employer.
  if (isJobError || areBidsError || !job || !bids) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
        <p className="font-medium">This job doesn’t exist or isn’t yours.</p>
        <Button asChild variant="outline">
          <Link to="/my-jobs">Back to my jobs</Link>
        </Button>
      </div>
    );
  }

  const bidCount = `${bids.length} ${bids.length === 1 ? 'bid' : 'bids'}`;
  const isJobOpen = job.status === 'OPEN';
  // The hired bid first, then the others (newest first, as the API sends them).
  const sortedBids = [...bids].sort(
    (a, b) => Number(b.status === 'ACCEPTED') - Number(a.status === 'ACCEPTED'),
  );

  return (
    <div className="space-y-6">
      <Link
        to={`/jobs/${job.id}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Back to the job
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Bids on “{job.title}”</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Budget {formatCents(job.budgetCents)} · {bidCount}.{' '}
          {job.contract
            ? 'You hired a freelancer for this job.'
            : isJobOpen && 'Hire one freelancer, then fund escrow so the work can start.'}
        </p>
      </div>

      {bids.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <UsersIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No bids yet. Freelancers see your job on Find work while it’s open.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedBids.map((bid) => (
            <JobBidCard key={bid.id} bid={bid} isJobOpen={isJobOpen} />
          ))}
        </div>
      )}
    </div>
  );
}
