import { ArrowLeftIcon, GavelIcon, MessageSquareIcon, Undo2Icon, WalletIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { CONTRACT_STATUSES, formatDate, formatDateTime } from '@/features/contracts/contractsApi';
import { formatCents } from '@/features/jobs/jobsApi';
import { formatMessageTime, useGetMessagesQuery } from '@/features/messages/messagesApi';
import type { ApiError } from '@/lib/axios';
import { cn } from '@/lib/utils';
import {
  PAYMENT_STATUS_LABEL,
  PAYMENT_TYPE_LABEL,
  useDecideDisputeMutation,
  useGetDisputeQuery,
  type DisputeCase,
  type DisputeOutcome,
} from './adminApi';

const MAX_NOTE = 1000;

/** One "label ... value" line. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right wrap-anywhere">{children}</span>
    </div>
  );
}

/**
 * The decision (spec §3.9): release or refund, an optional note, then a confirm dialog.
 * POST /api/admin/disputes/:id/decide. A second decision (even by another admin at the same
 * moment) gets 409, and the page fetches the case again.
 */
function DecisionPanel({ dispute }: { dispute: DisputeCase }) {
  const [decideDispute, { isLoading }] = useDecideDisputeMutation();
  const [outcome, setOutcome] = useState<DisputeOutcome | ''>('');
  const [note, setNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { contract } = dispute;
  const payoutCents = contract.priceCents - contract.freelancerFeeCents;
  const noteLength = note.trim().length;
  const isNoteTooLong = noteLength > MAX_NOTE;

  const onConfirm = async () => {
    if (!outcome) return;
    try {
      const decided = await decideDispute({ id: dispute.id, outcome, note }).unwrap();
      const moneyOut = decided.contract.payments.at(-1);
      if (moneyOut?.status === 'FAILED') {
        toast.warning('Decided. The money is on hold for now; it is retried automatically.');
      } else {
        toast.success(
          outcome === 'RELEASE'
            ? `Decided: ${formatCents(payoutCents)} released to ${contract.freelancer.fullName}.`
            : `Decided: ${formatCents(contract.priceCents)} refunded to ${contract.employer.fullName}.`,
        );
      }
    } catch (error) {
      toast.error((error as ApiError).message); // e.g. 409: another admin decided first
    }
    setConfirmOpen(false);
  };

  const options = [
    {
      value: 'RELEASE' as const,
      title: `Release to ${contract.freelancer.fullName}`,
      text: `${formatCents(payoutCents)} (the price minus the ${formatCents(contract.freelancerFeeCents)} fee). The contract is completed.`,
      icon: WalletIcon,
    },
    {
      value: 'REFUND' as const,
      title: `Refund ${contract.employer.fullName}`,
      text: `The full ${formatCents(contract.priceCents)} back to their card. The contract is cancelled.`,
      icon: Undo2Icon,
    },
  ];

  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle>Decide</CardTitle>
        <CardDescription>Once decided, the money moves and it can’t be undone.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <RadioGroup
          value={outcome}
          onValueChange={(value) => setOutcome(value as DisputeOutcome)}
          className="gap-3"
          aria-label="Decision"
        >
          {options.map(({ value, title, text, icon: Icon }) => (
            <Label
              key={value}
              htmlFor={`outcome-${value}`}
              className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5"
            >
              <RadioGroupItem id={`outcome-${value}`} value={value} className="mt-0.5" />
              <span className="space-y-1">
                <span className="flex items-center gap-2 font-medium">
                  <Icon className="size-4 text-primary" /> {title}
                </span>
                <span className="block text-xs font-normal text-muted-foreground">{text}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>

        <div className="space-y-2">
          <Label htmlFor="adminNote">Note to both sides (optional)</Label>
          <Textarea
            id="adminNote"
            rows={4}
            className="max-h-48 max-w-full wrap-anywhere"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Why you decided this way."
            aria-invalid={isNoteTooLong}
          />
          <div className="flex justify-between gap-3 text-xs">
            <span className="text-destructive">
              {isNoteTooLong && `Write at most ${MAX_NOTE} characters`}
            </span>
            <span className={cn('text-muted-foreground', isNoteTooLong && 'text-destructive')}>
              {noteLength}/{MAX_NOTE}
            </span>
          </div>
        </div>

        <Button
          className="w-full"
          disabled={!outcome || isNoteTooLong}
          onClick={() => setConfirmOpen(true)}
        >
          <GavelIcon /> Decide
        </Button>

        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {outcome === 'RELEASE'
                  ? `Release ${formatCents(payoutCents)} to ${contract.freelancer.fullName}?`
                  : `Refund ${formatCents(contract.priceCents)} to ${contract.employer.fullName}?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                The money leaves escrow now. Both sides see your decision
                {noteLength ? ' and your note' : ''}. You can’t undo this.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Back</AlertDialogCancel>
              {/* A plain button: the dialog stays open while saving. */}
              <Button onClick={onConfirm} disabled={isLoading}>
                {isLoading ? 'Deciding…' : 'Yes, decide'}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

/** A decided dispute: the outcome, by whom, the note, and where the money is now. */
function DecisionCard({ dispute }: { dispute: DisputeCase }) {
  const moneyOut = dispute.contract.payments.findLast((payment) => payment.type !== 'CHARGE');
  const isRelease = dispute.outcome === 'RELEASE';
  const moneyText = !moneyOut
    ? 'In progress: the minute check finishes it.'
    : moneyOut.status === 'SUCCEEDED'
      ? `${isRelease ? 'Paid out' : 'Refunded'} ${formatCents(moneyOut.amountCents)}.`
      : moneyOut.status === 'PENDING'
        ? 'Refund pending: Stripe finishes it by itself.'
        : 'On hold: Stripe refused the last try. It is retried automatically.';

  return (
    <Card>
      <CardContent className="space-y-2 pt-6 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <GavelIcon className="size-4" /> Decided:{' '}
          {isRelease ? 'released to the freelancer' : 'refunded to the employer'}
        </p>
        <p className="text-muted-foreground">
          By {dispute.resolvedBy?.fullName ?? 'an admin'}
          {dispute.resolvedAt ? ` on ${formatDateTime(dispute.resolvedAt)}` : ''}
        </p>
        {dispute.adminNote && (
          <p className="leading-relaxed wrap-anywhere whitespace-pre-line">{dispute.adminNote}</p>
        )}
        <p className="border-t pt-2">{moneyText}</p>
      </CardContent>
    </Card>
  );
}

/**
 * The contract's chat, read-only (spec §3.10, D-021): GET /api/messages lets an admin read it
 * only while the contract is DISPUTED. No sending, no "read" marks, no live updates.
 */
function DisputeChat({ dispute }: { dispute: DisputeCase }) {
  const { contract } = dispute;
  const isDisputed = contract.status === 'DISPUTED';
  const {
    data: messages,
    isLoading,
    isError,
  } = useGetMessagesQuery(contract.id, {
    skip: !isDisputed,
  });
  const nameOf = (senderId: string) =>
    senderId === contract.employer.id
      ? `${contract.employer.fullName} (employer)`
      : `${contract.freelancer.fullName} (freelancer)`;

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>Chat</CardTitle>
        <CardDescription>Read-only. Refresh the page to see new messages.</CardDescription>
      </CardHeader>
      <CardContent>
        <div
          role="log"
          aria-label="The contract's chat"
          className="max-h-96 space-y-3 overflow-y-auto"
        >
          {!isDisputed ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              The chat is visible only while the contract is disputed.
            </p>
          ) : isLoading ? (
            <Skeleton className="h-24 w-full rounded-xl" />
          ) : isError || !messages ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              We couldn’t load the chat.
            </p>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
              <MessageSquareIcon className="size-6" />
              No messages were sent.
            </div>
          ) : (
            messages.map((message) => {
              const isEmployer = message.senderId === contract.employer.id;
              return (
                <div
                  key={message.id}
                  className={cn('flex flex-col gap-1', isEmployer ? 'items-start' : 'items-end')}
                >
                  <span className="px-1 text-xs text-muted-foreground">
                    {nameOf(message.senderId)} · {formatMessageTime(message.createdAt)}
                  </span>
                  {/* Plain text (React escapes it), never rendered as HTML. */}
                  <p
                    className={cn(
                      'max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap wrap-break-word',
                      isEmployer ? 'rounded-bl-sm bg-muted' : 'rounded-br-sm bg-primary/10',
                    )}
                  >
                    {message.text}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** One dispute case (/admin/disputes/:id): everything to decide, then the decision. */
export default function AdminDisputePage() {
  const { id = '' } = useParams();
  const { data: dispute, isLoading, isError } = useGetDisputeQuery(id);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (isError || !dispute) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
        <p className="font-medium">This dispute doesn’t exist.</p>
        <Button asChild variant="outline">
          <Link to="/admin/disputes">Back to disputes</Link>
        </Button>
      </div>
    );
  }

  const { contract } = dispute;
  const status = CONTRACT_STATUSES[contract.status];
  const stripeAccount = contract.freelancer.freelancerProfile?.stripeAccountId;

  return (
    <div className="space-y-6">
      <Link
        to="/admin/disputes"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Disputes
      </Link>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={cn('border-0', status.className)}>{status.label}</Badge>
          <Badge variant="outline">
            {dispute.status === 'OPEN' ? 'Dispute open' : 'Dispute decided'}
          </Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{contract.job.title}</h1>
        <p className="text-sm text-muted-foreground">
          Employer: {contract.employer.fullName} · Freelancer: {contract.freelancer.fullName} ·{' '}
          {formatCents(contract.priceCents)} in escrow
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-2 pt-6 text-sm">
              <p className="font-medium">The dispute</p>
              <p className="text-muted-foreground">
                Opened by {dispute.openedBy.fullName} (
                {dispute.openedBy.role === 'EMPLOYER' ? 'employer' : 'freelancer'}) on{' '}
                {formatDateTime(dispute.createdAt)}
              </p>
              <p className="leading-relaxed wrap-anywhere whitespace-pre-line">{dispute.reason}</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 pt-6 text-sm">
              <p className="font-medium">Delivery</p>
              {contract.deliveredAt ? (
                <>
                  <p className="text-muted-foreground">
                    Delivered {formatDateTime(contract.deliveredAt)}
                  </p>
                  {contract.deliveryMessage ? (
                    <p className="leading-relaxed wrap-anywhere whitespace-pre-line">
                      {contract.deliveryMessage}
                    </p>
                  ) : (
                    <p className="text-muted-foreground italic">No message.</p>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">Not marked as delivered.</p>
              )}
            </CardContent>
          </Card>

          <DisputeChat dispute={dispute} />

          <div className="space-y-2">
            <h2 className="font-medium">Job description</h2>
            <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
              {contract.job.description}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {dispute.status === 'OPEN' ? (
            <DecisionPanel dispute={dispute} />
          ) : (
            <DecisionCard dispute={dispute} />
          )}

          <Card>
            <CardContent className="space-y-3 pt-6 text-sm">
              <p className="font-medium">Contract</p>
              <Row label="Price (in escrow)">{formatCents(contract.priceCents)}</Row>
              <Row label="Freelancer fee">−{formatCents(contract.freelancerFeeCents)}</Row>
              <Row label="Freelancer would get">
                {formatCents(contract.priceCents - contract.freelancerFeeCents)}
              </Row>
              <Row label="Hired">{formatDate(contract.createdAt)}</Row>
              <Row label="Funded">{contract.fundedAt ? formatDate(contract.fundedAt) : '–'}</Row>
              <Row label="Due">{contract.dueAt ? formatDate(contract.dueAt) : '–'}</Row>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 pt-6 text-sm">
              <p className="font-medium">Parties</p>
              <Row label="Employer">
                {contract.employer.fullName}
                <span className="block text-xs text-muted-foreground">
                  {contract.employer.email}
                </span>
              </Row>
              <Row label="Freelancer">
                {contract.freelancer.fullName}
                <span className="block text-xs text-muted-foreground">
                  {contract.freelancer.email}
                </span>
              </Row>
              <Row label="Stripe account">
                <span className="font-mono text-xs">{stripeAccount ?? 'Not connected'}</span>
                {stripeAccount && (
                  <span className="block text-xs text-muted-foreground">
                    {contract.freelancer.freelancerProfile?.payoutsReady
                      ? 'Payouts ready'
                      : 'Payouts not ready'}
                  </span>
                )}
              </Row>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 pt-6 text-sm">
              <p className="font-medium">Payments</p>
              {contract.payments.length === 0 && (
                <p className="text-muted-foreground">No payments.</p>
              )}
              {contract.payments.map((payment) => (
                <div key={payment.id} className="space-y-1 border-t pt-3 first-of-type:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <span>{PAYMENT_TYPE_LABEL[payment.type]}</span>
                    <span className="font-medium">{formatCents(payment.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <Badge
                      className={cn('border-0', PAYMENT_STATUS_LABEL[payment.status].className)}
                    >
                      {PAYMENT_STATUS_LABEL[payment.status].label}
                    </Badge>
                    <span>{formatDateTime(payment.createdAt)}</span>
                  </div>
                  <p className="font-mono text-xs break-all text-muted-foreground">
                    {payment.stripeId ?? 'No Stripe id (refused try)'}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
