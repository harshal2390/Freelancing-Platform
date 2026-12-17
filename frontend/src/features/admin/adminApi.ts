import { baseApi } from '@/app/api';
import type { UserRole } from '@/features/auth/authApi';
import type { ContractStatus } from '@/features/contracts/contractsApi';

// The admin panel (spec §3.12, D-021). Admins are the platform's staff, so these answers
// include emails and Stripe ids. Every endpoint uses the one 'Admin' tag: any admin action
// (decide, suspend) makes every admin page fetch again.

export type DisputeStatus = 'OPEN' | 'RESOLVED';
export type DisputeOutcome = 'RELEASE' | 'REFUND';
export type PaymentType = 'CHARGE' | 'TRANSFER' | 'REFUND';
export type PaymentStatus = 'SUCCEEDED' | 'FAILED' | 'PENDING';

/** One money movement, with Stripe's id (pi_ charge, tr_ transfer, re_ refund). */
export interface AdminPayment {
  id: string;
  type: PaymentType;
  status: PaymentStatus;
  amountCents: number;
  stripeId: string | null; // empty for a try Stripe refused
  createdAt: string;
}

export const PAYMENT_TYPE_LABEL: Record<PaymentType, string> = {
  CHARGE: 'Escrow payment',
  TRANSFER: 'Payout',
  REFUND: 'Refund',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, { label: string; className: string }> = {
  SUCCEEDED: { label: 'Succeeded', className: 'bg-emerald-500/10 text-emerald-600' },
  PENDING: { label: 'Pending', className: 'bg-amber-500/10 text-amber-600' },
  FAILED: { label: 'Failed', className: 'bg-destructive/10 text-destructive' },
};

export interface AdminOverview {
  users: { freelancers: number; employers: number; admins: number; suspended: number };
  contracts: Partial<Record<ContractStatus, number>>;
  openDisputes: number;
  money: {
    heldInEscrowCents: number; // still on the platform's Stripe balance
    paidOutCents: number;
    refundedCents: number;
    refundsPendingCents: number; // Stripe is finishing them
    feesEarnedCents: number;
  };
}

/** A row of the dispute queue. */
export interface DisputeRow {
  id: string;
  contractId: string;
  reason: string;
  status: DisputeStatus;
  outcome: DisputeOutcome | null;
  createdAt: string;
  resolvedAt: string | null;
  openedBy: { id: string; fullName: string; role: UserRole };
  contract: {
    id: string;
    status: ContractStatus;
    priceCents: number;
    job: { title: string };
    employer: { id: string; fullName: string; avatarUrl: string | null };
    freelancer: { id: string; fullName: string; avatarUrl: string | null };
  };
}

/** One dispute with everything the admin needs to decide. */
export interface DisputeCase {
  id: string;
  contractId: string;
  reason: string;
  status: DisputeStatus;
  outcome: DisputeOutcome | null;
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  openedBy: { id: string; fullName: string; role: UserRole };
  resolvedBy: { id: string; fullName: string } | null;
  contract: {
    id: string;
    status: ContractStatus;
    priceCents: number;
    freelancerFeeCents: number;
    deliveryDays: number;
    createdAt: string;
    fundedAt: string | null;
    dueAt: string | null;
    deliveryMessage: string | null;
    deliveredAt: string | null;
    autoReleaseAt: string | null;
    completedAt: string | null;
    cancelledAt: string | null;
    job: { id: string; title: string; description: string };
    employer: { id: string; fullName: string; email: string; avatarUrl: string | null };
    freelancer: {
      id: string;
      fullName: string;
      email: string;
      avatarUrl: string | null;
      freelancerProfile: { stripeAccountId: string | null; payoutsReady: boolean } | null;
    };
    payments: AdminPayment[];
  };
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
}

export interface AdminContract {
  id: string;
  status: ContractStatus;
  priceCents: number;
  freelancerFeeCents: number;
  createdAt: string;
  fundedAt: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  job: { id: string; title: string };
  employer: { id: string; fullName: string; email: string };
  freelancer: { id: string; fullName: string; email: string };
  payments: AdminPayment[];
  dispute: { id: string; status: DisputeStatus; outcome: DisputeOutcome | null } | null;
}

/** A page of a list: 20 rows (spec §3.12). */
interface Page {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export const adminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // The admin's dashboard (DashboardPage shows AdminOverviewPage for admins).
    getAdminOverview: build.query<AdminOverview, void>({
      query: () => ({ url: '/admin/overview' }),
      transformResponse: (response: { overview: AdminOverview }) => response.overview,
      providesTags: ['Admin'],
    }),
    // The dispute queue: OPEN (the oldest first) or RESOLVED (the latest first).
    getDisputes: build.query<DisputeRow[], DisputeStatus>({
      query: (status) => ({ url: '/admin/disputes', params: { status } }),
      transformResponse: (response: { disputes: DisputeRow[] }) => response.disputes,
      providesTags: ['Admin'],
    }),
    getDispute: build.query<DisputeCase, string>({
      query: (id) => ({ url: `/admin/disputes/${id}` }),
      transformResponse: (response: { dispute: DisputeCase }) => response.dispute,
      providesTags: ['Admin'],
    }),
    // Release or refund, once. On an error too (e.g. 409: another admin decided first), the
    // admin pages fetch again and show the decision.
    decideDispute: build.mutation<
      DisputeCase,
      { id: string; outcome: DisputeOutcome; note: string }
    >({
      query: ({ id, outcome, note }) => ({
        url: `/admin/disputes/${id}/decide`,
        method: 'POST',
        data: { outcome, note },
      }),
      transformResponse: (response: { dispute: DisputeCase }) => response.dispute,
      invalidatesTags: ['Admin'],
    }),
    getAdminUsers: build.query<
      Page & { users: AdminUser[] },
      { search?: string; role?: UserRole; page: number }
    >({
      query: (params) => ({ url: '/admin/users', params }),
      providesTags: ['Admin'],
    }),
    setUserSuspended: build.mutation<AdminUser, { id: string; suspended: boolean }>({
      query: ({ id, suspended }) => ({
        url: `/admin/users/${id}/${suspended ? 'suspend' : 'unsuspend'}`,
        method: 'POST',
      }),
      transformResponse: (response: { user: AdminUser }) => response.user,
      invalidatesTags: ['Admin'],
    }),
    getAdminContracts: build.query<
      Page & { contracts: AdminContract[] },
      { status?: ContractStatus; page: number }
    >({
      query: (params) => ({ url: '/admin/contracts', params }),
      providesTags: ['Admin'],
    }),
  }),
});

export const {
  useGetAdminOverviewQuery,
  useGetDisputesQuery,
  useGetDisputeQuery,
  useDecideDisputeMutation,
  useGetAdminUsersQuery,
  useSetUserSuspendedMutation,
  useGetAdminContractsQuery,
} = adminApi;
