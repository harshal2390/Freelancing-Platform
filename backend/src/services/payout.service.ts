import { type PaymentStatus, Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { prisma } from '../lib/prisma';
import { stripe } from '../lib/stripe';
import { ApiError } from '../utils/ApiError';
import type { AuthUser } from './auth.service';
import {
  changeContractStatus,
  closeContractCheckout,
  contractView,
  type ContractView,
  markContractCancelled,
} from './contract.service';

/**
 * Money leaving escrow (spec §3.6, §3.8, §3.9; D-020, D-021): a payout to the freelancer, or a
 * full refund to the employer, never both.
 *
 * Claim first, then pay (D-021): every path first wins ONE conditional update in the database,
 * and only the winner calls Stripe (with an idempotency key). Two requests at the same moment
 * update the same row, so Postgres runs them one after the other and the second finds 0 rows.
 * - Payout claims: the employer approves, or the minute check approves a due auto-release
 *   (both set approvedAt), or an admin decides a dispute RELEASE (dispute.service.ts).
 *   Then releaseContractPayment pays.
 * - Refund claims: the freelancer cancels a funded contract, or an admin decides REFUND (both
 *   set the status CANCELLED). Then refundContractPayment refunds.
 * - A cancel or a dispute needs approvedAt empty, so neither can win after a payout claim.
 * runReleaseCheck and runRefundCheck (node-cron, every minute, server.ts) finish whatever was
 * claimed but not done: a refused transfer, a refused or pending refund.
 */

export type ReleaseResult = 'paid' | 'failed' | 'skipped';
export type RefundResult = 'refunded' | 'pending' | 'failed' | 'skipped';

/** A contract whose payout was claimed but isn't paid yet. */
const PAYOUT_CLAIMED = {
  OR: [
    { status: 'DELIVERED', approvedAt: { not: null } },
    { status: 'DISPUTED', dispute: { is: { outcome: 'RELEASE' } } },
  ],
} satisfies Prisma.ContractWhereInput;

/**
 * A definite "no" from Stripe (restricted account, too little balance, ...). Stripe saves that
 * answer with the idempotency key, so the next try needs a new key: we save a FAILED row, which
 * moves the key to the next attempt. A lost connection, 409 (the other path is using the same
 * key right now), 429 or a 5xx may still succeed with the SAME key, so they save nothing:
 * with a new key Stripe could pay twice.
 */
function isFinalStripeRefusal(error: unknown): boolean {
  if (!(error instanceof Stripe.errors.StripeError) || error.statusCode === undefined) return false;
  const status = error.statusCode;
  return status >= 400 && status < 500 && status !== 409 && status !== 429;
}

/**
 * Pays the freelancer of one claimed contract (approved, or a dispute decided RELEASE):
 * price − fee to their Stripe account. Safe to run twice, even at the same moment (E11):
 * - The idempotency key `transfer-<contractId>-<attempt>` makes Stripe return the SAME transfer
 *   to both callers (attempt = how many transfers Stripe refused before).
 * - The conditional update → COMPLETED lets only one caller record it.
 */
export async function releaseContractPayment(contractId: string): Promise<ReleaseResult> {
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, ...PAYOUT_CLAIMED },
    include: {
      freelancer: { select: { freelancerProfile: { select: { stripeAccountId: true } } } },
    },
  });
  if (!contract) return 'skipped'; // not claimed, or already paid

  const amountCents = contract.priceCents - contract.freelancerFeeCents;
  const destination = contract.freelancer.freelancerProfile?.stripeAccountId;
  const saveFailedPayout = () =>
    prisma.payment.create({
      data: { contractId, type: 'TRANSFER', status: 'FAILED', amountCents, stripeId: null },
    });

  if (!destination) {
    console.error(
      `Payout for contract ${contractId} on hold: the freelancer has no Stripe account`,
    );
    await saveFailedPayout();
    return 'failed';
  }

  let transferId: string;
  try {
    const failedBefore = await prisma.payment.count({
      where: { contractId, type: 'TRANSFER', status: 'FAILED' },
    });
    const transfer = await stripe.transfers.create(
      {
        amount: amountCents,
        currency: 'usd',
        destination,
        transfer_group: contractId, // the same group as the escrow charge (D-016)
        metadata: { contractId },
      },
      { idempotencyKey: `transfer-${contractId}-${failedBefore}` },
    );
    transferId = transfer.id;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`Payout for contract ${contractId} failed: ${reason}`);
    if (isFinalStripeRefusal(error)) await saveFailedPayout();
    return 'failed'; // still claimed: the next check tries again
  }

  const recorded = await prisma.$transaction(async (tx) => {
    // DELIVERED (approved) or DISPUTED (decided RELEASE) → COMPLETED.
    const completed = await changeContractStatus(tx, contractId, contract.status, 'COMPLETED', {
      completedAt: new Date(),
    });
    if (!completed) return false;
    await tx.payment.create({
      data: {
        contractId,
        type: 'TRANSFER',
        status: 'SUCCEEDED',
        amountCents,
        stripeId: transferId,
      },
    });
    await tx.job.updateMany({
      where: { id: contract.jobId, status: 'IN_PROGRESS' },
      data: { status: 'COMPLETED' },
    });
    return true;
  });
  if (!recorded) {
    // The other caller recorded this same transfer, unless the contract changed in between.
    const known = await prisma.payment.findUnique({ where: { stripeId: transferId } });
    if (!known) {
      console.error(
        `Transfer ${transferId} was made for contract ${contractId}, which no longer waits for its payout: check it by hand`,
      );
    }
    return 'skipped';
  }
  return 'paid';
}

/**
 * "Approve and release" (employer). Only a DELIVERED contract that isn't approved yet. The
 * approval is the claim (D-021), saved first, so if the transfer fails the check retries it.
 * Returns the contract: COMPLETED, or still DELIVERED with the payout on hold.
 */
export async function approveContract(
  contractId: string,
  employerId: string,
): Promise<ContractView> {
  const contract = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!contract || contract.employerId !== employerId) {
    throw new ApiError(404, 'Contract not found');
  }
  if (contract.status !== 'DELIVERED') {
    throw new ApiError(409, 'Only a delivered contract can be approved');
  }
  if (contract.approvedAt) throw new ApiError(409, 'This contract is already approved');

  // A cancel, a dispute or the auto-release at the same moment changes the row first: 0 rows.
  const { count } = await prisma.contract.updateMany({
    where: { id: contractId, status: 'DELIVERED', approvedAt: null },
    data: { approvedAt: new Date() },
  });
  if (count === 0) throw new ApiError(409, 'This contract just changed. Please refresh the page.');

  await releaseContractPayment(contractId);
  return prisma.contract.findUniqueOrThrow({ where: { id: contractId }, ...contractView });
}

/**
 * The scheduled payout check (every minute, D-005, D-020, D-021). Each contract on its own: one
 * error doesn't stop the others.
 */
export async function runReleaseCheck(
  now: Date = new Date(),
): Promise<Record<ReleaseResult, number>> {
  // 1. Claim the due auto-releases: ONE update marks them approved, so a cancel or a dispute
  //    arriving now is refused. A DISPUTED contract is never picked.
  await prisma.contract.updateMany({
    where: { status: 'DELIVERED', approvedAt: null, autoReleaseAt: { lte: now } },
    data: { approvedAt: now },
  });

  // 2. Pay every claimed payout: approved just now, approved before but refused, or RELEASE.
  const due = await prisma.contract.findMany({ where: PAYOUT_CLAIMED, select: { id: true } });

  const results: Record<ReleaseResult, number> = { paid: 0, failed: 0, skipped: 0 };
  for (const { id } of due) {
    try {
      results[await releaseContractPayment(id)] += 1;
    } catch (error) {
      console.error(`Release check: contract ${id} failed`, error);
      results.failed += 1;
    }
  }
  return results;
}

/** Stripe's refund status → ours. "pending" and "requires_action" are still on their way. */
function toRefundStatus(status: string | null): PaymentStatus {
  if (status === 'succeeded') return 'SUCCEEDED';
  if (status === 'failed' || status === 'canceled') return 'FAILED';
  return 'PENDING';
}

/**
 * Refunds the employer of one CANCELLED contract: the full price, back to their card (spec §3.8,
 * D-021). Refunds use the platform's available balance: when it's too low, Stripe answers
 * "pending" and finishes the refund by itself; the check re-reads it. Safe to run twice:
 * - The idempotency key `refund-<contractId>-<attempt>` makes Stripe return the SAME refund to
 *   both callers (attempt = how many refunds failed before).
 * - Its id (re_...) is unique in payments, so only one caller can save it.
 */
export async function refundContractPayment(contractId: string): Promise<RefundResult> {
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, status: 'CANCELLED' },
    include: { payments: { where: { type: { in: ['CHARGE', 'REFUND'] } } } },
  });
  if (!contract) return 'skipped';
  const charge = contract.payments.find(
    (payment) => payment.type === 'CHARGE' && payment.status === 'SUCCEEDED',
  );
  if (!charge?.stripeId) return 'skipped'; // never funded: nothing to give back
  const refunds = contract.payments.filter((payment) => payment.type === 'REFUND');
  if (refunds.some((refund) => refund.status !== 'FAILED')) return 'skipped'; // done or on its way

  let refund: Stripe.Refund;
  try {
    refund = await stripe.refunds.create(
      { payment_intent: charge.stripeId, metadata: { contractId } },
      { idempotencyKey: `refund-${contractId}-${refunds.length}` },
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`Refund for contract ${contractId} failed: ${reason}`);
    if (isFinalStripeRefusal(error)) {
      await prisma.payment.create({
        data: {
          contractId,
          type: 'REFUND',
          status: 'FAILED',
          amountCents: contract.priceCents,
          stripeId: null,
        },
      });
    }
    return 'failed'; // "Refund on hold": the next check tries again
  }

  const status = toRefundStatus(refund.status);
  try {
    await prisma.payment.create({
      data: { contractId, type: 'REFUND', status, amountCents: refund.amount, stripeId: refund.id },
    });
  } catch (error) {
    // The other caller saved this same refund (same key, so the same re_... id).
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return 'skipped';
    }
    throw error;
  }
  if (status === 'SUCCEEDED') return 'refunded';
  return status === 'PENDING' ? 'pending' : 'failed';
}

/**
 * The scheduled refund check (every minute, right after the payout check, D-021). Each refund
 * and each contract on its own: one error doesn't stop the others.
 */
export async function runRefundCheck(): Promise<Record<RefundResult, number>> {
  const results: Record<RefundResult, number> = { refunded: 0, pending: 0, failed: 0, skipped: 0 };

  // 1. Refunds Stripe is still finishing: ask how they ended. A failed one is retried in step 2.
  const pending = await prisma.payment.findMany({
    where: { type: 'REFUND', status: 'PENDING', stripeId: { not: null } },
    select: { id: true, stripeId: true },
  });
  for (const payment of pending) {
    try {
      const refund = await stripe.refunds.retrieve(payment.stripeId!);
      const status = toRefundStatus(refund.status);
      if (status === 'PENDING') continue;
      await prisma.payment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: { status },
      });
      results[status === 'SUCCEEDED' ? 'refunded' : 'failed'] += 1;
    } catch (error) {
      console.error(`Refund check: refund ${payment.stripeId} failed`, error);
    }
  }

  // 2. Cancelled contracts whose money hasn't started back yet: never tried, or refused.
  const due = await prisma.contract.findMany({
    where: {
      status: 'CANCELLED',
      payments: {
        some: { type: 'CHARGE', status: 'SUCCEEDED' },
        none: { type: 'REFUND', status: { in: ['SUCCEEDED', 'PENDING'] } },
      },
    },
    select: { id: true },
  });
  for (const { id } of due) {
    try {
      results[await refundContractPayment(id)] += 1;
    } catch (error) {
      console.error(`Refund check: contract ${id} failed`, error);
      results.failed += 1;
    }
  }
  return results;
}

/**
 * "Cancel contract" (spec §3.8, D-021).
 * - Before funding: either side. The open payment form is closed first, so it can't be paid.
 * - After funding (ACTIVE or DELIVERED, not approved): only the freelancer, and the employer
 *   gets a full refund. An employer who wants out opens a dispute instead.
 * - Anything else: 409.
 */
export async function cancelContract(contractId: string, user: AuthUser): Promise<ContractView> {
  const contract = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!contract || (contract.employerId !== user.id && contract.freelancerId !== user.id)) {
    throw new ApiError(404, 'Contract not found');
  }
  const changed = new ApiError(409, 'This contract just changed. Please refresh the page.');

  if (contract.status === 'AWAITING_FUNDING') {
    if (contract.checkoutSessionId) await closeContractCheckout(contract.checkoutSessionId);
    // Only if no new payment form was opened in the meantime (the next try closes that one).
    const cancelled = await prisma.$transaction((tx) =>
      markContractCancelled(tx, contract, 'AWAITING_FUNDING', user.id, {
        checkoutSessionId: contract.checkoutSessionId,
      }),
    );
    if (!cancelled) throw changed;
  } else if (contract.status === 'ACTIVE' || contract.status === 'DELIVERED') {
    if (user.id !== contract.freelancerId) {
      throw new ApiError(
        403,
        'Only the freelancer can cancel a funded contract. Open a dispute instead.',
      );
    }
    if (contract.approvedAt) {
      throw new ApiError(409, 'This contract is already approved, so its payment is on its way');
    }
    // The claim: only while still not approved (an approval at this moment wins otherwise).
    const cancelled = await prisma.$transaction((tx) =>
      markContractCancelled(tx, contract, contract.status, user.id, { approvedAt: null }),
    );
    if (!cancelled) throw changed;
    await refundContractPayment(contractId); // if Stripe refuses, the check retries it
  } else {
    throw new ApiError(
      409,
      'Only a contract that is awaiting funding, active or delivered can be cancelled',
    );
  }
  return prisma.contract.findUniqueOrThrow({ where: { id: contractId }, ...contractView });
}

export type PayoutRow = {
  contractId: string;
  jobTitle: string;
  amountCents: number;
  status: 'PAID' | 'ON_HOLD';
  date: Date; // when it was paid, or the latest failed try
};

/** The freelancer's Payouts list: one row per contract with a payout try, newest first. */
export async function listMyPayouts(freelancerId: string): Promise<PayoutRow[]> {
  const contracts = await prisma.contract.findMany({
    where: { freelancerId, payments: { some: { type: 'TRANSFER' } } },
    select: {
      id: true,
      job: { select: { title: true } },
      payments: {
        where: { type: 'TRANSFER' },
        select: { status: true, amountCents: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  const rows = contracts.map((contract): PayoutRow => {
    const paid = contract.payments.find((payment) => payment.status === 'SUCCEEDED');
    const shown = paid ?? contract.payments[0];
    return {
      contractId: contract.id,
      jobTitle: contract.job.title,
      amountCents: shown.amountCents,
      status: paid ? 'PAID' : 'ON_HOLD',
      date: shown.createdAt,
    };
  });
  return rows.sort((a, b) => b.date.getTime() - a.date.getTime());
}
