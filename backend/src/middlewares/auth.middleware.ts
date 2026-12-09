import { type UserRole } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../services/auth.service';
import { ApiError } from '../utils/ApiError';

/**
 * Allows the request only with a valid `Authorization: Bearer <token>` header.
 * The user is re-read from the database every time, so a deleted or suspended
 * user is blocked at once, even if their token has not expired yet.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw new ApiError(401, 'Login required');
  }

  const userId = verifyAccessToken(header.slice('Bearer '.length).trim());
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, status: true },
  });

  if (!user) throw new ApiError(401, 'Login required');
  if (user.status === 'SUSPENDED') throw new ApiError(403, 'This account is suspended');

  req.user = { id: user.id, role: user.role };
  next();
}

/** Use after requireAuth, e.g. `router.post('/jobs', requireAuth, requireRole('EMPLOYER'), ...)`. */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw new ApiError(401, 'Login required');
    if (!allowedRoles.includes(req.user.role)) {
      throw new ApiError(403, 'You do not have permission to do this');
    }
    next();
  };
}
