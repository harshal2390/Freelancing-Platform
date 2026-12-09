import type { Request, Response } from 'express';
import { getUserById, loginUser, registerUser } from '../services/auth.service';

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
