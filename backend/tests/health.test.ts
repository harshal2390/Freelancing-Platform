import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';

// Fake database, so these tests don't need PostgreSQL running.
jest.mock('../src/lib/prisma', () => ({ prisma: { $queryRaw: jest.fn() } }));

const queryRaw = prisma.$queryRaw as unknown as jest.Mock;
const app = createApp();

describe('GET /api/health', () => {
  it('returns 200 when the database is reachable', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'ok' });
  });

  it('returns 503 when the database is down', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    queryRaw.mockRejectedValue(new Error('connection refused'));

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
