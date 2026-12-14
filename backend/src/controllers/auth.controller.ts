import type { Request, Response } from 'express';
import {
  getUserById,
  loginUser,
  registerUser,
  updateEmployerProfile,
  updateFreelancerProfile,
} from '../services/auth.service';

/** POST /api/auth/signup */
export async function signup(req: Request, res: Response): Promise<void> {
  res.status(201).json(await registerUser(req.body));
}

/** POST /api/auth/login */
export async function login(req: Request, res: Response): Promise<void> {
  res.json(await loginUser(req.body));
}

/** GET /api/auth/me (requireAuth runs first, so req.user is set) */
export async function getMe(req: Request, res: Response): Promise<void> {
  res.json({ user: await getUserById(req.user!.id) });
}

/** PUT /api/auth/me/freelancer-profile */
export async function editFreelancerProfile(req: Request, res: Response): Promise<void> {
  res.json({ user: await updateFreelancerProfile(req.user!.id, req.body) });
}

/** PUT /api/auth/me/employer-profile */
export async function editEmployerProfile(req: Request, res: Response): Promise<void> {
  res.json({ user: await updateEmployerProfile(req.user!.id, req.body) });
}
