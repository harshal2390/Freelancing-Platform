/** Mirrors the backend response of GET /api/health. */
export interface HealthStatus {
  status: 'ok';
  database: 'ok' | 'down';
}
