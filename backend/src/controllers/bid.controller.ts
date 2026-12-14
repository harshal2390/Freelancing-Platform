import type { Request, Response } from 'express';
import {
  getBidderProfile,
  listJobBids,
  listMyBids,
  placeBid,
  withdrawBid,
} from '../services/bid.service';

// `:id` is checked by validateIdParam, and query strings by validateQuery (res.locals.query).

/** POST /api/bids (freelancer) */
export async function postBid(req: Request, res: Response): Promise<void> {
  res.status(201).json({ bid: await placeBid(req.user!.id, req.body) });
}

/** GET /api/bids/mine?status= (freelancer) */
export async function showMyBids(req: Request, res: Response): Promise<void> {
  res.json({ bids: await listMyBids(req.user!.id, res.locals.query) });
}

/** GET /api/bids?jobId= (employer, own job) */
export async function showJobBids(req: Request, res: Response): Promise<void> {
  res.json({ bids: await listJobBids(req.user!.id, res.locals.query) });
}

/** GET /api/bids/bidders/:id (employer, only freelancers who bid on their jobs) */
export async function showBidderProfile(req: Request, res: Response): Promise<void> {
  res.json({ freelancer: await getBidderProfile(req.params.id as string, req.user!.id) });
}

/** PATCH /api/bids/:id/withdraw (freelancer, own bid) */
export async function withdrawMyBid(req: Request, res: Response): Promise<void> {
  res.json({ bid: await withdrawBid(req.params.id as string, req.user!.id) });
}
