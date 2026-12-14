import { FileTextIcon, WalletIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useGetMeQuery } from '@/features/auth/authApi';
import { formatCents } from '@/features/jobs/jobsApi';
import { cn } from '@/lib/utils';
import {
  CONTRACT_STATUSES,
  formatDate,
  getOtherPartyName,
  getRefundState,
  isOverdue,
  isPayoutOnHold,
  useGetMyContractsQuery,
  type Contract,
  type ContractStatus,
} from './contractsApi';

/** The tabs (D-016). */
const TABS: ContractStatus[] = ['AWAITING_FUNDING', 'ACTIVE', 'COMPLETED', 'CANCELLED'];

/**
 * The Active tab also shows delivered work that waits for approval (D-020), and disputed work
 * that waits for an admin (D-021): the money is still in escrow for all three.
 */
const TAB_QUERY: Partial<Record<ContractStatus, string>> = { ACTIVE: 'ACTIVE,DELIVERED,DISPUTED' };

/** The small line under the price: what's happening with the money, or the next date. */
function getRowNote(contract: Contract): string | null {
  const refund = getRefundState(contract);
  if (contract.status === 'COMPLETED' && contract.completedAt) {
    return `Paid out ${formatDate(contract.completedAt)}`;
  }
  if (isPayoutOnHold(contract)) return 'Payout on hold';
  if (contract.status === 'DISPUTED') {
    return contract.dispute?.status === 'RESOLVED'
      ? 'Decided: payout on its way'
      : 'Dispute open: an admin decides';
  }
  if (refund === 'REFUNDED') return 'Refunded to the employer';
  if (refund === 'ON_ITS_WAY') return 'Refund on its way';
  if (refund === 'ON_HOLD') return 'Refund on hold';
  if (contract.status === 'CANCELLED' && contract.cancelledAt) {
    return `Cancelled ${formatDate(contract.cancelledAt)}`;
  }
  if (contract.status === 'DELIVERED' && contract.autoReleaseAt) {
    return `Auto-release ${formatDate(contract.autoReleaseAt)}`;
  }
  return contract.dueAt ? `Due ${formatDate(contract.dueAt)}` : null;
}

function RowNote({ contract }: { contract: Contract }) {
  const text = getRowNote(contract);
  return text && <p className="text-xs text-muted-foreground">{text}</p>;
}

const EMPTY_TEXT: Partial<Record<ContractStatus, string>> = {
  AWAITING_FUNDING:
    'Nothing waiting for funding. A contract starts here when a freelancer is hired.',
  ACTIVE: 'No active contracts. A contract becomes active once its escrow is funded.',
  COMPLETED: 'No completed contracts yet.',
  CANCELLED: 'No cancelled contracts.',
};

/** One contract: the job, the other side, the price, the status and the next step. */
function ContractRow({ contract, isEmployer }: { contract: Contract; isEmployer: boolean }) {
  const status = CONTRACT_STATUSES[contract.status];
  const contractUrl = `/contracts/${contract.id}`;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Link to={contractUrl} className="font-medium hover:text-primary">
            {contract.job.title}
          </Link>
          <p className="text-sm text-muted-foreground">
            {isEmployer ? 'Freelancer' : 'Client'}: {getOtherPartyName(contract, isEmployer)} ·
            hired {formatDate(contract.createdAt)}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{formatCents(contract.priceCents)}</span>
            <Badge className={cn('border-0', status.className)}>{status.label}</Badge>
            {isOverdue(contract) && <Badge variant="destructive">Overdue</Badge>}
          </div>
          {contract.status === 'AWAITING_FUNDING' ? (
            isEmployer ? (
              <Button asChild size="sm">
                <Link to={contractUrl}>
                  <WalletIcon /> Fund now
                </Link>
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">Waiting for the employer to fund</p>
            )
          ) : (
            <RowNote contract={contract} />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** My contracts (employer or freelancer), one tab per status. The tab is kept in the URL. */
export default function ContractListPage() {
  const { data: user } = useGetMeQuery();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status') as ContractStatus | null;
  const status = statusParam && TABS.includes(statusParam) ? statusParam : 'AWAITING_FUNDING';
  const {
    data: contracts,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetMyContractsQuery(TAB_QUERY[status] ?? status);

  const isEmployer = user?.role === 'EMPLOYER';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Contracts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isEmployer
            ? 'Freelancers you hired. Fund escrow so the work can start.'
            : 'Jobs you were hired for. Start work once the escrow is funded.'}
        </p>
      </div>

      <Tabs value={status} onValueChange={(value) => setSearchParams({ status: value })}>
        <TabsList>
          {TABS.map((tab) => (
            <TabsTrigger key={tab} value={tab}>
              {CONTRACT_STATUSES[tab].label}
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
      ) : isError || !contracts ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load your contracts.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : contracts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <FileTextIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{EMPTY_TEXT[status]}</p>
        </div>
      ) : (
        <div className={cn('space-y-3', isFetching && 'opacity-60')}>
          {contracts.map((contract) => (
            <ContractRow key={contract.id} contract={contract} isEmployer={isEmployer} />
          ))}
        </div>
      )}
    </div>
  );
}
