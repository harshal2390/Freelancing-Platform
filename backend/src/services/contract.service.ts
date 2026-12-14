import { type ContractStatus, Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { stripe } from '../lib/stripe';
import { ApiError } from '../utils/ApiError';
import type { ContractsQuery, DeliverInput, HireInput } from '../validators/contract.validator';
import type { AuthUser } from './auth.service';
import { isProfileComplete } from './bid.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** A fixed label on our Checkout Sessions, for Stripe's reports (Stripe asks for one). */
const CHECKOUT_INTEGRATION_ID = 'freelancehub_escrow_kqzvmhta';

/** The job and both sides' public details: never an email or anything about Stripe. */
const withJobAndParties = {
  job: { select: { id: true, title: true, description: true, category: true, imageUrl: true } },
  employer: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      employerProfile: { select: { companyName: true, location: true } },
    },
  },
  freelancer: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      freelancerProfile: { select: { location: true } },
    },
  },
} satisfies Prisma.ContractInclude;

/** What the API sends for a contract. The Checkout Session id stays in the backend. */
export const contractView = {
  omit: { checkoutSessionId: true },
  include: {
    ...withJobAndParties,
    // The latest try to move the money out (D-020, D-021): a payout to the freelancer, or a
    // refund to the employer. Never both: only one of them can claim the contract.
    // A FAILED payout = "Payout on hold"; a FAILED refund = "Refund on hold".
    payments: {
      where: { type: { in: ['TRANSFER', 'REFUND'] } },
      select: { type: true, status: true, amountCents: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 1,
    },
    // The dispute, if any: both sides see it on the contract page (spec §3.9).
    dispute: {
      select: {
        id: true,
        openedById: true,
        reason: true,
        status: true,
        outcome: true,
        adminNote: true,
        createdAt: true,
        resolvedAt: true,
      },
    },
  },
} satisfies Prisma.ContractDefaultArgs;

export type ContractView = Prisma.ContractGetPayload<typeof contractView>;

/**
 * Every allowed contract status change (spec §3.5, D-020, D-021). Anything else is refused (409).
 * COMPLETED and CANCELLED are final.
 */
const ALLOWED_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  AWAITING_FUNDING: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['DELIVERED', 'CANCELLED', 'DISPUTED'],
  DELIVERED: ['COMPLETED', 'CANCELLED', 'DISPUTED'],
  DISPUTED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

/**
 * The ONE way a contract's status changes. It checks the table above, then updates only if the
 * status is still `from` (a conditional update), so of two requests at the same moment only one
 * wins. Returns false when the contract wasn't `from` any more (someone else changed it first).
 * `onlyIf` adds conditions to that update, e.g. `{ approvedAt: null }`: a cancel or a dispute
 * only wins while the contract isn't approved (claim first, then pay: D-021).
 */
export async function changeContractStatus(
  tx: Prisma.TransactionClient,
  contractId: string,
  from: ContractStatus,
  to: ContractStatus,
  data: Omit<Prisma.ContractUncheckedUpdateManyInput, 'status'> = {}, // "unchecked": ids too
  onlyIf: Prisma.ContractWhereInput = {},
): Promise<boolean> {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new ApiError(409, `A contract can't go from ${from} to ${to}`);
  }
  const { count } = await tx.contract.updateMany({
    where: { ...onlyIf, id: contractId, status: from },
    data: { ...data, status: to },
  });
  return count > 0;
}

/**
 * The ONE way a contract becomes CANCELLED (spec §3.8, D-021): the status, when and who (a party,
 * or the admin who refunded), and its job, in the caller's transaction. Returns false when the
 * contract changed first. The refund, if any, comes after (payout.service.ts).
 */
export async function markContractCancelled(
  tx: Prisma.TransactionClient,
  contract: { id: string; jobId: string },
  from: ContractStatus,
  cancelledById: string,
  onlyIf: Prisma.ContractWhereInput = {},
): Promise<boolean> {
  const cancelled = await changeContractStatus(
    tx,
    contract.id,
    from,
    'CANCELLED',
    { cancelledAt: new Date(), cancelledById },
    onlyIf,
  );
  if (cancelled) {
    await tx.job.updateMany({
      where: { id: contract.jobId, status: 'IN_PROGRESS' },
      data: { status: 'CANCELLED' },
    });
  }
  return cancelled;
}

/** The freelancer's fee in cents, rounded to the nearest cent (spec §3.7). 60000 → 6000. */
export function calculateFreelancerFeeCents(
  priceCents: number,
  feePercent: number = env.platformFeePercent,
): number {
  return Math.round((priceCents * feePercent) / 100);
}

/**
 * Hire = accept one bid on your job (spec §3.4, D-016). ONE transaction with conditional
 * updates, so two hires (or a hire and a withdraw) at the same moment can't both win:
 * 1. job OPEN → IN_PROGRESS (this also locks the job row: a second hire waits, then finds 0 rows)
 * 2. the chosen bid PENDING → ACCEPTED
 * 3. the other pending bids → REJECTED ("not selected")
 * 4. the contract, AWAITING_FUNDING, with a copy of the deal and the fee
 * If an update changes 0 rows we throw 409, and everything above is rolled back.
 */
export async function hireFreelancer(
  employerId: string,
  { bidId }: HireInput,
): Promise<ContractView> {
  const bid = await prisma.bid.findUnique({
    where: { id: bidId },
    include: { job: { select: { employerId: true } } },
  });
  // A bid on someone else's job gives 404 too, so we don't reveal that it exists.
  if (!bid || bid.job.employerId !== employerId) throw new ApiError(404, 'Bid not found');
  if (bid.status !== 'PENDING') throw new ApiError(409, 'Only a pending bid can be accepted');

  try {
    return await prisma.$transaction(async (tx) => {
      const job = await tx.job.updateMany({
        where: { id: bid.jobId, status: 'OPEN' },
        data: { status: 'IN_PROGRESS' },
      });
      if (job.count === 0) throw new ApiError(409, 'This job is no longer open for hiring');

      const accepted = await tx.bid.updateMany({
        where: { id: bid.id, status: 'PENDING' },
        data: { status: 'ACCEPTED' },
      });
      if (accepted.count === 0) throw new ApiError(409, 'This bid is no longer pending');

      await tx.bid.updateMany({
        where: { jobId: bid.jobId, status: 'PENDING' },
        data: { status: 'REJECTED' },
      });

      return tx.contract.create({
        data: {
          jobId: bid.jobId,
          bidId: bid.id,
          employerId,
          freelancerId: bid.freelancerId,
          priceCents: bid.priceCents,
          freelancerFeeCents: calculateFreelancerFeeCents(bid.priceCents),
          deliveryDays: bid.deliveryDays,
        },
        ...contractView,
      });
    });
  } catch (error) {
    // Last guard: the unique job (or bid) on contracts refuses a second contract.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(409, 'This job already has a contract');
    }
    throw error;
  }
}

/** "Contracts": my own contracts, newest first, optionally one status (tab). */
export async function listMyContracts(
  user: AuthUser,
  { status }: ContractsQuery,
): Promise<ContractView[]> {
  const mine = user.role === 'EMPLOYER' ? { employerId: user.id } : { freelancerId: user.id };
  return prisma.contract.findMany({
    where: { ...mine, status: status && { in: status } },
    ...contractView,
    orderBy: { createdAt: 'desc' },
  });
}

/** One contract, only for its employer and its freelancer. Anyone else gets 404. */
export async function getContractForParty(
  contractId: string,
  user: AuthUser,
): Promise<ContractView> {
  const contract = await prisma.contract.findUnique({ where: { id: contractId }, ...contractView });
  if (!contract || (contract.employerId !== user.id && contract.freelancerId !== user.id)) {
    throw new ApiError(404, 'Contract not found');
  }
  return contract;
}

/**
 * "Fund escrow" (employer). Returns the client secret of a Stripe Checkout Session, which the
 * Payment Element on the contract page uses (D-016). The price comes from our DB, never from
 * the browser. There's only one payable session at a time, so the employer can't pay twice.
 */
export async function startContractCheckout(
  contractId: string,
  employerId: string,
): Promise<{ clientSecret: string }> {
  const contract = await prisma.contract.findUnique({
    where: { id: contractId },
    include: { job: { select: { title: true } }, employer: { select: { email: true } } },
  });
  if (!contract || contract.employerId !== employerId) {
    throw new ApiError(404, 'Contract not found');
  }
  if (contract.status !== 'AWAITING_FUNDING') {
    throw new ApiError(409, 'Only a contract that is awaiting funding can be paid');
  }

  if (contract.checkoutSessionId) {
    const previous = await stripe.checkout.sessions.retrieve(contract.checkoutSessionId, {
      expand: ['payment_intent'],
    });
    // Still open (for example after a declined card): keep using it.
    if (previous.status === 'open' && previous.client_secret) {
      return { clientSecret: previous.client_secret };
    }
    if (previous.status === 'complete') {
      if (previous.payment_status === 'paid') {
        // Paid, but neither the page nor the webhook told us yet: fund it now.
        await prisma.$transaction((tx) => fundContractFromSession(tx, previous));
        throw new ApiError(409, 'This contract is already paid');
      }
      const intent = previous.payment_intent;
      if (intent && typeof intent !== 'string' && intent.status === 'processing') {
        throw new ApiError(409, 'Your payment is still processing. Please check back later.');
      }
    }
    // Expired, or its payment failed: make a new session below.
  }

  const session = await stripe.checkout.sessions.create(
    {
      ui_mode: 'elements',
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: contract.priceCents,
            product_data: { name: `Escrow: ${contract.job.title}` },
          },
        },
      ],
      customer_email: contract.employer.email, // Stripe needs a payer email; it only goes to Stripe
      client_reference_id: contract.id, // how the webhook finds the contract
      metadata: { contractId: contract.id },
      // Links this charge to the transfer in Slice 7 (separate charges and transfers, D-004).
      payment_intent_data: { transfer_group: contract.id, metadata: { contractId: contract.id } },
      // Only payment methods that redirect (e.g. a bank page) come back here.
      return_url: `${env.frontendUrl}/contracts/${contract.id}?payment=return`,
      integration_identifier: CHECKOUT_INTEGRATION_ID,
    },
    // Two clicks (or two tabs) send the same key, so Stripe returns the same session.
    { idempotencyKey: `checkout-${contract.id}-${contract.checkoutSessionId ?? 'first'}` },
  );
  if (!session.client_secret) throw new Error('Stripe returned a session without a client secret');

  // Saved only while the contract still awaits funding. If a cancel won in the meantime, we
  // never hand out this session's client secret, so nobody can pay it (D-021).
  const { count } = await prisma.contract.updateMany({
    where: { id: contract.id, status: 'AWAITING_FUNDING' },
    data: { checkoutSessionId: session.id },
  });
  if (count === 0) {
    throw new ApiError(409, 'Only a contract that is awaiting funding can be paid');
  }
  return { clientSecret: session.client_secret };
}

/**
 * Before an unfunded contract is cancelled (spec §3.8, D-021): makes sure its payment form can't
 * be paid any more. An open Checkout Session is expired. If Stripe says it was paid a moment
 * before, the contract is funded instead and the cancel is refused (409).
 */
export async function closeContractCheckout(checkoutSessionId: string): Promise<void> {
  const retrieveSession = () =>
    stripe.checkout.sessions.retrieve(checkoutSessionId, { expand: ['payment_intent'] });

  let session = await retrieveSession();
  if (session.status === 'open') {
    try {
      session = await stripe.checkout.sessions.expire(checkoutSessionId);
    } catch (error) {
      // Paid (or expired) between our read and the expire: read it again.
      session = await retrieveSession();
      if (session.status === 'open') throw error;
    }
  }
  if (session.status !== 'complete') return; // expired: it can't be paid any more

  if (session.payment_status === 'paid') {
    await prisma.$transaction((tx) => fundContractFromSession(tx, session));
    throw new ApiError(409, 'This contract was just paid, so it is funded now');
  }
  const intent = session.payment_intent;
  if (intent && typeof intent !== 'string' && intent.status === 'processing') {
    throw new ApiError(
      409,
      'A payment for this contract is still processing. Please check back later.',
    );
  }
  // Complete, but its payment failed: nothing more can be paid with it.
}

/**
 * The employer just paid (or came back from a bank page). That isn't proof, so we ask Stripe
 * about the session we saved and run the same fund function as the webhook.
 */
export async function refreshContractPayment(
  contractId: string,
  employerId: string,
): Promise<ContractView> {
  const contract = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!contract || contract.employerId !== employerId) {
    throw new ApiError(404, 'Contract not found');
  }

  if (contract.status === 'AWAITING_FUNDING' && contract.checkoutSessionId) {
    const session = await stripe.checkout.sessions.retrieve(contract.checkoutSessionId);
    await prisma.$transaction((tx) => fundContractFromSession(tx, session));
  }
  return prisma.contract.findUniqueOrThrow({ where: { id: contractId }, ...contractView });
}

/**
 * Money arrived: the ONE place a contract becomes ACTIVE (D-016). The webhook and
 * refreshContractPayment both call it, maybe at the same moment, so it is safe to run twice:
 * the update only matches a contract that is still AWAITING_FUNDING, so only one call wins,
 * and only that call saves the payment. Returns true when this call funded the contract.
 */
export async function fundContractFromSession(
  tx: Prisma.TransactionClient,
  session: Stripe.Checkout.Session,
): Promise<boolean> {
  // Not paid (yet): e.g. a bank debit is still processing. Stripe sends another event later.
  if (session.payment_status !== 'paid') return false;

  // Not one of our contract payments (e.g. a test event from the Stripe CLI).
  const contractId = session.client_reference_id;
  if (!contractId || !z.uuid().safeParse(contractId).success) return false;
  const contract = await tx.contract.findUnique({ where: { id: contractId } });
  if (!contract) return false;

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  if (
    session.amount_total !== contract.priceCents ||
    session.currency !== 'usd' ||
    !paymentIntentId
  ) {
    console.error(
      `Checkout session ${session.id} doesn't match contract ${contract.id}: not funded`,
    );
    return false;
  }

  const fundedAt = new Date();
  const funded = await changeContractStatus(tx, contract.id, 'AWAITING_FUNDING', 'ACTIVE', {
    fundedAt,
    dueAt: new Date(fundedAt.getTime() + contract.deliveryDays * DAY_MS),
  });
  if (!funded) {
    // Already funded by the other path, or no longer awaiting funding.
    const known = await tx.payment.findUnique({ where: { stripeId: paymentIntentId } });
    if (!known) {
      console.error(
        `Payment ${paymentIntentId} arrived for contract ${contract.id}, which isn't awaiting funding: refund it by hand in the Stripe Dashboard`,
      );
    }
    return false;
  }

  await tx.payment.create({
    data: {
      contractId: contract.id,
      type: 'CHARGE',
      status: 'SUCCEEDED',
      amountCents: contract.priceCents,
      stripeId: paymentIntentId,
    },
  });
  return true;
}

/**
 * "Mark as delivered" (freelancer, spec §3.6). Only while ACTIVE. Starts the auto-release clock:
 * the payout check releases the money at autoReleaseAt unless the employer approves first or
 * opens a dispute.
 */
export async function deliverContract(
  contractId: string,
  freelancerId: string,
  { message }: DeliverInput,
): Promise<ContractView> {
  const contract = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!contract || contract.freelancerId !== freelancerId) {
    throw new ApiError(404, 'Contract not found');
  }
  const notActive = new ApiError(409, 'Only an active contract can be marked as delivered');
  if (contract.status !== 'ACTIVE') throw notActive;

  const deliveredAt = new Date();
  const delivered = await prisma.$transaction((tx) =>
    changeContractStatus(tx, contract.id, 'ACTIVE', 'DELIVERED', {
      deliveryMessage: message ?? null,
      deliveredAt,
      autoReleaseAt: new Date(deliveredAt.getTime() + env.autoReleaseMinutes * MINUTE_MS),
    }),
  );
  if (!delivered) throw notActive; // changed in the meantime (e.g. cancelled)
  return prisma.contract.findUniqueOrThrow({ where: { id: contract.id }, ...contractView });
}

/** Funded, and the money hasn't left yet (no payout or refund): it is held in escrow. */
const HELD_STATUSES: ContractStatus[] = ['ACTIVE', 'DELIVERED', 'DISPUTED'];

/** One row of the dashboard's "Needs your attention" list. */
type AttentionKind = 'FUND' | 'DELIVER' | 'REVIEW' | 'DISPUTED' | 'PAYOUT_ON_HOLD';
type AttentionItem = {
  contractId: string;
  jobTitle: string;
  kind: AttentionKind;
  date: Date | null; // FUND: hired · DELIVER: due · REVIEW: auto-release · DISPUTED: opened
  amountCents: number; // what this row is about for this user (price, or price − fee)
};

export type DashboardSummary = {
  stats: {
    activeContracts: number; // ACTIVE + DELIVERED + DISPUTED
    pendingBids: number; // freelancer: my bids waiting · employer: bids waiting on my open jobs
    openJobs: number; // employer only (0 for a freelancer)
    inEscrowCents: number; // freelancer: price − fee · employer: price
    earnedCents: number; // freelancer: paid out to them · employer: paid out by them
  };
  checklist: Record<string, boolean>; // the getting-started steps, done or not (keys per role)
  attention: AttentionItem[];
  unreadMessages: number;
};

/**
 * "Dashboard" (employer or freelancer): the numbers, the getting-started steps and what needs
 * this user now, counted from the database in one call. Only the user's own data.
 */
export async function getDashboardSummary(user: AuthUser): Promise<DashboardSummary> {
  const isEmployer = user.role === 'EMPLOYER';
  const mine = isEmployer ? { employerId: user.id } : { freelancerId: user.id };
  // For a freelancer, money is always price − fee (what they receive); for an employer, price.
  const myShare = (contract: { priceCents: number; freelancerFeeCents: number }) =>
    isEmployer ? contract.priceCents : contract.priceCents - contract.freelancerFeeCents;

  const [open, contractCount, fundedCount, completedCount, paidOut, pendingBids, unreadMessages] =
    await Promise.all([
      // The contracts that can still need something: few per user, so one query with details.
      prisma.contract.findMany({
        where: { ...mine, status: { in: ['AWAITING_FUNDING', ...HELD_STATUSES] } },
        select: {
          id: true,
          status: true,
          priceCents: true,
          freelancerFeeCents: true,
          createdAt: true,
          dueAt: true,
          autoReleaseAt: true,
          approvedAt: true,
          job: { select: { title: true } },
          dispute: { select: { createdAt: true } },
          payments: {
            where: { type: 'TRANSFER' },
            select: { status: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      }),
      prisma.contract.count({ where: mine }),
      prisma.contract.count({ where: { ...mine, fundedAt: { not: null } } }),
      prisma.contract.count({ where: { ...mine, status: 'COMPLETED' } }),
      prisma.payment.aggregate({
        where: { type: 'TRANSFER', status: 'SUCCEEDED', contract: mine },
        _sum: { amountCents: true },
      }),
      prisma.bid.count({
        where: isEmployer
          ? { status: 'PENDING', job: { employerId: user.id, status: 'OPEN' } }
          : { status: 'PENDING', freelancerId: user.id },
      }),
      // Messages from the other person on my contracts that I haven't opened yet.
      prisma.message.count({
        where: { readAt: null, senderId: { not: user.id }, contract: mine },
      }),
    ]);

  const held = open.filter((contract) => HELD_STATUSES.includes(contract.status));
  const attention: AttentionItem[] = [];
  for (const contract of open) {
    const row = { contractId: contract.id, jobTitle: contract.job.title };
    const amountCents = myShare(contract);
    if (contract.status === 'DISPUTED') {
      attention.push({
        ...row,
        kind: 'DISPUTED',
        date: contract.dispute?.createdAt ?? null,
        amountCents,
      });
    } else if (isEmployer && contract.status === 'AWAITING_FUNDING') {
      attention.push({ ...row, kind: 'FUND', date: contract.createdAt, amountCents });
    } else if (isEmployer && contract.status === 'DELIVERED' && !contract.approvedAt) {
      attention.push({ ...row, kind: 'REVIEW', date: contract.autoReleaseAt, amountCents });
    } else if (!isEmployer && contract.status === 'ACTIVE') {
      attention.push({ ...row, kind: 'DELIVER', date: contract.dueAt, amountCents });
    } else if (contract.approvedAt && contract.payments[0]?.status === 'FAILED') {
      attention.push({ ...row, kind: 'PAYOUT_ON_HOLD', date: null, amountCents });
    }
  }
  // Soonest date first; rows without a date (payout on hold) last.
  attention.sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));

  let checklist: Record<string, boolean>;
  let openJobs = 0;
  if (isEmployer) {
    const [jobCount, openJobCount] = await Promise.all([
      prisma.job.count({ where: { employerId: user.id } }),
      prisma.job.count({ where: { employerId: user.id, status: 'OPEN' } }),
    ]);
    openJobs = openJobCount;
    checklist = {
      postJob: jobCount > 0,
      hire: contractCount > 0,
      fund: fundedCount > 0,
      approve: completedCount > 0,
    };
  } else {
    const [profile, bidCount] = await Promise.all([
      prisma.freelancerProfile.findUnique({ where: { userId: user.id } }),
      prisma.bid.count({ where: { freelancerId: user.id } }),
    ]);
    checklist = {
      profile: !!profile && isProfileComplete(profile),
      stripe: !!profile?.payoutsReady,
      bid: bidCount > 0,
      payout: (paidOut._sum.amountCents ?? 0) > 0,
    };
  }

  return {
    stats: {
      activeContracts: held.length,
      pendingBids,
      openJobs,
      inEscrowCents: held.reduce((sum, contract) => sum + myShare(contract), 0),
      earnedCents: paidOut._sum.amountCents ?? 0,
    },
    checklist,
    attention,
    unreadMessages,
  };
}
