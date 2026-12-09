export type DatabaseStatus = 'ok' | 'down';

export interface HealthStatusResponse {
  status: 'ok';
  database: DatabaseStatus;
}
