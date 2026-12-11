import {
  CheckoutElementsProvider,
  PaymentElement,
  useCheckoutElements,
} from '@stripe/react-stripe-js/checkout';
import { loadStripe, type Appearance } from '@stripe/stripe-js';
import {
  ArrowLeftIcon,
  CheckIcon,
  HourglassIcon,
  Loader2Icon,
  LockIcon,
  MapPinIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  UserIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { getInitials } from '@/components/shared';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetMeQuery } from '@/features/auth/authApi';
import { formatDeliveryDays } from '@/features/bids/bidsApi';
import { formatCents, JOB_CATEGORIES } from '@/features/jobs/jobsApi';
import type { ApiError } from '@/lib/axios';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';
import {
  CONTRACT_STATUSES,
  formatDate,
  getOtherPartyName,
  isOverdue,
  useGetContractQuery,
  useRefreshPaymentMutation,
  useStartCheckoutMutation,
  type Contract,
  type ContractStatus,
} from './contractsApi';

const publishableKey: string = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? '';

/**
 * Stripe.js, loaded once, and only with a test key (test mode only, D-004). Importing
 * @stripe/stripe-js also loads Stripe's script on every page: Stripe uses it to spot fraud.
 */
const stripePromise = publishableKey.startsWith('pk_test_') ? loadStripe(publishableKey) : null;

/** Stripe's payment form in our colours: light or dark like the app, emerald accents. */
function getStripeAppearance(theme: string | undefined): Appearance {
  const isDark = theme === 'dark';
  return {
    theme: isDark ? 'night' : 'stripe',
    variables: { colorPrimary: isDark ? '#10b981' : '#059669', borderRadius: '8px' },
  };
}

const TRACKER_STEPS = ['Hired', 'Funded', 'In progress', 'Delivered', 'Released'];

/** How many tracker steps are done for each status. The next step is the current one. */
const STEPS_DONE: Record<ContractStatus, number> = {
  AWAITING_FUNDING: 1,
  ACTIVE: 2,
  DELIVERED: 4,
  COMPLETED: 5,
  CANCELLED: 1,
  DISPUTED: 2,
};

/** The escrow tracker (design.md): Hired → Funded → In progress → Delivered → Released. */
function EscrowTracker({ status }: { status: ContractStatus }) {
  const doneCount = STEPS_DONE[status];
  const isMoving = status === 'AWAITING_FUNDING' || status === 'ACTIVE' || status === 'DELIVERED';
  const isReached = (index: number) => index < doneCount || (isMoving && index === doneCount);

  return (
    <ol className="grid grid-cols-5" aria-label="Escrow progress">
      {TRACKER_STEPS.map((label, index) => {
        const isDone = index < doneCount;
        const isCurrent = isMoving && index === doneCount;
        return (
          <li
            key={label}
            className="flex flex-col items-center gap-2 text-center"
            aria-current={isCurrent ? 'step' : undefined}
          >
            <div className="flex w-full items-center">
              <span
                className={cn(
                  'h-0.5 flex-1',
                  index === 0 && 'invisible',
                  isReached(index) ? 'bg-primary' : 'bg-border',
                )}
              />
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                  isDone && 'border-primary bg-primary text-primary-foreground',
                  isCurrent && 'border-primary bg-primary/10 text-primary',
                  !isDone && !isCurrent && 'border-border bg-background text-muted-foreground',
                )}
              >
                {isDone ? <CheckIcon className="size-4" /> : index + 1}
              </span>
              <span
                className={cn(
                  'h-0.5 flex-1',
                  index === TRACKER_STEPS.length - 1 && 'invisible',
                  isReached(index + 1) ? 'bg-primary' : 'bg-border',
                )}
              />
            </div>
            <span
              className={cn(
                'text-xs',
                isDone || isCurrent ? 'font-medium' : 'text-muted-foreground',
              )}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** One "label ... value" line in the side cards. */
function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}

/**
 * The Stripe payment form (Payment Element). Card details go from Stripe's form straight to
 * Stripe: our app and our backend never see them. After paying we ask our backend to check.
 */
function PaymentForm({
  contractId,
  onProcessing,
}: {
  contractId: string;
  onProcessing: () => void;
}) {
  const checkoutState = useCheckoutElements();
  const [refreshPayment] = useRefreshPaymentMutation();
  const [isPaying, setIsPaying] = useState(false);

  if (checkoutState.type === 'loading') {
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (checkoutState.type === 'error') {
    return <p className="text-sm text-destructive">{checkoutState.error.message}</p>;
  }
  const { checkout } = checkoutState;

  const pay = async () => {
    setIsPaying(true);
    // Only payment methods that need another page (e.g. a bank) leave our site.
    const result = await checkout.confirm({ redirect: 'if_required' });
    if (result.type === 'error') {
      toast.error(result.error.message); // e.g. a declined card: the form stays, try another
      setIsPaying(false);
      return;
    }
    try {
      const contract = await refreshPayment(contractId).unwrap();
      if (contract.status === 'AWAITING_FUNDING') {
        toast.info('Your payment is processing. The contract starts when Stripe confirms it.');
        onProcessing();
      } else {
        toast.success('Escrow funded. The work can start.');
      }
    } catch (error) {
      // The webhook still funds the contract: reloading the page shows it.
      toast.error((error as ApiError).message);
    }
    setIsPaying(false);
  };

  return (
    <div className="space-y-4">
      <PaymentElement />
      <Button className="w-full" onClick={pay} disabled={!checkout.canConfirm || isPaying}>
        <LockIcon /> {isPaying ? 'Paying…' : `Pay ${checkout.total.total.amount}`}
      </Button>
    </div>
  );
}

/** Employer, before funding: the price, then "Fund escrow" opens Stripe's payment form. */
function FundEscrowCard({ contract }: { contract: Contract }) {
  const [startCheckout, { isLoading }] = useStartCheckoutMutation();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const { resolvedTheme } = useTheme();
  const checkoutOptions = useMemo(
    () => ({
      clientSecret: clientSecret ?? '',
      elementsOptions: { appearance: getStripeAppearance(resolvedTheme) },
    }),
    [clientSecret, resolvedTheme],
  );

  const openPaymentForm = async () => {
    try {
      setClientSecret(await startCheckout(contract.id).unwrap());
    } catch (error) {
      toast.error((error as ApiError).message); // 409 "already paid" also refetches the page
    }
  };

  return (
    <Card className="border-primary/40">
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShieldCheckIcon className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Fund escrow to start the work</p>
            <p className="text-sm text-muted-foreground">
              You pay {formatCents(contract.priceCents)} now. We hold it until you approve the work,
              then the freelancer gets paid.
            </p>
          </div>
        </div>

        {!stripePromise ? (
          <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
            Payments aren’t set up yet: add a Stripe test publishable key
            (VITE_STRIPE_PUBLISHABLE_KEY=pk_test_…) to frontend/.env.local and restart the app.
          </p>
        ) : clientSecret ? (
          <CheckoutElementsProvider stripe={stripePromise} options={checkoutOptions}>
            <PaymentForm contractId={contract.id} onProcessing={() => setClientSecret(null)} />
          </CheckoutElementsProvider>
        ) : (
          <Button className="w-full" onClick={openPaymentForm} disabled={isLoading}>
            <LockIcon /> {isLoading ? 'Opening payment…' : 'Fund escrow'}
          </Button>
        )}

        <p className="text-xs text-muted-foreground">
          Test mode: no real money moves. Use card 4242 4242 4242 4242, any future date and any CVC.
        </p>
      </CardContent>
    </Card>
  );
}

/** A small card that says what happens next. */
function InfoCard({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 pt-6">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
          <Icon className="size-5" />
        </div>
        <div className="space-y-1">
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
      </CardContent>
    </Card>
  );
}

/** The next step for this person (role/status actions; delivery comes in Slice 7). */
function NextStep({ contract, isEmployer }: { contract: Contract; isEmployer: boolean }) {
  const otherName = getOtherPartyName(contract, isEmployer);
  const due = contract.dueAt ? formatDate(contract.dueAt) : '';

  if (contract.status === 'AWAITING_FUNDING') {
    return isEmployer ? (
      <FundEscrowCard contract={contract} />
    ) : (
      <InfoCard
        icon={HourglassIcon}
        title="Waiting for the employer to fund escrow"
        text="Don’t start yet. Once the money is in escrow, the contract becomes active and your delivery time starts."
      />
    );
  }
  if (contract.status === 'ACTIVE') {
    return isEmployer ? (
      <InfoCard
        icon={ShieldCheckIcon}
        title="Escrow funded"
        text={`We hold your payment safely. ${otherName} delivers by ${due}; you’ll review the work here.`}
      />
    ) : (
      <InfoCard
        icon={ShieldCheckIcon}
        title="Escrow funded: start the work"
        text={`The money is safe in escrow. Deliver by ${due}. Delivering work arrives in a later update.`}
      />
    );
  }
  return null;
}

/** The other side of the contract: name, company or location, and (employer) their profile. */
function OtherPartyCard({ contract, isEmployer }: { contract: Contract; isEmployer: boolean }) {
  const person = isEmployer ? contract.freelancer : contract.employer;
  const companyName = isEmployer ? null : contract.employer.employerProfile?.companyName;
  const location = isEmployer
    ? contract.freelancer.freelancerProfile?.location
    : contract.employer.employerProfile?.location;

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <p className="text-sm text-muted-foreground">{isEmployer ? 'Freelancer' : 'Client'}</p>
        <div className="flex items-center gap-3">
          <Avatar className="size-11">
            {person.avatarUrl && (
              <AvatarImage src={getCloudinaryThumbnail(person.avatarUrl, 88, 88)} alt="" />
            )}
            <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
              {getInitials(person.fullName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-medium">{companyName || person.fullName}</p>
            {companyName && (
              <p className="truncate text-sm text-muted-foreground">{person.fullName}</p>
            )}
            {location && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPinIcon className="size-3" /> {location}
              </p>
            )}
          </div>
        </div>
        {isEmployer && (
          <Button asChild variant="outline" size="sm" className="w-full">
            <Link to={`/freelancers/${person.id}`}>
              <UserIcon /> View profile
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** One contract (/contracts/:id), for its employer and its freelancer only. */
export default function ContractDetailPage() {
  const { id = '' } = useParams();
  const { data: user } = useGetMeQuery();
  const { data: contract, isLoading, isError } = useGetContractQuery(id);
  const [searchParams, setSearchParams] = useSearchParams();
  const [refreshPayment] = useRefreshPaymentMutation();
  const handledReturn = useRef(false); // React dev mode runs effects twice

  // Payment methods that need another page (e.g. a bank) come back with ?payment=return.
  // Coming back isn't proof of payment: the backend asks Stripe.
  const paymentParam = searchParams.get('payment');
  useEffect(() => {
    if (paymentParam !== 'return' || handledReturn.current) return;
    handledReturn.current = true;
    setSearchParams({}, { replace: true });
    refreshPayment(id)
      .unwrap()
      .then((updated) => {
        if (updated.status === 'AWAITING_FUNDING') {
          toast.info(
            'Payment not confirmed yet. Bank payments can take a few days; if it failed, try again.',
          );
        } else {
          toast.success('Escrow funded. The work can start.');
        }
      })
      .catch((error: ApiError) => toast.error(error.message));
  }, [paymentParam]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  // The API answers 404 when the contract doesn't exist or isn't yours.
  if (isError || !contract || !user) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
        <p className="font-medium">This contract doesn’t exist or isn’t yours.</p>
        <Button asChild variant="outline">
          <Link to="/contracts">Back to contracts</Link>
        </Button>
      </div>
    );
  }

  const isEmployer = contract.employerId === user.id;
  const status = CONTRACT_STATUSES[contract.status];
  const otherName = getOtherPartyName(contract, isEmployer);
  const payoutCents = contract.priceCents - contract.freelancerFeeCents;
  const feePercent = Math.round((contract.freelancerFeeCents * 100) / contract.priceCents);

  return (
    <div className="space-y-6">
      <Link
        to="/contracts"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Contracts
      </Link>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{JOB_CATEGORIES[contract.job.category].label}</Badge>
          <Badge className={cn('border-0', status.className)}>{status.label}</Badge>
          {isOverdue(contract) && <Badge variant="destructive">Overdue</Badge>}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{contract.job.title}</h1>
        <p className="text-sm text-muted-foreground">
          {isEmployer ? 'Freelancer' : 'Client'}: {otherName} · hired{' '}
          {formatDate(contract.createdAt)}
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <EscrowTracker status={contract.status} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <div className="space-y-2">
            <h2 className="font-medium">Job description</h2>
            {/* Plain text (React escapes it), never rendered as HTML. */}
            <p className="leading-relaxed whitespace-pre-line text-muted-foreground">
              {contract.job.description}
            </p>
          </div>
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            <MessageSquareIcon className="size-6" />
            <p>Chat with {otherName} arrives in the next update.</p>
          </div>
        </div>

        <div className="space-y-4">
          <NextStep contract={contract} isEmployer={isEmployer} />

          <Card>
            <CardContent className="space-y-3 pt-6 text-sm">
              <p className="font-medium">Payment</p>
              <SummaryRow label={isEmployer ? 'You pay into escrow' : 'Price'}>
                {formatCents(contract.priceCents)}
              </SummaryRow>
              <SummaryRow label={`${isEmployer ? 'Freelancer' : 'Platform'} fee (${feePercent}%)`}>
                −{formatCents(contract.freelancerFeeCents)}
              </SummaryRow>
              <div className="border-t pt-3 font-medium">
                <SummaryRow label={isEmployer ? 'Freelancer receives' : 'You receive'}>
                  {formatCents(payoutCents)}
                </SummaryRow>
              </div>
              <p className="text-xs text-muted-foreground">
                Only the freelancer pays a fee, from the price. The employer pays no fee.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 pt-6 text-sm">
              <p className="font-medium">Dates</p>
              <SummaryRow label="Hired">{formatDate(contract.createdAt)}</SummaryRow>
              <SummaryRow label="Funded">
                {contract.fundedAt ? formatDate(contract.fundedAt) : 'Not yet'}
              </SummaryRow>
              <SummaryRow label="Due">
                {contract.dueAt ? (
                  <span className="inline-flex items-center gap-2">
                    {isOverdue(contract) && <Badge variant="destructive">Overdue</Badge>}
                    {formatDate(contract.dueAt)}
                  </span>
                ) : (
                  `${formatDeliveryDays(contract.deliveryDays)} after funding`
                )}
              </SummaryRow>
            </CardContent>
          </Card>

          <OtherPartyCard contract={contract} isEmployer={isEmployer} />
        </div>
      </div>
    </div>
  );
}
