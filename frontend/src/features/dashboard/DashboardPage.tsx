import {
  AlertTriangleIcon,
  BriefcaseIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleIcon,
  FileTextIcon,
  InboxIcon,
  LockIcon,
  MessageSquareIcon,
  PackageCheckIcon,
  SendIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import AdminOverviewPage from '@/features/admin/AdminOverviewPage';
import { useGetMeQuery, type UserRole } from '@/features/auth/authApi';
import {
  formatDate,
  formatDateTime,
  useGetDashboardQuery,
  type DashboardAttention,
  type DashboardSummary,
} from '@/features/contracts/contractsApi';
import { formatCents } from '@/features/jobs/jobsApi';

/**
 * The dashboard (freelancers and employers; admins get AdminOverviewPage).
 * Who calls whom: this page → useGetDashboardQuery → GET /api/contracts/dashboard, which counts
 * everything for the logged-in user. Any change to contracts, bids, jobs, payouts, chats or the
 * profile refetches it (RTK Query tags), so the numbers stay fresh without F5.
 */

type PartyRole = Exclude<UserRole, 'ADMIN'>;

interface Stat {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  to: string;
}

function getStats(role: PartyRole, { stats }: DashboardSummary): Stat[] {
  if (role === 'FREELANCER') {
    return [
      {
        label: 'Active contracts',
        value: String(stats.activeContracts),
        hint: 'Funded work in progress',
        icon: FileTextIcon,
        to: '/contracts?status=ACTIVE',
      },
      {
        label: 'Pending bids',
        value: String(stats.pendingBids),
        hint: 'Waiting for a reply',
        icon: SendIcon,
        to: '/my-bids',
      },
      {
        label: 'In escrow for you',
        value: formatCents(stats.inEscrowCents),
        hint: 'Secured, not yet released',
        icon: LockIcon,
        to: '/contracts?status=ACTIVE',
      },
      {
        label: 'Total earned',
        value: formatCents(stats.earnedCents),
        hint: 'Paid out to your Stripe account',
        icon: TrendingUpIcon,
        to: '/payouts',
      },
    ];
  }
  return [
    {
      label: 'Open jobs',
      value: String(stats.openJobs),
      hint: 'Accepting bids',
      icon: BriefcaseIcon,
      to: '/my-jobs',
    },
    {
      label: 'New bids',
      value: String(stats.pendingBids),
      hint: 'Waiting on your open jobs',
      icon: UsersIcon,
      to: '/my-jobs',
    },
    {
      label: 'Active contracts',
      value: String(stats.activeContracts),
      hint: 'Funded work in progress',
      icon: FileTextIcon,
      to: '/contracts?status=ACTIVE',
    },
    {
      label: 'In escrow',
      value: formatCents(stats.inEscrowCents),
      hint: 'Held until the work is approved',
      icon: WalletIcon,
      to: '/contracts?status=ACTIVE',
    },
  ];
}

interface Step {
  key: string;
  label: string;
  to: string;
}

// Each step is ticked from real data (the backend's checklist), and links to where you do it.
const STEPS: Record<PartyRole, Step[]> = {
  FREELANCER: [
    { key: 'profile', label: 'Complete your profile (bio, skills, location)', to: '/profile' },
    { key: 'stripe', label: 'Connect Stripe to get paid', to: '/payouts' },
    { key: 'bid', label: 'Place your first bid', to: '/jobs' },
    { key: 'payout', label: 'Get your first payout', to: '/contracts' },
  ],
  EMPLOYER: [
    { key: 'postJob', label: 'Post your first job', to: '/jobs/new' },
    { key: 'hire', label: 'Hire a freelancer from the bids', to: '/my-jobs' },
    { key: 'fund', label: 'Fund the contract into escrow', to: '/contracts' },
    { key: 'approve', label: 'Approve a delivery and release the money', to: '/contracts' },
  ],
};

/** What one "Needs your attention" row says, for this kind. */
function describeAttention(item: DashboardAttention): {
  icon: LucideIcon;
  action: string;
  detail: string;
  urgent?: boolean;
} {
  const amount = formatCents(item.amountCents);
  switch (item.kind) {
    case 'FUND':
      return {
        icon: WalletIcon,
        action: 'Fund escrow',
        detail: `${amount} · the work starts once it's funded`,
      };
    case 'DELIVER': {
      const overdue = !!item.date && new Date(item.date) < new Date();
      return {
        icon: PackageCheckIcon,
        action: overdue ? 'Overdue: deliver the work' : 'Deliver the work',
        detail: item.date
          ? `Due ${formatDate(item.date)} · you receive ${amount}`
          : `You receive ${amount}`,
        urgent: overdue,
      };
    }
    case 'REVIEW':
      return {
        icon: PackageCheckIcon,
        action: 'Review the delivery',
        detail: item.date ? `Released automatically on ${formatDateTime(item.date)}` : amount,
      };
    case 'DISPUTED':
      return {
        icon: AlertTriangleIcon,
        action: 'Dispute open',
        detail: `${amount} stays in escrow until an admin decides`,
        urgent: true,
      };
    case 'PAYOUT_ON_HOLD':
      return {
        icon: AlertTriangleIcon,
        action: 'Payout on hold',
        detail: `${amount} · we retry every minute`,
        urgent: true,
      };
  }
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function StatCards({ role, dashboard }: { role: PartyRole; dashboard?: DashboardSummary }) {
  if (!dashboard) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-32 rounded-xl" />
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {getStats(role, dashboard).map(({ label, value, hint, icon: Icon, to }) => (
        <Link
          key={label}
          to={to}
          className="rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Card className="h-full transition-colors hover:bg-muted/40">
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
        </Link>
      ))}
    </div>
  );
}

function GettingStarted({ role, dashboard }: { role: PartyRole; dashboard?: DashboardSummary }) {
  const steps = STEPS[role];
  const isDone = (key: string) => !!dashboard?.checklist[key];
  const doneCount = steps.filter((step) => isDone(step.key)).length;

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Getting started</CardTitle>
        <CardDescription>
          {doneCount === steps.length
            ? 'All set. You know the whole flow.'
            : `${doneCount} of ${steps.length} steps complete`}
        </CardDescription>
        <div className="mt-2 h-1.5 rounded-full bg-muted">
          <div
            className="h-1.5 rounded-full bg-primary transition-all"
            style={{ width: `${(doneCount / steps.length) * 100}%` }}
          />
        </div>
      </CardHeader>
      <CardContent>
        {!dashboard ? (
          <div className="space-y-3">
            {steps.map((step) => (
              <Skeleton key={step.key} className="h-5" />
            ))}
          </div>
        ) : (
          <ul className="space-y-1">
            {steps.map(({ key, label, to }) =>
              isDone(key) ? (
                <li key={key} className="flex items-center gap-3 px-2 py-1.5 text-sm">
                  <CheckCircle2Icon className="size-5 shrink-0 text-primary" />
                  <span className="text-muted-foreground line-through">{label}</span>
                </li>
              ) : (
                <li key={key}>
                  <Link
                    to={to}
                    className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <CircleIcon className="size-5 shrink-0 text-muted-foreground/50" />
                    <span>{label}</span>
                    <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" />
                  </Link>
                </li>
              ),
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function NeedsAttention({ role, dashboard }: { role: PartyRole; dashboard?: DashboardSummary }) {
  const unread = dashboard?.unreadMessages ?? 0;
  const isEmpty = !!dashboard && dashboard.attention.length === 0 && unread === 0;

  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle>Needs your attention</CardTitle>
        <CardDescription>
          Contracts waiting for you, soonest first, and unread messages.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!dashboard ? (
          <div className="space-y-3">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : isEmpty ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <InboxIcon className="size-6 text-muted-foreground" />
            </span>
            <p className="mt-4 font-medium">You're all caught up</p>
            <p className="mt-1 max-w-xs text-sm text-muted-foreground">
              {role === 'EMPLOYER'
                ? 'Contracts to fund, deliveries to review and disputes will show up here.'
                : 'Work to deliver, payouts on hold and disputes will show up here.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {unread > 0 && (
              <li>
                <Link
                  to="/messages"
                  className="flex items-center gap-3 rounded-md px-2 py-3 hover:bg-muted"
                >
                  <MessageSquareIcon className="size-5 shrink-0 text-primary" />
                  <span className="text-sm font-medium">
                    {unread} unread {unread === 1 ? 'message' : 'messages'}
                  </span>
                  <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" />
                </Link>
              </li>
            )}
            {dashboard.attention.map((item) => {
              const { icon: Icon, action, detail, urgent } = describeAttention(item);
              return (
                <li key={item.contractId}>
                  <Link
                    to={`/contracts/${item.contractId}`}
                    className="flex items-center gap-3 rounded-md px-2 py-3 hover:bg-muted"
                  >
                    <Icon
                      className={`size-5 shrink-0 ${urgent ? 'text-destructive' : 'text-primary'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium">
                        {action}
                        {urgent && (
                          <Badge variant="destructive" className="font-normal">
                            Urgent
                          </Badge>
                        )}
                      </p>
                      {/* Plain text: React escapes it, so a job title can't inject HTML. */}
                      <p className="truncate text-sm text-muted-foreground">{item.jobTitle}</p>
                      <p className="text-xs text-muted-foreground">{detail}</p>
                    </div>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const { data: user } = useGetMeQuery();
  const isAdmin = user?.role === 'ADMIN';
  // Admins have their own overview, so they never call the dashboard endpoint (it's 403 for them).
  const { data: dashboard, isError } = useGetDashboardQuery(undefined, { skip: !user || isAdmin });
  if (!user) return null;
  if (isAdmin) return <AdminOverviewPage />; // real numbers (Slice 8)
  const role = user.role as PartyRole;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {getGreeting()}, {user.fullName.split(' ')[0]} 👋
        </h1>
        <p className="mt-1 text-muted-foreground">Here's what's happening with your work.</p>
      </div>

      {isError ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Couldn't load your dashboard. Refresh the page to try again.
          </CardContent>
        </Card>
      ) : (
        <>
          <StatCards role={role} dashboard={dashboard} />
          <div className="grid gap-4 lg:grid-cols-5">
            <GettingStarted role={role} dashboard={dashboard} />
            <NeedsAttention role={role} dashboard={dashboard} />
          </div>
        </>
      )}
    </div>
  );
}
