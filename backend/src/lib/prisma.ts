import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

/**
 * One shared Prisma client for the whole app.
 * `omit` hides the password hash from every query by default; the one query that
 * needs it (login) asks for it with `omit: { passwordHash: false }`.
 */
export const prisma = new PrismaClient({
  datasourceUrl: env.databaseUrl,
  log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  omit: { user: { passwordHash: true } },
});
