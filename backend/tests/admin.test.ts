import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { disconnectUser } from '../src/lib/socket';
import { createAccessToken } from '../src/services/auth.service';

// The admin panel (spec §3.12, D-021). The dispute queue is tested in dispute.test.ts.

// Fake database: each test decides what Prisma "returns".
jest.mock('../src/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
      update: jest.fn(),
    },
    contract: { findMany: jest.fn(), count: jest.fn(), groupBy: jest.fn(), aggregate: jest.fn() },
    dispute: { count: jest.fn() },
    payment: { groupBy: jest.fn() },
  },
}));

// Fake sockets: we only check whose connections are closed.
jest.mock('../src/lib/socket', () => ({ emitToUsers: jest.fn(), disconnectUser: jest.fn() }));

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const app = createApp();

const FREELANCER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const EMPLOYER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_ADMIN_ID = '44444444-4444-4444-8444-444444444444';

function loginAs(role: 'FREELANCER' | 'EMPLOYER' | 'ADMIN', id: string) {
  db.user.findUnique.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}
const asAdmin = () => loginAs('ADMIN', ADMIN_ID);

/**
 * The users table for suspend: the logged-in admin (for requireAuth), and the target user
 * (for the service), or no target at all.
 */
function usersInDb(target: { role: string } | null) {
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    where.id === ADMIN_ID ? { id: ADMIN_ID, role: 'ADMIN', status: 'ACTIVE' } : target,
  );
  return { Authorization: `Bearer ${createAccessToken(ADMIN_ID)}` };
}

describe('GET /api/admin/overview', () => {
  it('counts users, contracts and open disputes, and the money (held = in − out − refunded − fees)', async () => {
    db.user.groupBy.mockResolvedValue([
      { role: 'FREELANCER', _count: { _all: 5 } },
      { role: 'EMPLOYER', _count: { _all: 3 } },
      { role: 'ADMIN', _count: { _all: 1 } },
    ]);
    db.user.count.mockResolvedValue(1);
    db.contract.groupBy.mockResolvedValue([
      { status: 'ACTIVE', _count: { _all: 2 } },
      { status: 'COMPLETED', _count: { _all: 4 } },
      { status: 'CANCELLED', _count: { _all: 2 } },
    ]);
    db.dispute.count.mockResolvedValue(2);
    db.payment.groupBy.mockResolvedValue([
      { type: 'CHARGE', status: 'SUCCEEDED', _sum: { amountCents: 500_000 } }, // $5,000 paid in
      { type: 'TRANSFER', status: 'SUCCEEDED', _sum: { amountCents: 270_000 } }, // $2,700 paid out
      { type: 'TRANSFER', status: 'FAILED', _sum: { amountCents: 54_000 } }, // tries: no money moved
      { type: 'REFUND', status: 'SUCCEEDED', _sum: { amountCents: 60_000 } }, // $600 back
      { type: 'REFUND', status: 'PENDING', _sum: { amountCents: 40_000 } }, // $400 still here
    ]);
    db.contract.aggregate.mockResolvedValue({ _sum: { freelancerFeeCents: 30_000 } });

    const response = await request(app).get('/api/admin/overview').set(asAdmin());

    expect(response.status).toBe(200);
    expect(db.user.count).toHaveBeenCalledWith({ where: { status: 'SUSPENDED' } });
    expect(db.dispute.count).toHaveBeenCalledWith({ where: { status: 'OPEN' } });
    expect(db.contract.aggregate).toHaveBeenCalledWith({
      where: { status: 'COMPLETED' }, // fees are earned when the freelancer is paid
      _sum: { freelancerFeeCents: true },
    });
    expect(response.body.overview).toEqual({
      users: { freelancers: 5, employers: 3, admins: 1, suspended: 1 },
      contracts: { ACTIVE: 2, COMPLETED: 4, CANCELLED: 2 },
      openDisputes: 2,
      money: {
        // $5,000 − $2,700 − $600 − $300 = $1,400: two active contracts ($1,000) + the
        // pending refund ($400), which hasn't left yet.
        heldInEscrowCents: 140_000,
        paidOutCents: 270_000,
        refundedCents: 60_000,
        refundsPendingCents: 40_000,
        feesEarnedCents: 30_000,
      },
    });
  });

  it('an empty platform: zeros, not errors', async () => {
    db.user.groupBy.mockResolvedValue([]);
    db.user.count.mockResolvedValue(0);
    db.contract.groupBy.mockResolvedValue([]);
    db.dispute.count.mockResolvedValue(0);
    db.payment.groupBy.mockResolvedValue([]);
    db.contract.aggregate.mockResolvedValue({ _sum: { freelancerFeeCents: null } });

    const response = await request(app).get('/api/admin/overview').set(asAdmin());

    expect(response.status).toBe(200);
    expect(response.body.overview.money).toEqual({
      heldInEscrowCents: 0,
      paidOutCents: 0,
      refundedCents: 0,
      refundsPendingCents: 0,
      feesEarnedCents: 0,
    });
  });
});

describe('GET /api/admin/users', () => {
  beforeEach(() => {
    db.user.findMany.mockResolvedValue([{ id: FREELANCER_ID, email: 'asha@example.com' }]);
    db.user.count.mockResolvedValue(45);
  });

  it('searches the name or the email (any case), filters by role, 20 per page', async () => {
    const response = await request(app)
      .get('/api/admin/users?search=%20Asha%20&role=FREELANCER&page=2')
      .set(asAdmin());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      users: [{ id: FREELANCER_ID, email: 'asha@example.com' }],
      page: 2,
      pageSize: 20,
      total: 45,
      totalPages: 3,
    });
    const { where, select, skip, take, orderBy } = db.user.findMany.mock.calls[0][0];
    expect(where).toEqual({
      role: 'FREELANCER',
      OR: [
        { fullName: { contains: 'Asha', mode: 'insensitive' } },
        { email: { contains: 'Asha', mode: 'insensitive' } },
      ],
    });
    expect([skip, take]).toEqual([20, 20]);
    expect(orderBy).toEqual({ createdAt: 'desc' });
    expect(select).toMatchObject({ email: true, status: true, role: true });
    expect(select).not.toHaveProperty('passwordHash');
    expect(db.user.count).toHaveBeenCalledWith({ where });
  });

  it('no filters: every user, page 1', async () => {
    await request(app).get('/api/admin/users?search=&role=').set(asAdmin());

    const { where, skip } = db.user.findMany.mock.calls[0][0];
    expect(where).toEqual({ role: undefined });
    expect(skip).toBe(0);
  });

  it.each(['role=BOSS', 'page=0', 'page=abc', `search=${'a'.repeat(101)}`])(
    '?%s: 400',
    async (query) => {
      const response = await request(app).get(`/api/admin/users?${query}`).set(asAdmin());

      expect(response.status).toBe(400);
      expect(db.user.findMany).not.toHaveBeenCalled();
    },
  );
});

describe('POST /api/admin/users/:id/suspend and /unsuspend', () => {
  it('suspend: SUSPENDED, and their open chat connections are closed at once', async () => {
    const headers = usersInDb({ role: 'FREELANCER' });
    db.user.update.mockResolvedValue({ id: FREELANCER_ID, status: 'SUSPENDED' });

    const response = await request(app)
      .post(`/api/admin/users/${FREELANCER_ID}/suspend`)
      .set(headers);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({ id: FREELANCER_ID, status: 'SUSPENDED' });
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: FREELANCER_ID },
      data: { status: 'SUSPENDED' },
      select: expect.objectContaining({ email: true, status: true }),
    });
    expect(disconnectUser).toHaveBeenCalledWith(FREELANCER_ID);
  });

  it('unsuspend: ACTIVE again, nobody is disconnected', async () => {
    const headers = usersInDb({ role: 'EMPLOYER' });
    db.user.update.mockResolvedValue({ id: EMPLOYER_ID, status: 'ACTIVE' });

    const response = await request(app)
      .post(`/api/admin/users/${EMPLOYER_ID}/unsuspend`)
      .set(headers);

    expect(response.status).toBe(200);
    expect(db.user.update.mock.calls[0][0].data).toEqual({ status: 'ACTIVE' });
    expect(disconnectUser).not.toHaveBeenCalled();
  });

  it("an admin can't be suspended (409); an unknown user or a bad id: 404", async () => {
    let headers = usersInDb({ role: 'ADMIN' });
    const admin = await request(app)
      .post(`/api/admin/users/${OTHER_ADMIN_ID}/suspend`)
      .set(headers);
    expect(admin.status).toBe(409);
    expect(admin.body.error.message).toBe("Admins can't be suspended");

    headers = usersInDb(null);
    const unknown = await request(app)
      .post(`/api/admin/users/${FREELANCER_ID}/suspend`)
      .set(headers);
    expect(unknown.status).toBe(404);

    const badId = await request(app).post('/api/admin/users/abc/suspend').set(headers);
    expect(badId.status).toBe(404);

    expect(db.user.update).not.toHaveBeenCalled();
    expect(disconnectUser).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/contracts', () => {
  it('filters by status, 20 per page, each with every payment and its Stripe id', async () => {
    db.contract.findMany.mockResolvedValue([]);
    db.contract.count.mockResolvedValue(0);

    const response = await request(app).get('/api/admin/contracts?status=DISPUTED').set(asAdmin());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      contracts: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 1,
    });
    const { where, select, skip, take } = db.contract.findMany.mock.calls[0][0];
    expect(where).toEqual({ status: 'DISPUTED' });
    expect([skip, take]).toEqual([0, 20]);
    expect(select.payments.select).toMatchObject({ stripeId: true, type: true, status: true });
    expect(select.employer.select).toHaveProperty('email', true);
    expect(select.dispute).toEqual({ select: { id: true, status: true, outcome: true } });
  });

  it('an unknown status: 400', async () => {
    const response = await request(app).get('/api/admin/contracts?status=NOPE').set(asAdmin());

    expect(response.status).toBe(400);
  });
});

describe('every admin route is for admins only', () => {
  it.each([
    ['get', '/api/admin/overview'],
    ['get', '/api/admin/users'],
    ['post', `/api/admin/users/${FREELANCER_ID}/suspend`],
    ['post', `/api/admin/users/${FREELANCER_ID}/unsuspend`],
    ['get', '/api/admin/contracts'],
  ] as const)('%s %s: 403 for employers and freelancers, 401 for visitors', async (method, url) => {
    const asEmployer = loginAs('EMPLOYER', EMPLOYER_ID);
    expect((await request(app)[method](url).set(asEmployer)).status).toBe(403);
    const asFreelancer = loginAs('FREELANCER', FREELANCER_ID);
    expect((await request(app)[method](url).set(asFreelancer)).status).toBe(403);
    expect((await request(app)[method](url)).status).toBe(401);

    expect(db.user.update).not.toHaveBeenCalled();
    expect(db.user.findMany).not.toHaveBeenCalled();
    expect(db.contract.findMany).not.toHaveBeenCalled();
  });
});
