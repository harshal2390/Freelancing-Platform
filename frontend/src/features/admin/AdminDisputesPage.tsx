import { GavelIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate, formatDateTime } from '@/features/contracts/contractsApi';
import { formatCents } from '@/features/jobs/jobsApi';
import { cn } from '@/lib/utils';
import { useGetDisputesQuery, type DisputeRow, type DisputeStatus } from './adminApi';

const ROLE_WORD = { EMPLOYER: 'employer', FREELANCER: 'freelancer', ADMIN: 'admin' } as const;

/** One dispute: the job, both sides, who opened it and why, and (resolved) the decision. */
function DisputeCardRow({ dispute }: { dispute: DisputeRow }) {
  const caseUrl = `/admin/disputes/${dispute.id}`;
  const isOpen = dispute.status === 'OPEN';

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Link to={caseUrl} className="font-medium hover:text-primary">
            {dispute.contract.job.title}
          </Link>
          <p className="text-sm text-muted-foreground">
            Employer: {dispute.contract.employer.fullName} · Freelancer:{' '}
            {dispute.contract.freelancer.fullName}
          </p>
          <p className="text-sm text-muted-foreground">
            Opened by {dispute.openedBy.fullName} ({ROLE_WORD[dispute.openedBy.role]}) on{' '}
            {formatDateTime(dispute.createdAt)}
          </p>
          {/* Plain text (React escapes it), never rendered as HTML. */}
          <p className="line-clamp-2 text-sm wrap-anywhere">{dispute.reason}</p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{formatCents(dispute.contract.priceCents)}</span>
            {isOpen ? (
              <Badge className="border-0 bg-destructive/10 text-destructive">Open</Badge>
            ) : (
              <Badge className="border-0 bg-muted text-muted-foreground">
                {dispute.outcome === 'RELEASE' ? 'Released' : 'Refunded'}
              </Badge>
            )}
          </div>
          {!isOpen && dispute.resolvedAt && (
            <p className="text-xs text-muted-foreground">
              Decided {formatDate(dispute.resolvedAt)}
            </p>
          )}
          <Button asChild size="sm" variant={isOpen ? 'default' : 'outline'}>
            <Link to={caseUrl}>{isOpen ? 'Review and decide' : 'View'}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** The dispute queue (spec §3.9, §3.12): open ones, the oldest first. The tab is in the URL. */
export default function AdminDisputesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status: DisputeStatus = searchParams.get('status') === 'RESOLVED' ? 'RESOLVED' : 'OPEN';
  const { data: disputes, isLoading, isFetching, isError, refetch } = useGetDisputesQuery(status);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Disputes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Read both sides and the chat, then release the money to the freelancer or refund the
          employer.
        </p>
      </div>

      <Tabs value={status} onValueChange={(value) => setSearchParams({ status: value })}>
        <TabsList>
          <TabsTrigger value="OPEN">Open</TabsTrigger>
          <TabsTrigger value="RESOLVED">Resolved</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : isError || !disputes ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load the disputes.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : disputes.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <GavelIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {status === 'OPEN'
              ? 'No open disputes. Nothing to decide.'
              : 'No decided disputes yet.'}
          </p>
        </div>
      ) : (
        <div className={cn('space-y-3', isFetching && 'opacity-60')}>
          {disputes.map((dispute) => (
            <DisputeCardRow key={dispute.id} dispute={dispute} />
          ))}
        </div>
      )}
    </div>
  );
}
