import { FileTextIcon, SendIcon, Undo2Icon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCents, formatTimeAgo } from '@/features/jobs/jobsApi';
import type { ApiError } from '@/lib/axios';
import { cn } from '@/lib/utils';
import {
  BID_STATUSES,
  calculatePayoutCents,
  formatDeliveryDays,
  useGetMyBidsQuery,
  useWithdrawBidMutation,
  type BidStatus,
  type MyBid,
} from './bidsApi';

const EMPTY_TEXT: Record<BidStatus, string> = {
  PENDING: 'No pending bids. Find a job you like and send your first bid.',
  ACCEPTED: 'No accepted bids yet. When an employer hires you, the bid moves here.',
  REJECTED: 'Nothing here. When an employer hires someone else, your bid moves here.',
  WITHDRAWN: 'You haven’t withdrawn any bids.',
};

/** Withdraw with a confirm dialog (it can't be undone). Used here and on the job page. */
export function WithdrawBidButton({ bidId }: { bidId: string }) {
  const [withdrawBid, { isLoading }] = useWithdrawBidMutation();

  const onWithdraw = async () => {
    try {
      await withdrawBid(bidId).unwrap();
      toast.success('Bid withdrawn');
    } catch (error) {
      toast.error((error as ApiError).message);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
          <Undo2Icon /> Withdraw
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Withdraw this bid?</AlertDialogTitle>
          <AlertDialogDescription>
            The employer won’t see it any more, and you can’t bid on this job again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep my bid</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={isLoading} onClick={onWithdraw}>
            Withdraw bid
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * One bid: the job, the employer, my price, what I receive, Withdraw when allowed, and the
 * contract once I'm hired.
 */
function MyBidRow({ bid }: { bid: MyBid }) {
  const { job } = bid;
  const employerName = job.employer.employerProfile?.companyName || job.employer.fullName;
  const isJobOpen = job.status === 'OPEN'; // other jobs can't be opened by freelancers

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          {isJobOpen ? (
            <Link to={`/jobs/${job.id}`} className="font-medium hover:text-primary">
              {job.title}
            </Link>
          ) : (
            <p className="font-medium">{job.title}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {employerName} · sent {formatTimeAgo(bid.createdAt)}
          </p>
          {!isJobOpen && bid.status === 'PENDING' && (
            <p className="text-xs text-muted-foreground">This job is no longer open.</p>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{formatCents(bid.priceCents)}</span>
            <Badge className={cn('border-0', BID_STATUSES[bid.status].className)}>
              {BID_STATUSES[bid.status].label}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {formatDeliveryDays(bid.deliveryDays)} · you receive{' '}
            {formatCents(calculatePayoutCents(bid.priceCents))}
          </p>
          {bid.status === 'PENDING' && isJobOpen && <WithdrawBidButton bidId={bid.id} />}
          {bid.contract && (
            <Button asChild size="sm">
              <Link to={`/contracts/${bid.contract.id}`}>
                <FileTextIcon /> Open contract
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** The freelancer's bids, one tab per status. The tab is kept in the URL (?status=). */
export default function MyBidsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status') as BidStatus | null;
  const status: BidStatus = statusParam && statusParam in BID_STATUSES ? statusParam : 'PENDING';
  const { data: bids, isLoading, isFetching, isError, refetch } = useGetMyBidsQuery(status);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My bids</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Bids you sent. A bid can’t be edited, but you can withdraw it while the job is open.
        </p>
      </div>

      <Tabs value={status} onValueChange={(value) => setSearchParams({ status: value })}>
        <TabsList>
          {Object.entries(BID_STATUSES).map(([value, { label }]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : isError || !bids ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load your bids.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : bids.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <SendIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{EMPTY_TEXT[status]}</p>
          {status === 'PENDING' && (
            <Button asChild variant="outline">
              <Link to="/jobs">Find work</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className={cn('space-y-3', isFetching && 'opacity-60')}>
          {bids.map((bid) => (
            <MyBidRow key={bid.id} bid={bid} />
          ))}
        </div>
      )}
    </div>
  );
}
