import type { ContractStatus, PaymentStatus, PaymentType, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { disconnectUser } from '../lib/socket';
import { ApiError } from '../utils/ApiError';
import type { AdminContractsQuery, AdminUsersQuery } from '../validators/admin.validator';

/**
 * The admin panel's lists and numbers (spec §3.12, D-021). Admins are the platform's own staff,
 * so these answers include emails and Stripe ids. The dispute queue is in dispute.service.ts.
 */

export const ADMIN_PAGE_SIZE = 20;

/** Which page, how many rows in total, how many pages (at least 1). */
function pageInfo(page: number, total: number) {
  return {
    page,
    pageSize: ADMIN_PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
  };
}

const adminUserSelect = {
  id: true,
  email: true,
  fullName: true,
  avatarUrl: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type AdminUser = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;

/**
 * The admin's overview: users, contracts by status, open disputes and the money. Money that is
 * still on the platform's Stripe balance = every charge − payouts − refunds − our fees (a
 * pending refund is still held: it hasn't left yet).
 */
export async function getAdminOverview() {
  const [usersByRole, suspendedUsers, contractsByStatus, openDisputes, payments, fees] =
    await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      prisma.user.count({ where: { status: 'SUSPENDED' } }),
      prisma.contract.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.dispute.count({ where: { status: 'OPEN' } }),
      prisma.payment.groupBy({ by: ['type', 'status'], _sum: { amountCents: true } }),
      prisma.contract.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { freelancerFeeCents: true },
      }),
    ]);

  const sumOf = (type: PaymentType, status: PaymentStatus) =>
    payments.find((row) => row.type === type && row.status === status)?._sum.amountCents ?? 0;
  const chargedCents = sumOf('CHARGE', 'SUCCEEDED');
  const paidOutCents = sumOf('TRANSFER', 'SUCCEEDED');
  const refundedCents = sumOf('REFUND', 'SUCCEEDED');
  const feesEarnedCents = fees._sum.freelancerFeeCents ?? 0;

  const usersCount = (role: UserRole) =>
    usersByRole.find((row) => row.role === role)?._count._all ?? 0;
  const contracts = Object.fromEntries(
    contractsByStatus.map((row) => [row.status, row._count._all]),
  ) as Partial<Record<ContractStatus, number>>;

  return {
    users: {
      freelancers: usersCount('FREELANCER'),
      employers: usersCount('EMPLOYER'),
      admins: usersCount('ADMIN'),
      suspended: suspendedUsers,
    },
    contracts,
    openDisputes,
    money: {
      heldInEscrowCents: chargedCents - paidOutCents - refundedCents - feesEarnedCents,
      paidOutCents,
      refundedCents,
      refundsPendingCents: sumOf('REFUND', 'PENDING'),
      feesEarnedCents,
    },
  };
}

/** Users, newest first: search by name or email (partial, any case), filter by role. */
export async function listUsers({ search, role, page }: AdminUsersQuery) {
  const where: Prisma.UserWhereInput = {
    role,
    ...(search && {
      OR: [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    }),
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: adminUserSelect,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
    }),
    prisma.user.count({ where }),
  ]);
  return { users, ...pageInfo(page, total) };
}

/**
 * Suspend or unsuspend a user (spec §3.1, §3.12). A suspended user can't log in, and their open
 * tabs are logged out: the API answers 401 from their next request, and their chat connections
 * are closed now. Their contracts, jobs and bids stay as they are (E10). Admins can't be
 * suspended (409).
 */
export async function setUserSuspended(userId: string, suspended: boolean): Promise<AdminUser> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'ADMIN') throw new ApiError(409, "Admins can't be suspended");

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { status: suspended ? 'SUSPENDED' : 'ACTIVE' },
    select: adminUserSelect,
  });
  if (suspended) disconnectUser(userId);
  return updated;
}

/** Every contract, newest first, optionally one status, each with all its payments. */
export async function listAdminContracts({ status, page }: AdminContractsQuery) {
  const where: Prisma.ContractWhereInput = { status };
  const [contracts, total] = await Promise.all([
    prisma.contract.findMany({
      where,
      select: {
        id: true,
        status: true,
        priceCents: true,
        freelancerFeeCents: true,
        createdAt: true,
        fundedAt: true,
        approvedAt: true,
        completedAt: true,
        cancelledAt: true,
        job: { select: { id: true, title: true } },
        employer: { select: { id: true, fullName: true, email: true } },
        freelancer: { select: { id: true, fullName: true, email: true } },
        payments: {
          select: {
            id: true,
            type: true,
            status: true,
            amountCents: true,
            stripeId: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        dispute: { select: { id: true, status: true, outcome: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
    }),
    prisma.contract.count({ where }),
  ]);
  return { contracts, ...pageInfo(page, total) };
}
