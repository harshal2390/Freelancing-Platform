import { Prisma } from '@prisma/client';
import request from 'supertest';
import Stripe from 'stripe';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { stripe } from '../src/lib/stripe';
import { createAccessToken } from '../src/services/auth.service';

// Disputes (spec §3.9, D-021): either side opens one, an admin decides once.

// Fake database. $transaction just runs the callback with the same fake client.
jest.mock('../src/lib/prisma', () => {
  const fake = {
    user: { findUnique: jest.fn() },
    job: { updateMany: jest.fn() },
    contract: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
    },
    dispute: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    payment: { count: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  fake.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(fake));
  return { prisma: fake };
});

// Fake Stripe: no money moves in tests.
const createTransfer = jest.spyOn(stripe.transfers, 'create');
const createRefund = jest.spyOn(stripe.refunds, 'create');

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const app = createApp();

const FREELANCER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const EMPLOYER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_ID = '44444444-4444-4444-8444-444444444444';
const JOB_ID = '55555555-5555-4555-8555-555555555555';
const CONTRACT_ID = '77777777-7777-4777-8777-777777777777';
const DISPUTE_ID = '99999999-9999-4999-8999-999999999999';

function loginAs(role: 'FREELANCER' | 'EMPLOYER' | 'ADMIN', id: string) {
  db.user.findUnique.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}
const asEmployer = () => loginAs('EMPLOYER', EMPLOYER_ID);
const asFreelancer = () => loginAs('FREELANCER', FREELANCER_ID);
const asAdmin = () => loginAs('ADMIN', ADMIN_ID);

/** A $600 contract (fee $60): the freelancer would get $540. */
const contract = (overrides: Record<string, unknown> = {}) => ({
  id: CONTRACT_ID,
  jobId: JOB_ID,
  employerId: EMPLOYER_ID,
  freelancerId: FREELANCER_ID,
  priceCents: 60_000,
  freelancerFeeCents: 6_000,
  status: 'ACTIVE',
  approvedAt: null as Date | null,
  ...overrides,
});
const charge = { type: 'CHARGE', status: 'SUCCEEDED', amountCents: 60_000, stripeId: 'pi_1' };

const REASON = '  The app crashes on start, and the freelancer stopped answering.  ';

function uniqueError() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {}); // failures are logged on purpose
  db.contract.updateMany.mockResolvedValue({ count: 1 });
  db.contract.findUniqueOrThrow.mockResolvedValue(contract({ status: 'DISPUTED' }));
  db.dispute.updateMany.mockResolvedValue({ count: 1 });
  db.payment.count.mockResolvedValue(0);
  createTransfer.mockResolvedValue({ id: 'tr_1' } as never);
  createRefund.mockResolvedValue({ id: 're_1', status: 'succeeded', amount: 60_000 } as never);
});

describe('POST /api/contracts/:id/dispute', () => {
  const open = (headers: Record<string, string>, body: object = { reason: REASON }) =>
    request(app).post(`/api/contracts/${CONTRACT_ID}/dispute`).set(headers).send(body);

  beforeEach(() => db.contract.findUnique.mockResolvedValue(contract()));

  it.each([
    ['the employer', 'EMPLOYER', EMPLOYER_ID, 'ACTIVE'],
    ['the employer', 'EMPLOYER', EMPLOYER_ID, 'DELIVERED'],
    ['the freelancer', 'FREELANCER', FREELANCER_ID, 'ACTIVE'],
    ['the freelancer', 'FREELANCER', FREELANCER_ID, 'DELIVERED'],
  ] as const)(
    '%s disputes a %s contract: DISPUTED (only if not approved) + the dispute, reason trimmed (201)',
    async (_who, role, id, status) => {
      db.contract.findUnique.mockResolvedValue(contract({ status }));

      const response = await open(loginAs(role, id));

      expect(response.status).toBe(201);
      expect(response.body.contract.status).toBe('DISPUTED');
      expect(db.contract.updateMany).toHaveBeenCalledWith({
        where: { approvedAt: null, id: CONTRACT_ID, status },
        data: { status: 'DISPUTED' },
      });
      expect(db.dispute.create).toHaveBeenCalledWith({
        data: { contractId: CONTRACT_ID, openedById: id, reason: REASON.trim() },
      });
    },
  );

  it.each([
    ['missing', {}],
    ['too short', { reason: 'It does not work.' }],
    ['only spaces around a short text', { reason: `   ${'a'.repeat(19)}   ` }],
    ['too long', { reason: 'a'.repeat(1001) }],
  ])('the reason is %s: 400, nothing saved', async (_name, body) => {
    const response = await open(asEmployer(), body);

    expect(response.status).toBe(400);
    expect(response.body.error.details.reason).toBeDefined();
    expect(db.contract.updateMany).not.toHaveBeenCalled();
    expect(db.dispute.create).not.toHaveBeenCalled();
  });

  it('approved (its payment is on its way): 409', async () => {
    db.contract.findUnique.mockResolvedValue(
      contract({ status: 'DELIVERED', approvedAt: new Date() }),
    );

    const response = await open(asEmployer());

    expect(response.status).toBe(409);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('approved at the same moment (E17): 0 rows → 409, no dispute saved', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 0 });

    const response = await open(asEmployer());

    expect(response.status).toBe(409);
    expect(db.dispute.create).not.toHaveBeenCalled();
  });

  it.each(['AWAITING_FUNDING', 'COMPLETED', 'CANCELLED', 'DISPUTED'])(
    'a %s contract: 409',
    async (status) => {
      db.contract.findUnique.mockResolvedValue(contract({ status }));

      const response = await open(asFreelancer());

      expect(response.status).toBe(409);
      expect(db.dispute.create).not.toHaveBeenCalled();
    },
  );

  it('a second dispute, ever: the unique contract refuses it (409)', async () => {
    db.dispute.create.mockRejectedValue(uniqueError());

    const response = await open(asEmployer());

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('This contract already had a dispute');
  });

  it("someone else's contract: 404; an admin: 403; a visitor: 401", async () => {
    expect((await open(loginAs('EMPLOYER', OTHER_ID))).status).toBe(404);
    expect((await open(asAdmin())).status).toBe(403);
    const visitor = await request(app)
      .post(`/api/contracts/${CONTRACT_ID}/dispute`)
      .send({ reason: REASON });
    expect(visitor.status).toBe(401);
    expect(db.dispute.create).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/disputes (the queue)', () => {
  it('open disputes by default, the oldest first', async () => {
    db.dispute.findMany.mockResolvedValue([{ id: DISPUTE_ID }]);

    const response = await request(app).get('/api/admin/disputes').set(asAdmin());

    expect(response.status).toBe(200);
    expect(response.body.disputes).toEqual([{ id: DISPUTE_ID }]);
    const { where, orderBy } = db.dispute.findMany.mock.calls[0][0];
    expect(where).toEqual({ status: 'OPEN' });
    expect(orderBy).toEqual({ createdAt: 'asc' });
  });

  it('?status=RESOLVED: the latest decided first; an unknown status: 400', async () => {
    db.dispute.findMany.mockResolvedValue([]);

    const resolved = await request(app).get('/api/admin/disputes?status=RESOLVED').set(asAdmin());
    expect(resolved.status).toBe(200);
    expect(db.dispute.findMany.mock.calls[0][0]).toMatchObject({
      where: { status: 'RESOLVED' },
      orderBy: { resolvedAt: 'desc' },
    });

    const bad = await request(app).get('/api/admin/disputes?status=NOPE').set(asAdmin());
    expect(bad.status).toBe(400);
  });
});

describe('GET /api/admin/disputes/:id (one case)', () => {
  it('everything to decide: the parties with their emails and every payment', async () => {
    db.dispute.findUnique.mockResolvedValue({ id: DISPUTE_ID, status: 'OPEN' });

    const response = await request(app).get(`/api/admin/disputes/${DISPUTE_ID}`).set(asAdmin());

    expect(response.status).toBe(200);
    expect(response.body.dispute).toEqual({ id: DISPUTE_ID, status: 'OPEN' });
    const { include } = db.dispute.findUnique.mock.calls[0][0].include.contract;
    expect(include.employer.select).toHaveProperty('email', true);
    expect(include.freelancer.select).toHaveProperty('email', true);
    expect(include.payments).toEqual({ orderBy: { createdAt: 'asc' } }); // with Stripe ids
  });

  it('an unknown dispute or a bad id: 404', async () => {
    db.dispute.findUnique.mockResolvedValue(null);

    expect(
      (await request(app).get(`/api/admin/disputes/${DISPUTE_ID}`).set(asAdmin())).status,
    ).toBe(404);
    expect((await request(app).get('/api/admin/disputes/abc').set(asAdmin())).status).toBe(404);
  });
});

describe('POST /api/admin/disputes/:id/decide', () => {
  const openDispute = {
    id: DISPUTE_ID,
    contractId: CONTRACT_ID,
    status: 'OPEN',
    contract: { id: CONTRACT_ID, jobId: JOB_ID },
  };
  const decide = (body: object, headers = asAdmin()) =>
    request(app).post(`/api/admin/disputes/${DISPUTE_ID}/decide`).set(headers).send(body);

  beforeEach(() => db.dispute.findUnique.mockResolvedValue(openDispute));

  it('RELEASE: the claim (OPEN → RESOLVED), then the payout: $540, DISPUTED → COMPLETED', async () => {
    db.contract.findFirst.mockResolvedValue({
      ...contract({ status: 'DISPUTED' }),
      freelancer: { freelancerProfile: { stripeAccountId: 'acct_freelancer' } },
    });

    const response = await decide({ outcome: 'RELEASE', note: '  The app works as agreed.  ' });

    expect(response.status).toBe(200);
    expect(db.dispute.updateMany).toHaveBeenCalledWith({
      where: { id: DISPUTE_ID, status: 'OPEN' },
      data: {
        status: 'RESOLVED',
        outcome: 'RELEASE',
        adminNote: 'The app works as agreed.',
        resolvedById: ADMIN_ID,
        resolvedAt: expect.any(Date),
      },
    });
    expect(createTransfer).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 54_000, destination: 'acct_freelancer' }),
      { idempotencyKey: `transfer-${CONTRACT_ID}-0` },
    );
    expect(db.contract.updateMany).toHaveBeenCalledWith({
      where: { id: CONTRACT_ID, status: 'DISPUTED' },
      data: { status: 'COMPLETED', completedAt: expect.any(Date) },
    });
    expect(createRefund).not.toHaveBeenCalled();
  });

  it('REFUND: one transaction (the claim + CANCELLED by the admin + the job), then $600 back', async () => {
    db.contract.findFirst.mockResolvedValue({
      ...contract({ status: 'CANCELLED' }),
      payments: [charge],
    });

    const response = await decide({ outcome: 'REFUND', note: '   ' });

    expect(response.status).toBe(200);
    expect(db.dispute.updateMany.mock.calls[0][0].data).toMatchObject({
      outcome: 'REFUND',
      adminNote: null, // only spaces = no note
    });
    const { where, data } = db.contract.updateMany.mock.calls[0][0];
    expect(where).toEqual({ id: CONTRACT_ID, status: 'DISPUTED' });
    expect(data).toMatchObject({ status: 'CANCELLED', cancelledById: ADMIN_ID });
    expect(db.job.updateMany).toHaveBeenCalledWith({
      where: { id: JOB_ID, status: 'IN_PROGRESS' },
      data: { status: 'CANCELLED' },
    });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(createRefund).toHaveBeenCalledWith(
      { payment_intent: 'pi_1', metadata: { contractId: CONTRACT_ID } },
      { idempotencyKey: `refund-${CONTRACT_ID}-0` },
    );
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('already decided: 409, no money moves', async () => {
    db.dispute.findUnique.mockResolvedValue({ ...openDispute, status: 'RESOLVED' });

    const response = await decide({ outcome: 'REFUND' });

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('This dispute is already decided');
    expect(db.dispute.updateMany).not.toHaveBeenCalled();
    expect(createRefund).not.toHaveBeenCalled();
  });

  it('two admins at the same moment (E20): the second claim changes 0 rows → 409, no money moves', async () => {
    db.dispute.updateMany.mockResolvedValue({ count: 0 });

    const response = await decide({ outcome: 'RELEASE' });

    expect(response.status).toBe(409);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('REFUND, but the contract is no longer DISPUTED: 409 (the transaction rolls back), no refund', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 0 });

    const response = await decide({ outcome: 'REFUND' });

    expect(response.status).toBe(409);
    expect(createRefund).not.toHaveBeenCalled();
  });

  it('Stripe refuses the payout: the decision stands (200), "Payout on hold" (FAILED row)', async () => {
    db.contract.findFirst.mockResolvedValue({
      ...contract({ status: 'DISPUTED' }),
      freelancer: { freelancerProfile: { stripeAccountId: 'acct_freelancer' } },
    });
    createTransfer.mockRejectedValue(
      new Stripe.errors.StripeInvalidRequestError({
        message: 'Insufficient funds in Stripe account',
        statusCode: 400,
      } as never),
    );

    const response = await decide({ outcome: 'RELEASE' });

    expect(response.status).toBe(200);
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({
      type: 'TRANSFER',
      status: 'FAILED',
    });
  });

  it.each([
    ['no outcome', {}],
    ['a split', { outcome: 'SPLIT' }],
    ['a note over 1000 characters', { outcome: 'RELEASE', note: 'a'.repeat(1001) }],
  ])('%s: 400, nothing decided', async (_name, body) => {
    const response = await decide(body);

    expect(response.status).toBe(400);
    expect(db.dispute.updateMany).not.toHaveBeenCalled();
  });
});

describe('the dispute routes are for admins only', () => {
  it.each([
    ['get', '/api/admin/disputes'],
    ['get', `/api/admin/disputes/${DISPUTE_ID}`],
    ['post', `/api/admin/disputes/${DISPUTE_ID}/decide`],
  ] as const)('%s %s: 403 for employers and freelancers, 401 for visitors', async (method, url) => {
    expect((await request(app)[method](url).set(asEmployer())).status).toBe(403);
    expect((await request(app)[method](url).set(asFreelancer())).status).toBe(403);
    expect((await request(app)[method](url)).status).toBe(401);
    expect(db.dispute.findMany).not.toHaveBeenCalled();
    expect(db.dispute.findUnique).not.toHaveBeenCalled();
  });
});
