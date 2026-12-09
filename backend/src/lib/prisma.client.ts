import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.config';

/** One shared Prisma client for the whole app (each client opens its own connection pool). */
export const prisma = new PrismaClient({
  datasourceUrl: env.databaseUrl,
  log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
});
