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

describe('CORS (the live frontend is on another address)', () => {
  it('allows our own frontend (FRONTEND_URL)', async () => {
    const preflight = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:5173') // FRONTEND_URL in tests/setup/test-env.ts
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it("doesn't allow any other website", async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await request(app).get('/api/health').set('Origin', 'https://evil.example');

    // The browser blocks the page from reading the answer when this header doesn't name it.
    expect(response.headers['access-control-allow-origin']).not.toBe('https://evil.example');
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
