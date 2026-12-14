import { baseApi } from '@/app/api';
import type { JobStatus } from '@/features/jobs/jobsApi';

export type BidStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';

export const BID_STATUSES: Record<BidStatus, { label: string; className: string }> = {
  PENDING: { label: 'Pending', className: 'bg-amber-500/10 text-amber-600' },
  ACCEPTED: { label: 'Accepted', className: 'bg-emerald-600 text-white' },
  REJECTED: { label: 'Not selected', className: 'bg-muted text-muted-foreground' },
  WITHDRAWN: { label: 'Withdrawn', className: 'bg-muted text-muted-foreground' },
};

/**
 * Only the freelancer pays a fee: 10% of the price (spec §3.7). This is just the preview
 * in the bid form; the backend calculates and saves the real fee on the contract (Slice 5).
 */
export const PLATFORM_FEE_PERCENT = 10;

/** What the freelancer receives: price − 10% (the fee is rounded to the nearest cent). */
export function calculatePayoutCents(priceCents: number) {
  return priceCents - Math.round((priceCents * PLATFORM_FEE_PERCENT) / 100);
}

/** 1 → "1 day", 7 → "7 days" */
export const formatDeliveryDays = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

interface BidFields {
  id: string;
  jobId: string;
  freelancerId: string;
  priceCents: number;
  deliveryDays: number;
  coverMessage: string;
  status: BidStatus;
  createdAt: string;
  contract: { id: string } | null; // set once this bid is accepted (hired)
}

/** The freelancer's own bid, with a small part of its job. */
export interface MyBid extends BidFields {
  job: {
    id: string;
    title: string;
    status: JobStatus;
    employer: { fullName: string; employerProfile: { companyName: string | null } | null };
  };
}

/** A bid on the employer's job, with public bidder details (never the email). */
export interface JobBid extends BidFields {
  freelancer: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    freelancerProfile: { location: string; skills: string[] } | null;
  };
}

/** A bidder's public profile, for the employer (never the email or Stripe details). */
export interface BidderProfile {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  freelancerProfile: {
    bio: string;
    skills: string[];
    portfolioLinks: string[];
    location: string;
  } | null;
}

export interface BidRequest {
  jobId: string;
  priceCents: number;
  deliveryDays: number;
  coverMessage: string;
}

export const bidsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // Any change refetches every bid list on screen ('Bid' matches them all).
    placeBid: build.mutation<MyBid, BidRequest>({
      query: (data) => ({ url: '/bids', method: 'POST', data }),
      transformResponse: (response: { bid: MyBid }) => response.bid,
      invalidatesTags: ['Bid'],
    }),
    // No status = all my bids (the job page looks for my bid on that job).
    getMyBids: build.query<MyBid[], BidStatus | undefined>({
      query: (status) => ({ url: '/bids/mine', params: { status } }),
      transformResponse: (response: { bids: MyBid[] }) => response.bids,
      providesTags: ['Bid'],
    }),
    getJobBids: build.query<JobBid[], string>({
      query: (jobId) => ({ url: '/bids', params: { jobId } }),
      transformResponse: (response: { bids: JobBid[] }) => response.bids,
      providesTags: ['Bid'],
    }),
    getBidderProfile: build.query<BidderProfile, string>({
      query: (freelancerId) => ({ url: `/bids/bidders/${freelancerId}` }),
      transformResponse: (response: { freelancer: BidderProfile }) => response.freelancer,
      providesTags: ['Bid'],
    }),
    withdrawBid: build.mutation<MyBid, string>({
      query: (id) => ({ url: `/bids/${id}/withdraw`, method: 'PATCH' }),
      transformResponse: (response: { bid: MyBid }) => response.bid,
      invalidatesTags: ['Bid'],
    }),
  }),
});

export const {
  usePlaceBidMutation,
  useGetMyBidsQuery,
  useGetJobBidsQuery,
  useGetBidderProfileQuery,
  useWithdrawBidMutation,
} = bidsApi;
