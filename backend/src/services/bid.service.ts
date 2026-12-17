import { Prisma, type FreelancerProfile } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import type { BidInput, JobBidsQuery, MyBidsQuery } from '../validators/bid.validator';

/**
 * A freelancer's own bids show a small part of the job and its employer,
 * and the contract id once the bid is accepted ("Open contract").
 */
const withJobSummary = {
  job: {
    select: {
      id: true,
      title: true,
      status: true,
      employer: { select: { fullName: true, employerProfile: { select: { companyName: true } } } },
    },
  },
  contract: { select: { id: true } },
} satisfies Prisma.BidInclude;

/**
 * On a bid card the employer sees public bidder fields only (never the email or Stripe),
 * and the contract id on the hired bid ("View contract").
 */
const withBidderSummary = {
  freelancer: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      freelancerProfile: { select: { location: true, skills: true } },
    },
  },
  contract: { select: { id: true } },
} satisfies Prisma.BidInclude;

/** A bidder's public profile page (spec §3.2): no email, nothing about Stripe. */
const bidderProfileFields = {
  id: true,
  fullName: true,
  avatarUrl: true,
  freelancerProfile: {
    select: { bio: true, skills: true, portfolioLinks: true, location: true },
  },
} satisfies Prisma.UserSelect;

export type BidWithJob = Prisma.BidGetPayload<{ include: typeof withJobSummary }>;
export type BidWithBidder = Prisma.BidGetPayload<{ include: typeof withBidderSummary }>;
export type BidderProfile = Prisma.UserGetPayload<{ select: typeof bidderProfileFields }>;

/** Complete = bio, at least one skill and a location (spec §3.2). */
export function isProfileComplete(profile: FreelancerProfile): boolean {
  return profile.bio !== '' && profile.skills.length > 0 && profile.location !== '';
}

/**
 * Place a bid. Who: a freelancer with a complete profile and payouts ready (403 = about you).
 * What: a job that exists (404) and is OPEN (409), at most one bid per job (409).
 */
export async function placeBid(freelancerId: string, input: BidInput): Promise<BidWithJob> {
  const profile = await prisma.freelancerProfile.findUnique({ where: { userId: freelancerId } });
  if (!profile || !isProfileComplete(profile)) {
    throw new ApiError(403, 'Complete your profile (bio, skills and location) before bidding');
  }
  if (!profile.payoutsReady) {
    throw new ApiError(403, 'Connect Stripe on the Payouts page before bidding');
  }

  const job = await prisma.job.findUnique({ where: { id: input.jobId } });
  if (!job) throw new ApiError(404, 'Job not found');
  if (job.status !== 'OPEN') throw new ApiError(409, 'This job is no longer open for bids');

  const existing = await prisma.bid.findUnique({
    where: { jobId_freelancerId: { jobId: input.jobId, freelancerId } },
  });
  // Also after a withdraw: the old bid row stays, so there's no second bid on the same job.
  if (existing) throw new ApiError(409, 'You already bid on this job');

  try {
    return await prisma.bid.create({ data: { ...input, freelancerId }, include: withJobSummary });
  } catch (error) {
    // Two bids at the same moment: the unique index (job + freelancer) stops the second one.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(409, 'You already bid on this job');
    }
    throw error;
  }
}

/** "My bids", newest first, optionally one status (tab). Only the freelancer's own bids. */
export async function listMyBids(
  freelancerId: string,
  { status }: MyBidsQuery,
): Promise<BidWithJob[]> {
  return prisma.bid.findMany({
    where: { freelancerId, status },
    include: withJobSummary,
    orderBy: { createdAt: 'desc' },
  });
}

/** Bids on one of the employer's own jobs, newest first. Withdrawn bids are hidden. */
export async function listJobBids(
  employerId: string,
  { jobId }: JobBidsQuery,
): Promise<BidWithBidder[]> {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  // Someone else's job gives 404 too, so we don't reveal that it exists.
  if (!job || job.employerId !== employerId) throw new ApiError(404, 'Job not found');

  return prisma.bid.findMany({
    where: { jobId, status: { not: 'WITHDRAWN' } },
    include: withBidderSummary,
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * A freelancer's profile, for an employer: only if that freelancer has a bid
 * (not withdrawn) on one of this employer's jobs. Anyone else gets 404.
 */
export async function getBidderProfile(
  freelancerId: string,
  employerId: string,
): Promise<BidderProfile> {
  const freelancer = await prisma.user.findFirst({
    where: {
      id: freelancerId,
      // "...who has at least one bid, not withdrawn, on a job of this employer"
      bids: { some: { status: { not: 'WITHDRAWN' }, job: { employerId } } },
    },
    select: bidderProfileFields,
  });
  if (!freelancer) throw new ApiError(404, 'Freelancer not found');
  return freelancer;
}

/**
 * Withdraw your own bid: only while it is PENDING and the job is OPEN. No re-bid afterwards.
 * One conditional update (not check-then-write), so a withdraw and a hire at the same
 * moment can't both win (D-016): if the bid or job changed first, 0 rows change → 409.
 */
export async function withdrawBid(bidId: string, freelancerId: string): Promise<BidWithJob> {
  const bid = await prisma.bid.findUnique({ where: { id: bidId } });
  if (!bid || bid.freelancerId !== freelancerId) throw new ApiError(404, 'Bid not found');

  const { count } = await prisma.bid.updateMany({
    where: { id: bidId, status: 'PENDING', job: { status: 'OPEN' } },
    data: { status: 'WITHDRAWN' },
  });
  if (count === 0) throw new ApiError(409, 'Only pending bids on open jobs can be withdrawn');

  return prisma.bid.findUniqueOrThrow({ where: { id: bidId }, include: withJobSummary });
}
