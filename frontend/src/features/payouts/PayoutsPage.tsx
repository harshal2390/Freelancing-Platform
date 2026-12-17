import {
  CircleCheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  LandmarkIcon,
  RefreshCwIcon,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetMeQuery } from '@/features/auth/authApi';
import { formatDate } from '@/features/contracts/contractsApi';
import { formatCents } from '@/features/jobs/jobsApi';
import type { ApiError } from '@/lib/axios';
import { cn, isStripeTestMode } from '@/lib/utils';
import {
  useGetMyPayoutsQuery,
  useRefreshPayoutsStatusMutation,
  useStartStripeOnboardingMutation,
} from './payoutsApi';

type PayoutsStatus = 'NOT_CONNECTED' | 'NOT_FINISHED' | 'READY';

const STATUS_TEXT: Record<
  PayoutsStatus,
  { badge: string; badgeClass: string; title: string; text: string; icon: LucideIcon }
> = {
  NOT_CONNECTED: {
    badge: 'Not connected',
    badgeClass: 'bg-muted text-muted-foreground',
    title: 'Connect Stripe to get paid',
    text: 'You need this before you can bid. Stripe collects your identity and bank details on its own pages; we never see them.',
    icon: LandmarkIcon,
  },
  NOT_FINISHED: {
    badge: 'Setup not finished',
    badgeClass: 'bg-amber-500/10 text-amber-600',
    title: 'Stripe needs a few more details',
    text: 'Continue where you left off. If you just finished, Stripe may still be checking your details: try “Check again” in a minute.',
    icon: ClockIcon,
  },
  READY: {
    badge: 'Payouts ready',
    badgeClass: 'bg-emerald-600 text-white',
    title: 'You can get paid',
    text: 'When an employer approves your work, the price minus the 10% fee goes to your Stripe account, and Stripe sends it to your bank.',
    icon: CircleCheckIcon,
  },
};

/** The payouts list (D-020): one row per contract, Paid or On hold. */
function PayoutList() {
  const { data: payouts, isLoading, isError, refetch } = useGetMyPayoutsQuery();

  if (isLoading) return <Skeleton className="h-32 w-full rounded-xl" />;
  if (isError || !payouts) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border p-6 text-center text-sm">
        <p>We couldn’t load your payouts.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (payouts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Your payouts will be listed here once you finish your first contract.
      </div>
    );
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <h2 className="mb-2 font-medium">Your payouts</h2>
        <ul className="divide-y">
          {payouts.map((payout) => (
            <li key={payout.contractId} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <Link
                  to={`/contracts/${payout.contractId}`}
                  className="block truncate text-sm font-medium hover:text-primary"
                >
                  {payout.jobTitle}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {payout.status === 'PAID' ? 'Paid' : 'Last try'} {formatDate(payout.date)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-semibold">{formatCents(payout.amountCents)}</span>
                <Badge
                  className={cn(
                    'border-0',
                    payout.status === 'PAID'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500/10 text-amber-600',
                  )}
                >
                  {payout.status === 'PAID' ? 'Paid' : 'On hold'}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Freelancer: connect Stripe (Express-style onboarding) and see if payouts are ready. */
export default function PayoutsPage() {
  const { data: user } = useGetMeQuery();
  const [searchParams, setSearchParams] = useSearchParams();
  const [startOnboarding, onboarding] = useStartStripeOnboardingMutation();
  const [refreshStatus, refresh] = useRefreshPayoutsStatusMutation();
  const handledReturn = useRef(false); // React dev mode runs effects twice

  const profile = user?.freelancerProfile;
  const status: PayoutsStatus = !profile?.stripeAccountId
    ? 'NOT_CONNECTED'
    : profile.payoutsReady
      ? 'READY'
      : 'NOT_FINISHED';

  const checkAgain = async () => {
    try {
      const updated = await refreshStatus().unwrap();
      if (updated.freelancerProfile?.payoutsReady) toast.success('Payouts are ready');
      else toast.info('Stripe still needs some details, or is still checking them.');
    } catch (error) {
      toast.error((error as ApiError).message);
    }
  };

  // Stripe sends the browser back here: ?stripe=return (left or finished) or ?stripe=refresh (link expired).
  const stripeParam = searchParams.get('stripe');
  useEffect(() => {
    if (!stripeParam || handledReturn.current) return;
    handledReturn.current = true;
    setSearchParams({}, { replace: true });
    if (stripeParam === 'return') void checkAgain(); // coming back isn't proof: ask Stripe
    if (stripeParam === 'refresh') toast.info('That setup link expired. Click “Continue setup”.');
  }, [stripeParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const goToStripe = async () => {
    try {
      window.location.assign(await startOnboarding().unwrap()); // leaves our site
    } catch (error) {
      toast.error((error as ApiError).message);
    }
  };

  if (!user) return null; // ProtectedRoute loads the user first

  const { badge, badgeClass, title, text, icon: Icon } = STATUS_TEXT[status];
  const isLeaving = onboarding.isLoading || onboarding.isSuccess;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Payouts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Money from finished contracts is sent to your Stripe account.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-5 pt-6">
          <div className="flex items-start gap-4">
            <div
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-full',
                status === 'READY' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-muted',
              )}
            >
              <Icon className="size-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{title}</p>
                <Badge className={cn('border-0', badgeClass)}>{badge}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          </div>

          {status !== 'READY' && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={goToStripe} disabled={isLeaving}>
                <ExternalLinkIcon />
                {isLeaving
                  ? 'Opening Stripe…'
                  : status === 'NOT_CONNECTED'
                    ? 'Connect Stripe'
                    : 'Continue setup'}
              </Button>
              {status === 'NOT_FINISHED' && (
                <Button variant="outline" onClick={checkAgain} disabled={refresh.isLoading}>
                  <RefreshCwIcon className={cn(refresh.isLoading && 'animate-spin')} /> Check again
                </Button>
              )}
            </div>
          )}

          {/* Only while the platform runs on Stripe test keys (D-022). */}
          {isStripeTestMode && (
            <p className="border-t pt-4 text-xs text-muted-foreground">
              Test environment: use Stripe’s test values on its onboarding pages.
            </p>
          )}
        </CardContent>
      </Card>

      <PayoutList />
    </div>
  );
}
