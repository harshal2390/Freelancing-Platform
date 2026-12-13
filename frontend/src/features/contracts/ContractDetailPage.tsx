import {
  ArrowLeftIcon,
  BadgeCheckIcon,
  CheckIcon,
  CircleAlertIcon,
  HourglassIcon,
  PackageCheckIcon,
  MapPinIcon,
  ShieldCheckIcon,
  UserIcon,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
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
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useGetMeQuery } from '@/features/auth/authApi';
import { formatDeliveryDays } from '@/features/bids/bidsApi';
import { formatCents, JOB_CATEGORIES } from '@/features/jobs/jobsApi';
import ChatPanel from '@/features/messages/ChatPanel';
import type { ApiError } from '@/lib/axios';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';
import FundEscrowCard from './FundEscrowCard';
import {
  CONTRACT_STATUSES,
  formatDate,
  formatDateTime,
  getOtherPartyName,
  isOverdue,
  isPayoutOnHold,
  useApproveContractMutation,
  useDeliverContractMutation,
  useGetContractQuery,
  useRefreshPaymentMutation,
  type Contract,
  type ContractStatus,
} from './contractsApi';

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

/** A small card that says what happens next, with an optional button below. */
function InfoCard({
  icon: Icon,
  title,
  text,
  tone = 'neutral',
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  tone?: 'neutral' | 'success' | 'warning';
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full',
              tone === 'neutral' && 'bg-muted',
              tone === 'success' && 'bg-emerald-500/10 text-emerald-600',
              tone === 'warning' && 'bg-amber-500/10 text-amber-600',
            )}
          >
            <Icon className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">{title}</p>
            <p className="text-sm text-muted-foreground">{text}</p>
          </div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

const MAX_DELIVERY_MESSAGE = 2000;

/**
 * Freelancer, ACTIVE: "Mark as delivered" opens a dialog with an optional note. The backend
 * makes the contract DELIVERED and starts the auto-release clock (D-020).
 */
function DeliverButton({ contract, employerName }: { contract: Contract; employerName: string }) {
  const [deliverContract, { isLoading }] = useDeliverContractMutation();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const length = message.trim().length;
  const tooLong = length > MAX_DELIVERY_MESSAGE;

  const onDeliver = async () => {
    try {
      const updated = await deliverContract({ id: contract.id, message }).unwrap();
      setOpen(false);
      setMessage('');
      const releaseDate = updated.autoReleaseAt ? formatDateTime(updated.autoReleaseAt) : '';
      toast.success(
        `Marked as delivered. ${employerName} can approve now; otherwise the money is released on ${releaseDate}.`,
      );
    } catch (error) {
      toast.error((error as ApiError).message); // e.g. 409: no longer active
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button className="w-full">
          <PackageCheckIcon /> Mark as delivered
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Mark the work as delivered?</AlertDialogTitle>
          <AlertDialogDescription>
            {employerName} can then approve and release the money. If they do nothing, it is
            released automatically after 7 days. You can’t undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="deliveryMessage">Message (optional)</Label>
          <Textarea
            id="deliveryMessage"
            rows={5}
            className="max-h-60 max-w-full wrap-anywhere"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="What did you deliver? Where can the client find it?"
            aria-invalid={tooLong}
          />
          <div className="flex justify-between gap-3 text-xs">
            <span className="text-destructive">
              {tooLong && `Write at most ${MAX_DELIVERY_MESSAGE} characters`}
            </span>
            <span className={cn('text-muted-foreground', tooLong && 'text-destructive')}>
              {length}/{MAX_DELIVERY_MESSAGE}
            </span>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          {/* A plain button: the dialog stays open while saving, and on an error. */}
          <Button onClick={onDeliver} disabled={isLoading || tooLong}>
            {isLoading ? 'Saving…' : 'Mark as delivered'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Employer, DELIVERED: "Approve and release" with a confirm dialog. The backend pays the
 * freelancer at once (D-020); if the transfer fails, the payout is on hold and retried.
 */
function ApproveButton({
  contract,
  freelancerName,
}: {
  contract: Contract;
  freelancerName: string;
}) {
  const [approveContract, { isLoading }] = useApproveContractMutation();
  const payoutCents = contract.priceCents - contract.freelancerFeeCents;

  const onApprove = async () => {
    try {
      const updated = await approveContract(contract.id).unwrap();
      if (updated.status === 'COMPLETED') {
        toast.success(`Payment released: ${formatCents(payoutCents)} sent to ${freelancerName}.`);
      } else {
        toast.warning('Approved. The payout is on hold for now; we retry it automatically.');
      }
    } catch (error) {
      toast.error((error as ApiError).message); // e.g. 409: already approved or released
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button className="w-full">
          <BadgeCheckIcon /> Approve and release
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Approve the work and release the money?</AlertDialogTitle>
          <AlertDialogDescription>
            The money leaves escrow now and can’t be taken back. Only approve if you’re happy with
            the work.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Held in escrow</span>
            <span>{formatCents(contract.priceCents)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Freelancer fee</span>
            <span>−{formatCents(contract.freelancerFeeCents)}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span>{freelancerName} receives</span>
            <span>{formatCents(payoutCents)}</span>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction disabled={isLoading} onClick={onApprove}>
            Approve and release
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** What the freelancer wrote when delivering (plain text, never HTML). */
function DeliveryNoteCard({ contract }: { contract: Contract }) {
  if (!contract.deliveredAt) return null;
  return (
    <Card>
      <CardContent className="space-y-2 pt-6 text-sm">
        <p className="font-medium">Delivery</p>
        <p className="text-muted-foreground">Delivered {formatDateTime(contract.deliveredAt)}</p>
        {contract.deliveryMessage ? (
          <p className="leading-relaxed wrap-anywhere whitespace-pre-line">
            {contract.deliveryMessage}
          </p>
        ) : (
          <p className="text-muted-foreground italic">No message.</p>
        )}
      </CardContent>
    </Card>
  );
}

/** The next step for this person: what they can do now, or what they're waiting for. */
function NextStep({ contract, isEmployer }: { contract: Contract; isEmployer: boolean }) {
  const otherName = getOtherPartyName(contract, isEmployer);
  const due = contract.dueAt ? formatDate(contract.dueAt) : '';

  if (contract.status === 'AWAITING_FUNDING') {
    // Employer: payment step 1, the "Fund escrow" card. The whole flow is in FundEscrowCard.tsx.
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
        text={`The money is safe in escrow. Deliver by ${due}. When you’re done, mark the work as delivered.`}
      >
        <DeliverButton contract={contract} employerName={otherName} />
      </InfoCard>
    );
  }
  if (contract.status === 'DELIVERED') {
    const releaseAt = contract.autoReleaseAt ? formatDateTime(contract.autoReleaseAt) : '';
    if (isPayoutOnHold(contract)) {
      // Neutral wording: the cause can be the freelancer's Stripe account or our balance (D-020).
      return (
        <InfoCard
          icon={CircleAlertIcon}
          tone="warning"
          title="Payout on hold"
          text={
            isEmployer
              ? `The transfer to ${otherName} didn’t go through yet. Nothing to do on your side: we retry automatically.`
              : 'The transfer to your Stripe account didn’t go through yet. We retry automatically. Check your Payouts page in case Stripe needs details from you.'
          }
        >
          {!isEmployer && (
            <Button asChild variant="outline" size="sm" className="w-full">
              <Link to="/payouts">Open Payouts</Link>
            </Button>
          )}
        </InfoCard>
      );
    }
    if (contract.approvedAt) {
      // Approved, the payout is on its way (the check finishes it within a minute).
      return (
        <InfoCard
          icon={HourglassIcon}
          title="Approved: payout on its way"
          text="The money is being sent to the freelancer’s Stripe account. Refresh in a minute."
        />
      );
    }
    return isEmployer ? (
      <InfoCard
        icon={PackageCheckIcon}
        title={`${otherName} delivered the work`}
        text={`Review it, then approve to release the money. If you do nothing, it is released automatically on ${releaseAt}.`}
      >
        <ApproveButton contract={contract} freelancerName={otherName} />
      </InfoCard>
    ) : (
      <InfoCard
        icon={HourglassIcon}
        title="Waiting for approval"
        text={`${otherName} can approve now. If they don’t, the money is released to you automatically on ${releaseAt}.`}
      />
    );
  }
  if (contract.status === 'COMPLETED') {
    const payout = formatCents(contract.priceCents - contract.freelancerFeeCents);
    const paidOn = contract.completedAt ? formatDate(contract.completedAt) : '';
    return (
      <InfoCard
        icon={BadgeCheckIcon}
        tone="success"
        title={`Paid out ${payout} on ${paidOn}`}
        text={
          isEmployer
            ? `The money was released to ${otherName}. This contract is complete.`
            : 'The money is in your Stripe account; Stripe sends it on to your bank.'
        }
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

/**
 * One contract (/contracts/:id), for its employer and its freelancer only.
 * Paying into escrow (who calls whom): see the comment at the top of FundEscrowCard.tsx.
 */
export default function ContractDetailPage() {
  const { id = '' } = useParams();
  const { data: user } = useGetMeQuery();
  // Fetches again by itself when refreshPayment invalidates the 'Contract' tag (payment step 6):
  // that's how the page switches to "Escrow funded" after paying.
  const { data: contract, isLoading, isError } = useGetContractQuery(id);
  const [searchParams, setSearchParams] = useSearchParams();
  const [refreshPayment] = useRefreshPaymentMutation();
  const handledReturn = useRef(false); // React dev mode runs effects twice

  // Payment methods that need another page (e.g. a bank) come back with ?payment=return.
  // Coming back isn't proof of payment: the backend asks Stripe (the same refreshPayment as
  // payment step 5 in FundEscrowCard.tsx).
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
          <ChatPanel contract={contract} isEmployer={isEmployer} />
        </div>

        <div className="space-y-4">
          <NextStep contract={contract} isEmployer={isEmployer} />
          <DeliveryNoteCard contract={contract} />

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
              {contract.deliveredAt && (
                <SummaryRow label="Delivered">{formatDate(contract.deliveredAt)}</SummaryRow>
              )}
              {contract.status === 'DELIVERED' && contract.autoReleaseAt && (
                <SummaryRow label="Auto-release">
                  {formatDateTime(contract.autoReleaseAt)}
                </SummaryRow>
              )}
              {contract.completedAt && (
                <SummaryRow label="Paid out">{formatDate(contract.completedAt)}</SummaryRow>
              )}
            </CardContent>
          </Card>

          <OtherPartyCard contract={contract} isEmployer={isEmployer} />
        </div>
      </div>
    </div>
  );
}
