import Stripe from 'stripe';
import { prisma } from '../lib/prisma';
import { stripe } from '../lib/stripe';
import { ApiError } from '../utils/ApiError';
import { changeContractStatus, contractView, type ContractView } from './contract.service';

/**
 * Payouts (spec §3.6, D-020): money leaves escrow ONCE, when the employer approves or when the
 * auto-release time passes. Who calls what:
 * 1. approveContract (POST /api/contracts/:id/approve) saves approvedAt, then calls 2 at once.
 * 2. releaseContractPayment pays one DELIVERED contract: Stripe transfer first, then one DB
 *    transaction (DELIVERED → COMPLETED + the TRANSFER payment + the job COMPLETED).
 * 3. runReleaseCheck (node-cron, every minute, started in server.ts) calls 2 for every contract
 *    that is due: auto-release time passed, or approved but its payout failed before.
 */

export type ReleaseResult = 'paid' | 'failed' | 'skipped';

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
 * Pays the freelancer of one DELIVERED contract: price − fee to their Stripe account. Safe to
 * run twice, even at the same moment (E11):
 * - The idempotency key `transfer-<contractId>-<attempt>` makes Stripe return the SAME transfer
 *   to both callers (attempt = how many transfers Stripe refused before).
 * - The conditional update DELIVERED → COMPLETED lets only one caller record it.
 */
export async function releaseContractPayment(contractId: string): Promise<ReleaseResult> {
  const contract = await prisma.contract.findUnique({
    where: { id: contractId },
    include: {
      freelancer: { select: { freelancerProfile: { select: { stripeAccountId: true } } } },
    },
  });
  if (!contract || contract.status !== 'DELIVERED') return 'skipped'; // paid, disputed, ...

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
    return 'failed'; // still DELIVERED: the next check tries again
  }

  const recorded = await prisma.$transaction(async (tx) => {
    const completed = await changeContractStatus(tx, contractId, 'DELIVERED', 'COMPLETED', {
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
        `Transfer ${transferId} was made for contract ${contractId}, which is no longer delivered: check it by hand`,
      );
    }
    return 'skipped';
  }
  return 'paid';
}

/**
 * "Approve and release" (employer). Only a DELIVERED contract that isn't approved yet. The
 * approval is saved first, so if the transfer fails the check retries without waiting for the
 * auto-release time. Returns the contract: COMPLETED, or still DELIVERED with the payout on hold.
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
  if (contract.approvedAt) throw new ApiError(409, 'You already approved this contract');

  const { count } = await prisma.contract.updateMany({
    where: { id: contractId, status: 'DELIVERED', approvedAt: null },
    data: { approvedAt: new Date() },
  });
  if (count === 0) throw new ApiError(409, 'Only a delivered contract can be approved');

  await releaseContractPayment(contractId);
  return prisma.contract.findUniqueOrThrow({ where: { id: contractId }, ...contractView });
}

/**
 * The scheduled check (every minute, D-005, D-020). Pays every DELIVERED contract whose
 * auto-release time has passed, or that was approved but whose payout failed. A DISPUTED
 * contract is never picked. Each contract on its own: one error doesn't stop the others.
 */
export async function runReleaseCheck(
  now: Date = new Date(),
): Promise<Record<ReleaseResult, number>> {
  const due = await prisma.contract.findMany({
    where: {
      status: 'DELIVERED',
      OR: [{ autoReleaseAt: { lte: now } }, { approvedAt: { not: null } }],
    },
    select: { id: true },
  });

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
