import { type UserRole } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import type { Socket } from 'socket.io';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../services/auth.service';
import { ApiError } from '../utils/ApiError';

/**
 * Allows the request only with a valid `Authorization: Bearer <token>` header.
 * The user is re-read from the database every time, so a deleted or suspended
 * user is blocked at once, even if their token has not expired yet. A suspended user gets 401
 * (not 403), so their open tab logs out (D-021).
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
  if (user.status === 'SUSPENDED') throw new ApiError(401, 'This account is suspended');

  req.user = { id: user.id, role: user.role };
  next();
}

/**
 * The login check for live chat (Slice 6, D-019): the Socket.IO twin of requireAuth.
 * It runs once, when a browser opens its socket. The token comes in the handshake's `auth`
 * field (not in the URL: URLs end up in logs), and the user is re-read from the DB, so a
 * deleted or suspended user can't connect. A refused browser gets a `connect_error` with
 * the message. On success the user id is kept on the connection, in `socket.data.userId`.
 */
export async function authenticateSocket(
  socket: Socket,
  next: (error?: Error) => void,
): Promise<void> {
  try {
    const token: unknown = socket.handshake.auth.token;
    if (typeof token !== 'string' || !token) throw new ApiError(401, 'Login required');

    const userId = verifyAccessToken(token); // throws 401 for a bad or expired token
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (!user) throw new ApiError(401, 'Login required');
    if (user.status === 'SUSPENDED') throw new ApiError(403, 'This account is suspended');

    socket.data.userId = user.id;
    next();
  } catch (error) {
    if (error instanceof ApiError) {
      next(error);
      return;
    }
    // Anything else (e.g. the database is down): log it, but don't show it to the browser.
    console.error('Socket login check failed:', error);
    next(new Error('Something went wrong. Please try again.'));
  }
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
