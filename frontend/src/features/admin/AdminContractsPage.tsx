import { ChevronLeftIcon, ChevronRightIcon, FileTextIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CONTRACT_STATUSES,
  formatDate,
  type ContractStatus,
} from '@/features/contracts/contractsApi';
import { formatCents } from '@/features/jobs/jobsApi';
import { cn } from '@/lib/utils';
import {
  PAYMENT_STATUS_LABEL,
  PAYMENT_TYPE_LABEL,
  useGetAdminContractsQuery,
  type AdminContract,
} from './adminApi';

const ALL_STATUSES = 'ALL';

/** Every money movement of one contract, with Stripe's id, oldest first. */
function PaymentsList({ contract }: { contract: AdminContract }) {
  if (contract.payments.length === 0) {
    return <span className="text-xs text-muted-foreground">No payments</span>;
  }
  return (
    <ul className="space-y-1.5">
      {contract.payments.map((payment) => (
        <li key={payment.id} className="text-xs">
          <span className="flex flex-wrap items-center gap-1.5">
            {PAYMENT_TYPE_LABEL[payment.type]} {formatCents(payment.amountCents)}
            <Badge
              className={cn(
                'h-4 border-0 px-1.5 text-[10px]',
                PAYMENT_STATUS_LABEL[payment.status].className,
              )}
            >
              {PAYMENT_STATUS_LABEL[payment.status].label}
            </Badge>
          </span>
          <span className="block font-mono break-all text-muted-foreground">
            {payment.stripeId ?? 'refused try, no Stripe id'}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Every contract (spec §3.12), filtered by status, 20 per page, with its payments. */
export default function AdminContractsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status') as ContractStatus | null;
  const status = statusParam && statusParam in CONTRACT_STATUSES ? statusParam : undefined;
  const page = Number(searchParams.get('page')) || 1;
  const { data, isLoading, isFetching, isError, refetch } = useGetAdminContractsQuery({
    status,
    page,
  });

  const goTo = (changes: { status?: string; page?: number }) => {
    const next = new URLSearchParams();
    const newStatus = 'status' in changes ? changes.status : status;
    if (newStatus) next.set('status', newStatus);
    if (changes.page && changes.page > 1) next.set('page', String(changes.page));
    setSearchParams(next);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Contracts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every contract with its money: the escrow payment, payouts and refunds, with Stripe ids.
        </p>
      </div>

      <Select
        value={status ?? ALL_STATUSES}
        onValueChange={(value) => goTo({ status: value === ALL_STATUSES ? undefined : value })}
      >
        <SelectTrigger className="sm:w-56" aria-label="Status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_STATUSES}>All statuses</SelectItem>
          {Object.entries(CONTRACT_STATUSES).map(([value, { label }]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : isError || !data ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load the contracts.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : data.contracts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <FileTextIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">No contracts with this status.</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {data.total} {data.total === 1 ? 'contract' : 'contracts'}
          </p>
          <div
            className={cn('overflow-x-auto rounded-xl border bg-card', isFetching && 'opacity-60')}
          >
            <table className="w-full min-w-3xl text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Contract</th>
                  <th className="px-4 py-3 font-medium">Employer → Freelancer</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Payments</th>
                </tr>
              </thead>
              <tbody className="divide-y align-top">
                {data.contracts.map((contract) => {
                  const contractStatus = CONTRACT_STATUSES[contract.status];
                  return (
                    <tr key={contract.id}>
                      <td className="max-w-56 px-4 py-3">
                        <p className="font-medium">{contract.job.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Hired {formatDate(contract.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{contract.employer.fullName}</p>
                        <p className="text-xs text-muted-foreground">{contract.employer.email}</p>
                        <p className="mt-1">{contract.freelancer.fullName}</p>
                        <p className="text-xs text-muted-foreground">{contract.freelancer.email}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium">{formatCents(contract.priceCents)}</p>
                        <p className="text-xs text-muted-foreground">
                          fee {formatCents(contract.freelancerFeeCents)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={cn('border-0', contractStatus.className)}>
                          {contractStatus.label}
                        </Badge>
                        {contract.dispute && (
                          <Link
                            to={`/admin/disputes/${contract.dispute.id}`}
                            className="mt-1 block text-xs text-primary hover:underline"
                          >
                            {contract.dispute.status === 'OPEN'
                              ? 'Open dispute'
                              : `Dispute: ${contract.dispute.outcome === 'RELEASE' ? 'released' : 'refunded'}`}
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <PaymentsList contract={contract} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => goTo({ page: page - 1 })}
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
                onClick={() => goTo({ page: page + 1 })}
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
