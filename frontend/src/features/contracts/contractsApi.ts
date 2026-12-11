import { baseApi } from '@/app/api';
import type { JobCategory } from '@/features/jobs/jobsApi';

export type ContractStatus =
  'AWAITING_FUNDING' | 'ACTIVE' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED';

export const CONTRACT_STATUSES: Record<ContractStatus, { label: string; className: string }> = {
  AWAITING_FUNDING: { label: 'Awaiting funding', className: 'bg-amber-500/10 text-amber-600' },
  ACTIVE: { label: 'Active', className: 'bg-blue-500/10 text-blue-600' },
  DELIVERED: { label: 'Delivered', className: 'bg-violet-500/10 text-violet-600' },
  COMPLETED: { label: 'Completed', className: 'bg-emerald-600 text-white' },
  CANCELLED: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
  DISPUTED: { label: 'Disputed', className: 'bg-destructive/10 text-destructive' },
};

/** A contract with its job and both sides' public details (never emails or Stripe ids). */
export interface Contract {
  id: string;
  jobId: string;
  bidId: string;
  employerId: string;
  freelancerId: string;
  priceCents: number; // what the employer pays into escrow
  freelancerFeeCents: number; // 10%, saved at hire
  deliveryDays: number;
  status: ContractStatus;
  fundedAt: string | null;
  dueAt: string | null; // fundedAt + delivery days
  createdAt: string;
  updatedAt: string;
  job: {
    id: string;
    title: string;
    description: string;
    category: JobCategory;
    imageUrl: string | null;
  };
  employer: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    employerProfile: { companyName: string | null; location: string } | null;
  };
  freelancer: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    freelancerProfile: { location: string } | null;
  };
}

/** The other side's name: the freelancer, or the employer's company (else their own name). */
export const getOtherPartyName = (contract: Contract, isEmployer: boolean) =>
  isEmployer
    ? contract.freelancer.fullName
    : contract.employer.employerProfile?.companyName || contract.employer.fullName;

/** "12 Dec 2026", in the browser's time zone. */
export const formatDate = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(isoDate));

/** Active work past its due date (spec §3.5: shown as a badge, nothing happens automatically). */
export const isOverdue = (contract: Contract) =>
  contract.status === 'ACTIVE' && !!contract.dueAt && new Date(contract.dueAt) < new Date();

export const contractsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // Hiring changes the job and its bids too, so those lists refetch.
    hireFreelancer: build.mutation<Contract, string>({
      query: (bidId) => ({ url: '/contracts', method: 'POST', data: { bidId } }),
      transformResponse: (response: { contract: Contract }) => response.contract,
      invalidatesTags: ['Contract', 'Bid', 'Job'],
    }),
    getMyContracts: build.query<Contract[], ContractStatus>({
      query: (status) => ({ url: '/contracts', params: { status } }),
      transformResponse: (response: { contracts: Contract[] }) => response.contracts,
      providesTags: ['Contract'],
    }),
    getContract: build.query<Contract, string>({
      query: (id) => ({ url: `/contracts/${id}` }),
      transformResponse: (response: { contract: Contract }) => response.contract,
      providesTags: (_result, _error, id) => [{ type: 'Contract', id }],
    }),
    // The client secret of the Stripe Checkout Session behind the Payment Element.
    // A 409 can mean "already paid", so the contract refetches.
    startCheckout: build.mutation<string, string>({
      query: (id) => ({ url: `/contracts/${id}/checkout`, method: 'POST' }),
      transformResponse: (response: { clientSecret: string }) => response.clientSecret,
      invalidatesTags: (_result, error) => (error ? ['Contract'] : []),
    }),
    // After paying: the backend asks Stripe (coming back isn't proof) and returns the contract.
    refreshPayment: build.mutation<Contract, string>({
      query: (id) => ({ url: `/contracts/${id}/refresh-payment`, method: 'POST' }),
      transformResponse: (response: { contract: Contract }) => response.contract,
      invalidatesTags: ['Contract'],
    }),
  }),
});

export const {
  useHireFreelancerMutation,
  useGetMyContractsQuery,
  useGetContractQuery,
  useStartCheckoutMutation,
  useRefreshPaymentMutation,
} = contractsApi;
