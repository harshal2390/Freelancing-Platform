import {
  BanIcon,
  CoinsIcon,
  FileTextIcon,
  GavelIcon,
  LockIcon,
  Undo2Icon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetMeQuery } from '@/features/auth/authApi';
import { CONTRACT_STATUSES, type ContractStatus } from '@/features/contracts/contractsApi';
import { formatCents } from '@/features/jobs/jobsApi';
import { cn } from '@/lib/utils';
import { useGetAdminOverviewQuery } from './adminApi';

/** One number with a label and a hint, like the other dashboards. */
function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  to,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  to?: string;
}) {
  const card = (
    <Card className={cn('h-full', to && 'transition-colors hover:border-primary/50')}>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardDescription>{label}</CardDescription>
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
  return to ? <Link to={to}>{card}</Link> : card;
}

const STATUS_ORDER: ContractStatus[] = [
  'AWAITING_FUNDING',
  'ACTIVE',
  'DELIVERED',
  'DISPUTED',
  'COMPLETED',
  'CANCELLED',
];

/**
 * The admin's dashboard (/dashboard for admins, spec §3.12): users, contracts, open disputes
 * and the money, straight from GET /api/admin/overview.
 */
export default function AdminOverviewPage() {
  const { data: user } = useGetMeQuery();
  const { data: overview, isLoading, isError, refetch } = useGetAdminOverviewQuery();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-32 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }
  if (isError || !overview) {
    return (
      <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
        <p>We couldn’t load the overview.</p>
        <Button variant="outline" className="mt-3" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const { users, contracts, money, openDisputes } = overview;
  const count = (status: ContractStatus) => contracts[status] ?? 0;
  const activeWork = count('ACTIVE') + count('DELIVERED') + count('DISPUTED');

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Overview{user ? `, ${user.fullName.split(' ')[0]}` : ''}
        </h1>
        <p className="mt-1 text-muted-foreground">The whole platform at a glance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Held in escrow"
          value={formatCents(money.heldInEscrowCents)}
          hint="On the platform’s Stripe balance"
          icon={LockIcon}
        />
        <StatCard
          label="Open disputes"
          value={String(openDisputes)}
          hint={openDisputes ? 'Need a decision' : 'Nothing to decide'}
          icon={GavelIcon}
          to="/admin/disputes"
        />
        <StatCard
          label="Work in progress"
          value={String(activeWork)}
          hint="Active, delivered or disputed"
          icon={FileTextIcon}
          to="/admin/contracts"
        />
        <StatCard
          label="Users"
          value={String(users.freelancers + users.employers)}
          hint={`${users.freelancers} freelancers · ${users.employers} employers`}
          icon={UsersIcon}
          to="/admin/users"
        />
        <StatCard
          label="Paid out"
          value={formatCents(money.paidOutCents)}
          hint="To freelancers’ Stripe accounts"
          icon={WalletIcon}
        />
        <StatCard
          label="Refunded"
          value={formatCents(money.refundedCents)}
          hint={
            money.refundsPendingCents
              ? `+ ${formatCents(money.refundsPendingCents)} on its way`
              : 'Back to employers’ cards'
          }
          icon={Undo2Icon}
        />
        <StatCard
          label="Fees earned"
          value={formatCents(money.feesEarnedCents)}
          hint="From completed contracts"
          icon={CoinsIcon}
        />
        <StatCard
          label="Suspended users"
          value={String(users.suspended)}
          hint="Can’t log in"
          icon={BanIcon}
          to="/admin/users"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Contracts by status</CardTitle>
            <CardDescription>Open one to see its contracts and payments.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {STATUS_ORDER.map((status) => (
                <li key={status}>
                  <Link
                    to={`/admin/contracts?status=${status}`}
                    className="flex items-center justify-between py-2 text-sm hover:text-primary"
                  >
                    <Badge className={cn('border-0', CONTRACT_STATUSES[status].className)}>
                      {CONTRACT_STATUSES[status].label}
                    </Badge>
                    <span className="font-medium tabular-nums">{count(status)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Dispute queue</CardTitle>
            <CardDescription>
              Release or refund: the only money actions an admin has.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <GavelIcon className="size-6 text-muted-foreground" />
            </span>
            <p className="font-medium">
              {openDisputes === 0
                ? 'No open disputes'
                : `${openDisputes} ${openDisputes === 1 ? 'dispute waits' : 'disputes wait'} for a decision`}
            </p>
            <Button asChild variant={openDisputes ? 'default' : 'outline'}>
              <Link to="/admin/disputes">Open the queue</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
