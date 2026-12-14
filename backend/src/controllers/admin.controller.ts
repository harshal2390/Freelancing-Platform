import type { Request, Response } from 'express';
import {
  getAdminOverview,
  listAdminContracts,
  listUsers,
  setUserSuspended,
} from '../services/admin.service';
import { decideDispute, getDisputeCase, listDisputes } from '../services/dispute.service';

// Admins only (admin.routes.ts). `:id` is checked by validateIdParam, query strings by
// validateQuery (res.locals.query), bodies by validateBody.

/** GET /api/admin/overview (counts and money) */
export async function showOverview(_req: Request, res: Response): Promise<void> {
  res.json({ overview: await getAdminOverview() });
}

/** GET /api/admin/disputes?status= (the queue: open disputes, the oldest first) */
export async function showDisputes(_req: Request, res: Response): Promise<void> {
  res.json({ disputes: await listDisputes(res.locals.query) });
}

/** GET /api/admin/disputes/:id (one case: contract, parties, payments, delivery note) */
export async function showDispute(req: Request, res: Response): Promise<void> {
  res.json({ dispute: await getDisputeCase(req.params.id as string) });
}

/** POST /api/admin/disputes/:id/decide (release or refund, once) */
export async function postDecideDispute(req: Request, res: Response): Promise<void> {
  res.json({ dispute: await decideDispute(req.params.id as string, req.user!.id, req.body) });
}

/** GET /api/admin/users?search=&role=&page= */
export async function showUsers(_req: Request, res: Response): Promise<void> {
  res.json(await listUsers(res.locals.query));
}

/** POST /api/admin/users/:id/suspend */
export async function postSuspendUser(req: Request, res: Response): Promise<void> {
  res.json({ user: await setUserSuspended(req.params.id as string, true) });
}

/** POST /api/admin/users/:id/unsuspend */
export async function postUnsuspendUser(req: Request, res: Response): Promise<void> {
  res.json({ user: await setUserSuspended(req.params.id as string, false) });
}

/** GET /api/admin/contracts?status=&page= */
export async function showAdminContracts(_req: Request, res: Response): Promise<void> {
  res.json(await listAdminContracts(res.locals.query));
}
