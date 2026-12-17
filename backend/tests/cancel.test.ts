import { Prisma } from '@prisma/client';
import request from 'supertest';
import Stripe from 'stripe';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { stripe } from '../src/lib/stripe';
import { createAccessToken } from '../src/services/auth.service';
import { refundContractPayment, runRefundCheck } from '../src/services/payout.service';

// Cancellation and refunds (spec §3.8, D-021).

// Fake database. $transaction just runs the callback with the same fake client.
jest.mock('../src/lib/prisma', () => {
  const fake = {
    user: { findUnique: jest.fn() },
    job: { updateMany: jest.fn() },
    contract: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
    },
    payment: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  fake.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(fake));
  return { prisma: fake };
});

// Fake Stripe: no money moves in tests. Every spy gets an answer in beforeEach.
const retrieveSession = jest.spyOn(stripe.checkout.sessions, 'retrieve');
const expireSession = jest.spyOn(stripe.checkout.sessions, 'expire');
const createRefund = jest.spyOn(stripe.refunds, 'create');
const retrieveRefund = jest.spyOn(stripe.refunds, 'retrieve');

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const app = createApp();

const FREELANCER_ID = '11111111-1111-4111-8111-111111111111';
const EMPLOYER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_ID = '44444444-4444-4444-8444-444444444444';
const JOB_ID = '55555555-5555-4555-8555-555555555555';
const CONTRACT_ID = '77777777-7777-4777-8777-777777777777';

function loginAs(role: 'FREELANCER' | 'EMPLOYER' | 'ADMIN', id: string) {
  db.user.findUnique.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}
const asEmployer = () => loginAs('EMPLOYER', EMPLOYER_ID);
const asFreelancer = () => loginAs('FREELANCER', FREELANCER_ID);

/** A $600 contract (fee $60). */
const contract = (overrides: Record<string, unknown> = {}) => ({
  id: CONTRACT_ID,
  jobId: JOB_ID,
  employerId: EMPLOYER_ID,
  freelancerId: FREELANCER_ID,
  priceCents: 60_000,
  freelancerFeeCents: 6_000,
  status: 'ACTIVE',
  checkoutSessionId: 'cs_1',
  approvedAt: null as Date | null,
  ...overrides,
});
const unfunded = (checkoutSessionId: string | null = null) =>
  contract({ status: 'AWAITING_FUNDING', checkoutSessionId });

/** The employer's escrow payment. */
const charge = { type: 'CHARGE', status: 'SUCCEEDED', amountCents: 60_000, stripeId: 'pi_1' };
/** A cancelled contract as refundContractPayment reads it: with its charge and refunds. */
const cancelledWith = (...payments: object[]) => ({
  ...contract({ status: 'CANCELLED' }),
  payments,
});

/** A Checkout Session Stripe says is paid, for our contract. */
const paidSession = {
  id: 'cs_1',
  status: 'complete',
  payment_status: 'paid',
  client_reference_id: CONTRACT_ID,
  amount_total: 60_000,
  currency: 'usd',
  payment_intent: { id: 'pi_1', status: 'succeeded' },
};

/** Stripe's definite "no" (saved with the key). */
function stripeRefusal() {
  return new Stripe.errors.StripeInvalidRequestError({
    message: 'Charge has a dispute',
    type: 'invalid_request_error',
    statusCode: 400,
  } as never);
}

const cancel = (headers: Record<string, string>) =>
  request(app).post(`/api/contracts/${CONTRACT_ID}/cancel`).set(headers);

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {}); // failures are logged on purpose
  db.contract.updateMany.mockResolvedValue({ count: 1 });
  db.contract.findFirst.mockResolvedValue(cancelledWith(charge));
  db.contract.findUniqueOrThrow.mockResolvedValue(contract({ status: 'CANCELLED' }));
  retrieveSession.mockResolvedValue({ id: 'cs_1', status: 'expired' } as never);
  expireSession.mockResolvedValue({ id: 'cs_1', status: 'expired' } as never);
  createRefund.mockResolvedValue({ id: 're_1', status: 'succeeded', amount: 60_000 } as never);
  retrieveRefund.mockResolvedValue({ id: 're_1', status: 'succeeded' } as never);
});

describe('POST /api/contracts/:id/cancel, before funding', () => {
  beforeEach(() => db.contract.findUnique.mockResolvedValue(unfunded()));

  it.each([
    ['the employer', 'EMPLOYER', EMPLOYER_ID],
    ['the freelancer', 'FREELANCER', FREELANCER_ID],
  ] as const)(
    '%s cancels: CANCELLED (when and who), the job too, no money moves',
    async (_who, role, id) => {
      const response = await cancel(loginAs(role, id));

      expect(response.status).toBe(200);
      expect(response.body.contract.status).toBe('CANCELLED');
      const { where, data } = db.contract.updateMany.mock.calls[0][0];
      expect(where).toEqual({
        checkoutSessionId: null,
        id: CONTRACT_ID,
        status: 'AWAITING_FUNDING',
      });
      expect(data).toEqual({
        status: 'CANCELLED',
        cancelledAt: expect.any(Date),
        cancelledById: id,
      });
      expect(db.job.updateMany).toHaveBeenCalledWith({
        where: { id: JOB_ID, status: 'IN_PROGRESS' },
        data: { status: 'CANCELLED' },
      });
      expect(retrieveSession).not.toHaveBeenCalled(); // no payment form was ever opened
      expect(createRefund).not.toHaveBeenCalled();
    },
  );

  it("an open payment form is expired first, so it can't be paid any more (E19)", async () => {
    db.contract.findUnique.mockResolvedValue(unfunded('cs_1'));
    retrieveSession.mockResolvedValue({ id: 'cs_1', status: 'open' } as never);

    const response = await cancel(asEmployer());

    expect(response.status).toBe(200);
    expect(expireSession).toHaveBeenCalledWith('cs_1');
    // Then cancelled, only if no new payment form was opened in the meantime.
    expect(db.contract.updateMany.mock.calls[0][0].where).toEqual({
      checkoutSessionId: 'cs_1',
      id: CONTRACT_ID,
      status: 'AWAITING_FUNDING',
    });
    expect(expireSession.mock.invocationCallOrder[0]).toBeLessThan(
      db.contract.updateMany.mock.invocationCallOrder[0],
    );
  });

  it('an expired payment form: nothing to expire, cancelled', async () => {
    db.contract.findUnique.mockResolvedValue(unfunded('cs_1'));

    const response = await cancel(asFreelancer());

    expect(response.status).toBe(200);
    expect(expireSession).not.toHaveBeenCalled();
    expect(db.contract.updateMany.mock.calls[0][0].data.status).toBe('CANCELLED');
  });

  it('paid a moment before: the contract is funded instead (CHARGE saved) and the cancel gets 409', async () => {
    db.contract.findUnique.mockResolvedValue(unfunded('cs_1'));
    retrieveSession.mockResolvedValue(paidSession as never);

    const response = await cancel(asFreelancer());

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('This contract was just paid, so it is funded now');
    // Only the funding happened: AWAITING_FUNDING → ACTIVE and the CHARGE row, never CANCELLED.
    expect(db.contract.updateMany).toHaveBeenCalledTimes(1);
    expect(db.contract.updateMany.mock.calls[0][0].data.status).toBe('ACTIVE');
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({
      type: 'CHARGE',
      stripeId: 'pi_1',
    });
  });

  it('paid between our read and the expire: the expire fails, the second read sees it paid → 409', async () => {
    db.contract.findUnique.mockResolvedValue(unfunded('cs_1'));
    retrieveSession
      .mockResolvedValueOnce({ id: 'cs_1', status: 'open' } as never)
      .mockResolvedValueOnce(paidSession as never);
    expireSession.mockRejectedValueOnce(stripeRefusal());

    const response = await cancel(asEmployer());

    expect(response.status).toBe(409);
    expect(db.contract.updateMany.mock.calls[0][0].data.status).toBe('ACTIVE');
    expect(db.contract.updateMany).toHaveBeenCalledTimes(1);
  });

  it('Stripe is down while the form is still open: 500 and nothing cancelled (never leave a payable form)', async () => {
    db.contract.findUnique.mockResolvedValue(unfunded('cs_1'));
    retrieveSession.mockResolvedValue({ id: 'cs_1', status: 'open' } as never);
    expireSession.mockRejectedValueOnce(
      new Stripe.errors.StripeAPIError({ message: 'oops', statusCode: 500 } as never),
    );

    const response = await cancel(asEmployer());

    expect(response.status).toBe(500);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('a bank payment is still processing: 409, nothing cancelled', async () => {
    db.contract.findUnique.mockResolvedValue(unfunded('cs_1'));
    retrieveSession.mockResolvedValue({
      id: 'cs_1',
      status: 'complete',
      payment_status: 'unpaid',
      payment_intent: { id: 'pi_1', status: 'processing' },
    } as never);

    const response = await cancel(asEmployer());

    expect(response.status).toBe(409);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('a new payment form was opened in the meantime: 0 rows → 409, the job stays', async () => {
    db.contract.findUnique.mockResolvedValue(unfunded('cs_1'));
    db.contract.updateMany.mockResolvedValue({ count: 0 });

    const response = await cancel(asEmployer());

    expect(response.status).toBe(409);
    expect(db.job.updateMany).not.toHaveBeenCalled();
  });
});

describe('POST /api/contracts/:id/cancel, after funding (the freelancer: full refund)', () => {
  beforeEach(() => db.contract.findUnique.mockResolvedValue(contract()));

  it.each(['ACTIVE', 'DELIVERED'])(
    'the freelancer cancels a %s contract: CANCELLED (only if not approved), the job too, $600 back',
    async (status) => {
      db.contract.findUnique.mockResolvedValue(contract({ status }));

      const response = await cancel(asFreelancer());

      expect(response.status).toBe(200);
      // 1. The claim: only while not approved (an approval at this moment wins otherwise).
      const { where, data } = db.contract.updateMany.mock.calls[0][0];
      expect(where).toEqual({ approvedAt: null, id: CONTRACT_ID, status });
      expect(data).toMatchObject({ status: 'CANCELLED', cancelledById: FREELANCER_ID });
      expect(db.job.updateMany).toHaveBeenCalledWith({
        where: { id: JOB_ID, status: 'IN_PROGRESS' },
        data: { status: 'CANCELLED' },
      });
      // 2. The refund: the full price back to the employer's card, with the first key.
      expect(db.contract.findFirst.mock.calls[0][0].where).toEqual({
        id: CONTRACT_ID,
        status: 'CANCELLED',
      });
      expect(createRefund).toHaveBeenCalledWith(
        { payment_intent: 'pi_1', metadata: { contractId: CONTRACT_ID } },
        { idempotencyKey: `refund-${CONTRACT_ID}-0` },
      );
      expect(db.payment.create).toHaveBeenCalledWith({
        data: {
          contractId: CONTRACT_ID,
          type: 'REFUND',
          status: 'SUCCEEDED',
          amountCents: 60_000, // the books: refund = charge
          stripeId: 're_1',
        },
      });
    },
  );

  it('the employer of a funded contract: 403 "open a dispute instead", nothing changes', async () => {
    const response = await cancel(asEmployer());

    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe(
      'Only the freelancer can cancel a funded contract. Open a dispute instead.',
    );
    expect(db.contract.updateMany).not.toHaveBeenCalled();
    expect(createRefund).not.toHaveBeenCalled();
  });

  it('approved (by the employer or the auto-release): 409, no refund', async () => {
    db.contract.findUnique.mockResolvedValue(
      contract({ status: 'DELIVERED', approvedAt: new Date() }),
    );

    const response = await cancel(asFreelancer());

    expect(response.status).toBe(409);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
    expect(createRefund).not.toHaveBeenCalled();
  });

  it('an approval or the auto-release won at the same moment (E17): 0 rows → 409, no refund', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 0 });

    const response = await cancel(asFreelancer());

    expect(response.status).toBe(409);
    expect(db.job.updateMany).not.toHaveBeenCalled();
    expect(createRefund).not.toHaveBeenCalled();
  });

  it.each(['COMPLETED', 'CANCELLED', 'DISPUTED'])(
    'a %s contract: 409 for both sides',
    async (status) => {
      db.contract.findUnique.mockResolvedValue(contract({ status }));

      expect((await cancel(asEmployer())).status).toBe(409);
      expect((await cancel(asFreelancer())).status).toBe(409);
      expect(db.contract.updateMany).not.toHaveBeenCalled();
    },
  );

  it("someone else's contract: 404; an admin: 403; a visitor: 401", async () => {
    expect((await cancel(loginAs('FREELANCER', OTHER_ID))).status).toBe(404);
    expect((await cancel(loginAs('ADMIN', OTHER_ID))).status).toBe(403);
    expect((await request(app).post(`/api/contracts/${CONTRACT_ID}/cancel`)).status).toBe(401);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('too little available balance (E18): CANCELLED now, the refund is PENDING (Stripe finishes it)', async () => {
    createRefund.mockResolvedValue({ id: 're_1', status: 'pending', amount: 60_000 } as never);

    const response = await cancel(asFreelancer());

    expect(response.status).toBe(200);
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({
      type: 'REFUND',
      status: 'PENDING',
      stripeId: 're_1',
    });
  });

  it('Stripe refuses the refund: still 200 and CANCELLED, "Refund on hold" (FAILED row)', async () => {
    createRefund.mockRejectedValue(stripeRefusal());

    const response = await cancel(asFreelancer());

    expect(response.status).toBe(200);
    expect(db.payment.create).toHaveBeenCalledWith({
      data: {
        contractId: CONTRACT_ID,
        type: 'REFUND',
        status: 'FAILED',
        amountCents: 60_000,
        stripeId: null,
      },
    });
  });
});

describe('refundContractPayment (one refund, safe to run twice)', () => {
  const failedRefund = { type: 'REFUND', status: 'FAILED', amountCents: 60_000, stripeId: null };

  it('a retry after 1 failed refund uses the next key (refund-<id>-1)', async () => {
    db.contract.findFirst.mockResolvedValue(cancelledWith(charge, failedRefund));

    await expect(refundContractPayment(CONTRACT_ID)).resolves.toBe('refunded');
    expect(createRefund.mock.calls[0][1]).toEqual({ idempotencyKey: `refund-${CONTRACT_ID}-1` });
  });

  it.each(['SUCCEEDED', 'PENDING'])(
    'a refund already %s: skipped, never a second refund',
    async (status) => {
      db.contract.findFirst.mockResolvedValue(
        cancelledWith(charge, failedRefund, { ...failedRefund, status, stripeId: 're_1' }),
      );

      await expect(refundContractPayment(CONTRACT_ID)).resolves.toBe('skipped');
      expect(createRefund).not.toHaveBeenCalled();
    },
  );

  it('never funded (no charge), or not CANCELLED: skipped, nothing to give back', async () => {
    db.contract.findFirst.mockResolvedValueOnce(cancelledWith()).mockResolvedValueOnce(null);

    await expect(refundContractPayment(CONTRACT_ID)).resolves.toBe('skipped');
    await expect(refundContractPayment(CONTRACT_ID)).resolves.toBe('skipped');
    expect(createRefund).not.toHaveBeenCalled();
  });

  it('two callers at the same moment: the same re_ id, the second save hits the unique index', async () => {
    db.payment.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(refundContractPayment(CONTRACT_ID)).resolves.toBe('skipped');
  });

  it.each([
    ['a lost connection', new Stripe.errors.StripeConnectionError({ message: 'timeout' } as never)],
    [
      '409: the other path uses the same key right now',
      new Stripe.errors.StripeIdempotencyError({ message: 'in use', statusCode: 409 } as never),
    ],
    [
      'a Stripe 500',
      new Stripe.errors.StripeAPIError({ message: 'oops', statusCode: 500 } as never),
    ],
  ])('%s: no FAILED row, so the next try reuses the same key', async (_name, error) => {
    createRefund.mockRejectedValueOnce(error);

    await expect(refundContractPayment(CONTRACT_ID)).resolves.toBe('failed');
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it('Stripe answers "failed" at once: a FAILED row with its re_ id (the next try uses a new key)', async () => {
    createRefund.mockResolvedValue({ id: 're_1', status: 'failed', amount: 60_000 } as never);

    await expect(refundContractPayment(CONTRACT_ID)).resolves.toBe('failed');
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({
      status: 'FAILED',
      stripeId: 're_1',
    });
  });
});

describe('runRefundCheck (the scheduled check)', () => {
  it('re-reads pending refunds: succeeded → SUCCEEDED, failed → FAILED, still pending → unchanged', async () => {
    db.payment.findMany.mockResolvedValue([
      { id: 'p-1', stripeId: 're_1' },
      { id: 'p-2', stripeId: 're_2' },
      { id: 'p-3', stripeId: 're_3' },
    ]);
    const stripeSays: Record<string, string> = {
      re_1: 'succeeded',
      re_2: 'failed',
      re_3: 'pending',
    };
    retrieveRefund.mockImplementation((async (id: string) => ({
      id,
      status: stripeSays[id],
    })) as never);
    db.contract.findMany.mockResolvedValue([]);

    const results = await runRefundCheck();

    expect(db.payment.findMany).toHaveBeenCalledWith({
      where: { type: 'REFUND', status: 'PENDING', stripeId: { not: null } },
      select: { id: true, stripeId: true },
    });
    expect(db.payment.updateMany).toHaveBeenCalledTimes(2);
    expect(db.payment.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-1', status: 'PENDING' },
      data: { status: 'SUCCEEDED' },
    });
    expect(db.payment.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-2', status: 'PENDING' },
      data: { status: 'FAILED' },
    });
    expect(results).toEqual({ refunded: 1, pending: 0, failed: 1, skipped: 0 });
  });

  it('refunds every cancelled contract whose money has not started back (never tried, or refused)', async () => {
    db.payment.findMany.mockResolvedValue([]);
    db.contract.findMany.mockResolvedValue([{ id: CONTRACT_ID }]);

    const results = await runRefundCheck();

    expect(db.contract.findMany).toHaveBeenCalledWith({
      where: {
        status: 'CANCELLED',
        payments: {
          some: { type: 'CHARGE', status: 'SUCCEEDED' },
          none: { type: 'REFUND', status: { in: ['SUCCEEDED', 'PENDING'] } },
        },
      },
      select: { id: true },
    });
    expect(createRefund).toHaveBeenCalledTimes(1);
    expect(results).toEqual({ refunded: 1, pending: 0, failed: 0, skipped: 0 });
  });

  it('each refund and each contract on its own: one error does not stop the others', async () => {
    db.payment.findMany.mockResolvedValue([
      { id: 'p-1', stripeId: 're_1' },
      { id: 'p-2', stripeId: 're_2' },
    ]);
    retrieveRefund
      .mockRejectedValueOnce(new Error('network hiccup'))
      .mockResolvedValueOnce({ id: 're_2', status: 'succeeded' } as never);
    db.contract.findMany.mockResolvedValue([{ id: 'c-1' }, { id: 'c-2' }]);
    db.contract.findFirst
      .mockRejectedValueOnce(new Error('database hiccup'))
      .mockResolvedValueOnce(cancelledWith(charge));

    const results = await runRefundCheck();

    expect(db.payment.updateMany).toHaveBeenCalledTimes(1); // re_2 only
    expect(createRefund).toHaveBeenCalledTimes(1); // c-2 only
    expect(results).toEqual({ refunded: 2, pending: 0, failed: 1, skipped: 0 });
  });
});
