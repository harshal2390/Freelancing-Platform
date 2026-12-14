import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import type { DecideDisputeInput, DisputesQuery } from '../validators/admin.validator';
import type { OpenDisputeInput } from '../validators/contract.validator';
import type { AuthUser } from './auth.service';
import {
  changeContractStatus,
  contractView,
  type ContractView,
  markContractCancelled,
} from './contract.service';
import { refundContractPayment, releaseContractPayment } from './payout.service';

/**
 * Disputes (spec §3.9, D-021). Either side opens one while the contract is ACTIVE or DELIVERED
 * and not approved. That stops the auto-release: the payout check only pays approved contracts.
 * An admin decides once: RELEASE pays the freelancer (the §3.6 payout), REFUND cancels the
 * contract and refunds the employer (the §3.8 refund). No split.
 */

/** A party's name, for the admin's lists. */
const partySelect = {
  select: { id: true, fullName: true, avatarUrl: true },
} satisfies Prisma.UserDefaultArgs;

/** "Open dispute" (either side). The contract becomes DISPUTED, with its one dispute. */
export async function openDispute(
  contractId: string,
  user: AuthUser,
  { reason }: OpenDisputeInput,
): Promise<ContractView> {
  const contract = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!contract || (contract.employerId !== user.id && contract.freelancerId !== user.id)) {
    throw new ApiError(404, 'Contract not found');
  }
  if (contract.status !== 'ACTIVE' && contract.status !== 'DELIVERED') {
    throw new ApiError(409, 'Only an active or delivered contract can be disputed');
  }
  if (contract.approvedAt) {
    throw new ApiError(409, 'This contract is already approved, so its payment is on its way');
  }

  try {
    await prisma.$transaction(async (tx) => {
      // The claim (D-021): only while still not approved (an approval at this moment wins).
      const disputed = await changeContractStatus(
        tx,
        contractId,
        contract.status,
        'DISPUTED',
        {},
        { approvedAt: null },
      );
      if (!disputed) {
        throw new ApiError(409, 'This contract just changed. Please refresh the page.');
      }
      await tx.dispute.create({ data: { contractId, openedById: user.id, reason } });
    });
  } catch (error) {
    // Last guard: the unique contract on disputes refuses a second dispute.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(409, 'This contract already had a dispute');
    }
    throw error;
  }
  return prisma.contract.findUniqueOrThrow({ where: { id: contractId }, ...contractView });
}

/** The admin's dispute queue: OPEN ones, the oldest first; RESOLVED ones, the latest first. */
export async function listDisputes({ status }: DisputesQuery) {
  return prisma.dispute.findMany({
    where: { status },
    orderBy: status === 'OPEN' ? { createdAt: 'asc' } : { resolvedAt: 'desc' },
    include: {
      openedBy: { select: { id: true, fullName: true, role: true } },
      contract: {
        select: {
          id: true,
          status: true,
          priceCents: true,
          job: { select: { title: true } },
          employer: partySelect,
          freelancer: partySelect,
        },
      },
    },
  });
}

/**
 * One dispute, everything the admin needs to decide (spec §3.9): the contract, the delivery
 * note, both parties (with emails) and every payment (with Stripe ids). The chat comes from
 * GET /api/messages, which lets an admin read it while the contract is DISPUTED.
 */
export async function getDisputeCase(disputeId: string) {
  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: {
      openedBy: { select: { id: true, fullName: true, role: true } },
      resolvedBy: { select: { id: true, fullName: true } },
      contract: {
        include: {
          job: { select: { id: true, title: true, description: true } },
          employer: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
          freelancer: {
            select: {
              id: true,
              fullName: true,
              email: true,
              avatarUrl: true,
              freelancerProfile: { select: { stripeAccountId: true, payoutsReady: true } },
            },
          },
          payments: { orderBy: { createdAt: 'asc' } },
        },
      },
    },
  });
  if (!dispute) throw new ApiError(404, 'Dispute not found');
  return dispute;
}

/**
 * The admin's decision, once (spec §3.9). The claim is the dispute's OPEN → RESOLVED: of two
 * decisions at the same moment, only one wins (409 for the other). A refund also cancels the
 * contract in the same transaction. Then the money moves; if Stripe refuses, the minute check
 * retries ("Payout on hold" / "Refund on hold").
 */
export async function decideDispute(
  disputeId: string,
  adminId: string,
  { outcome, note }: DecideDisputeInput,
) {
  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: { contract: { select: { id: true, jobId: true } } },
  });
  if (!dispute) throw new ApiError(404, 'Dispute not found');
  const alreadyDecided = new ApiError(409, 'This dispute is already decided');
  if (dispute.status !== 'OPEN') throw alreadyDecided;

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.dispute.updateMany({
      where: { id: disputeId, status: 'OPEN' },
      data: {
        status: 'RESOLVED',
        outcome,
        adminNote: note ?? null,
        resolvedById: adminId,
        resolvedAt: new Date(),
      },
    });
    if (count === 0) throw alreadyDecided;
    if (outcome === 'REFUND') {
      const cancelled = await markContractCancelled(tx, dispute.contract, 'DISPUTED', adminId);
      if (!cancelled) throw new ApiError(409, 'This contract is no longer disputed');
    }
  });

  if (outcome === 'RELEASE') await releaseContractPayment(dispute.contractId);
  else await refundContractPayment(dispute.contractId);
  return getDisputeCase(disputeId);
}
