import request from 'supertest';
import { createApp } from '../src/app';
import { checkDatabaseConnection } from '../src/services/health.service';

// Replace the real DB check with a fake, so these tests don't need PostgreSQL running.
jest.mock('../src/services/health.service', () => ({
  checkDatabaseConnection: jest.fn(),
}));

const mockedCheckDatabaseConnection = jest.mocked(checkDatabaseConnection);
const app = createApp();

describe('GET /api/health', () => {
  it('returns 200 when the database is reachable', async () => {
    mockedCheckDatabaseConnection.mockResolvedValue('ok');

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'ok' });
  });

  it('returns 503 when the database is down', async () => {
    mockedCheckDatabaseConnection.mockResolvedValue('down');

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'ok', database: 'down' });
  });
});

describe('unknown routes', () => {
  it('returns a JSON 404', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { message: 'Route not found: GET /api/does-not-exist' },
    });
  });
});
