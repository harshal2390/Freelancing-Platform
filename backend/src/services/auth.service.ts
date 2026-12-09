import { randomBytes } from 'node:crypto';
import { Prisma, type User, type UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import type { LoginInput, SignupInput } from '../validators/auth.validator';

/** User data that is safe to send to the browser (no password hash). */
export type PublicUser = Omit<User, 'passwordHash'>;

export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

/** Set on `req.user` by requireAuth. */
export interface AuthUser {
  id: string;
  role: UserRole;
}

// ---------- Tokens (JWT) ----------

/** The token only carries the user id; role and status are always read fresh from the DB. */
export function createAccessToken(userId: string): string {
  return jwt.sign({}, env.jwtSecret, {
    subject: userId,
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

/** Returns the user id from a valid token, or throws 401. */
export function verifyAccessToken(token: string): string {
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub) throw new Error('No subject');
    return payload.sub;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new ApiError(401, 'Session expired, please log in again');
    }
    throw new ApiError(401, 'Invalid token');
  }
}

// ---------- Auth ----------

/**
 * A real hash of a random value, compared against when the email is unknown, so that
 * "unknown email" and "wrong password" take the same time (no guessing emails by timing).
 */
let dummyPasswordHash: Promise<string> | undefined;

export async function registerUser(input: SignupInput): Promise<AuthResponse> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new ApiError(409, 'Email is already registered');

  try {
    const user = await prisma.user.create({
      data: {
        email: input.email,
        fullName: input.fullName,
        role: input.role,
        passwordHash: await bcrypt.hash(input.password, env.bcryptSaltRounds),
      },
    });
    return { accessToken: createAccessToken(user.id), user };
  } catch (error) {
    // Two signups with the same email at the same moment: the unique index catches it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(409, 'Email is already registered');
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    omit: { passwordHash: false }, // the only query that needs the hash
  });

  dummyPasswordHash ??= bcrypt.hash(randomBytes(32).toString('hex'), env.bcryptSaltRounds);
  const passwordMatches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? (await dummyPasswordHash),
  );

  if (!user || !passwordMatches) throw new ApiError(401, 'Invalid email or password');
  if (user.status === 'SUSPENDED') throw new ApiError(403, 'This account is suspended');

  const { passwordHash, ...publicUser } = user;
  return { accessToken: createAccessToken(user.id), user: publicUser };
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, 'User not found');
  return user;
}
