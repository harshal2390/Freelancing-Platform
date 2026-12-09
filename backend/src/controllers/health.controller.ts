import type { Request, Response } from 'express';
import { checkDatabaseConnection } from '../services/health.service';
import type { HealthStatusResponse } from '../types/health.types';

/** GET /api/health: 200 when everything is up, 503 when the database is down. */
export async function getHealthStatus(_req: Request, res: Response): Promise<void> {
  const database = await checkDatabaseConnection();
  const body: HealthStatusResponse = { status: 'ok', database };
  res.status(database === 'ok' ? 200 : 503).json(body);
}
