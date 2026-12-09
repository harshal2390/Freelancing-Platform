import type { HealthStatus } from '../types/health.types';
import { ApiRequestError, requestJson } from './http-client';

function isHealthStatus(value: unknown): value is HealthStatus {
  return typeof value === 'object' && value !== null && 'database' in value && 'status' in value;
}

/**
 * Asks the backend whether it and the database are up.
 * A 503 still carries a valid health body ("database: down"), so it is returned, not thrown.
 */
export async function fetchHealthStatus(): Promise<HealthStatus> {
  try {
    return await requestJson<HealthStatus>('/health');
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 503 && isHealthStatus(error.body)) {
      return error.body;
    }
    throw error;
  }
}
