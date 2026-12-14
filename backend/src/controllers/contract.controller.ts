import type { Request, Response } from 'express';
import {
  deliverContract,
  getContractForParty,
  getDashboardSummary,
  hireFreelancer,
  listMyContracts,
  refreshContractPayment,
  startContractCheckout,
} from '../services/contract.service';
import { openDispute } from '../services/dispute.service';
import { approveContract, cancelContract } from '../services/payout.service';

// `:id` is checked by validateIdParam, and query strings by validateQuery (res.locals.query).

/** POST /api/contracts (employer: hire from a bid) */
export async function postContract(req: Request, res: Response): Promise<void> {
  res.status(201).json({ contract: await hireFreelancer(req.user!.id, req.body) });
}

/** GET /api/contracts?status= (employer or freelancer: own contracts) */
export async function showMyContracts(req: Request, res: Response): Promise<void> {
  res.json({ contracts: await listMyContracts(req.user!, res.locals.query) });
}

/** GET /api/contracts/dashboard (employer or freelancer: numbers, steps, what needs me) */
export async function showDashboard(req: Request, res: Response): Promise<void> {
  res.json({ dashboard: await getDashboardSummary(req.user!) });
}

/** GET /api/contracts/:id (its employer or freelancer) */
export async function showContract(req: Request, res: Response): Promise<void> {
  res.json({ contract: await getContractForParty(req.params.id as string, req.user!) });
}

/** POST /api/contracts/:id/checkout (employer: start paying into escrow) */
export async function postCheckout(req: Request, res: Response): Promise<void> {
  res.json(await startContractCheckout(req.params.id as string, req.user!.id));
}

/** POST /api/contracts/:id/refresh-payment (employer: check the payment with Stripe) */
export async function postRefreshPayment(req: Request, res: Response): Promise<void> {
  res.json({ contract: await refreshContractPayment(req.params.id as string, req.user!.id) });
}

/** POST /api/contracts/:id/deliver (freelancer: mark the work as delivered, optional message) */
export async function postDeliver(req: Request, res: Response): Promise<void> {
  res.json({ contract: await deliverContract(req.params.id as string, req.user!.id, req.body) });
}

/** POST /api/contracts/:id/approve (employer: approve the delivery and release the money) */
export async function postApprove(req: Request, res: Response): Promise<void> {
  res.json({ contract: await approveContract(req.params.id as string, req.user!.id) });
}

/** POST /api/contracts/:id/cancel (either side before funding; after, the freelancer: refund) */
export async function postCancel(req: Request, res: Response): Promise<void> {
  res.json({ contract: await cancelContract(req.params.id as string, req.user!) });
}

/** POST /api/contracts/:id/dispute (either side, with a reason: an admin decides) */
export async function postDispute(req: Request, res: Response): Promise<void> {
  res
    .status(201)
    .json({ contract: await openDispute(req.params.id as string, req.user!, req.body) });
}
