import { prisma } from '../lib/prisma.client';
import type { DatabaseStatus } from '../types/health.types';

/** Runs the smallest possible query to check that PostgreSQL is reachable. */
export async function checkDatabaseConnection(): Promise<DatabaseStatus> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return 'ok';
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`Database health check failed: ${reason}`);
    return 'down';
  }
}
