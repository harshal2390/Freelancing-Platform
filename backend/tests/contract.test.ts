import { Prisma } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { stripe } from '../src/lib/stripe';
import { createAccessToken } from '../src/services/auth.service';
import {
  calculateFreelancerFeeCents,
  changeContractStatus,
} from '../src/services/contract.service';

// Fake database. $transaction just runs the callback with the same fake client.
jest.mock('../src/lib/prisma', () => {
  const fake = {
    user: { findUnique: jest.fn() },
    job: { updateMany: jest.fn(), count: jest.fn() },
    bid: { findUnique: jest.fn(), updateMany: jest.fn(), count: jest.fn() },
    freelancerProfile: { findUnique: jest.fn() },
    message: { count: jest.fn() },
    contract: {
      count: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
    },
    payment: { create: jest.fn(), findUnique: jest.fn(), aggregate: jest.fn() },
    processedStripeEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  fake.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(fake));
  return { prisma: fake };
});

// Fake Stripe network calls. The webhook signature check (stripe.webhooks) stays real.
const createSession = jest.spyOn(stripe.checkout.sessions, 'create');
const retrieveSession = jest.spyOn(stripe.checkout.sessions, 'retrieve');

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const app = createApp();

const FREELANCER_ID = '11111111-1111-4111-8111-111111111111';
const EMPLOYER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_EMPLOYER_ID = '44444444-4444-4444-8444-444444444444';
const JOB_ID = '55555555-5555-4555-8555-555555555555';
const BID_ID = '66666666-6666-4666-8666-666666666666';
const CONTRACT_ID = '77777777-7777-4777-8777-777777777777';
const WEBHOOK_SECRET = 'whsec_test_secret'; // same as tests/setup/test-env.ts
const DAY_MS = 24 * 60 * 60 * 1000;

/** Pretends this user is logged in (requireAuth reads the user from the DB). */
function loginAs(role: 'FREELANCER' | 'EMPLOYER' | 'ADMIN', id: string) {
  db.user.findUnique.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}
const asEmployer = () => loginAs('EMPLOYER', EMPLOYER_ID);
const asFreelancer = () => loginAs('FREELANCER', FREELANCER_ID);

const pendingBid = {
  id: BID_ID,
  jobId: JOB_ID,
  freelancerId: FREELANCER_ID,
  priceCents: 60_000,
  deliveryDays: 15,
  status: 'PENDING',
  job: { employerId: EMPLOYER_ID },
};

const awaitingContract = {
  id: CONTRACT_ID,
  jobId: JOB_ID,
  bidId: BID_ID,
  employerId: EMPLOYER_ID,
  freelancerId: FREELANCER_ID,
  priceCents: 60_000,
  freelancerFeeCents: 6_000,
  deliveryDays: 15,
  status: 'AWAITING_FUNDING',
  checkoutSessionId: null as string | null,
  job: { title: 'Recommend similar products' },
  employer: { email: 'boss@example.com' },
};

/** A Checkout Session as Stripe sends it (retrieve or webhook): paid, for our contract. */
function paidSession(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cs_test_paid',
    object: 'checkout.session',
    status: 'complete',
    payment_status: 'paid',
    client_reference_id: CONTRACT_ID,
    amount_total: 60_000,
    currency: 'usd',
    payment_intent: 'pi_123',
    ...overrides,
  };
}

function uniqueError() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

describe('fee maths (spec §3.7: 10% of the price, rounded to the nearest cent)', () => {
  it.each([
    [100_000, 10_000], // $1,000 → $100
    [75_050, 7_505], // $750.50 → $75.05
    [505, 51], // $5.05 → $0.505 → $0.51
    [999, 100], // $9.99 → $0.999 → $1.00
  ])('price %i cents → fee %i cents', (priceCents, feeCents) => {
    expect(calculateFreelancerFeeCents(priceCents)).toBe(feeCents);
  });

  it('uses the percent it is given (PLATFORM_FEE_PERCENT)', () => {
    expect(calculateFreelancerFeeCents(60_000, 0)).toBe(0);
    expect(calculateFreelancerFeeCents(60_000, 15)).toBe(9_000);
  });
});

describe('POST /api/contracts (hire)', () => {
  beforeEach(() => {
    db.bid.findUnique.mockResolvedValue(pendingBid);
    db.job.updateMany.mockResolvedValue({ count: 1 });
    db.bid.updateMany.mockResolvedValue({ count: 1 });
    db.contract.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: CONTRACT_ID, status: 'AWAITING_FUNDING', ...data }),
    );
  });

  const hire = (headers = asEmployer()) =>
    request(app).post('/api/contracts').set(headers).send({ bidId: BID_ID });

  it('one transaction: job → IN_PROGRESS, bid → ACCEPTED, others → REJECTED, contract (201)', async () => {
    const response = await hire();

    expect(response.status).toBe(201);
    expect(db.job.updateMany).toHaveBeenCalledWith({
      where: { id: JOB_ID, status: 'OPEN' },
      data: { status: 'IN_PROGRESS' },
    });
    expect(db.bid.updateMany.mock.calls[0][0]).toEqual({
      where: { id: BID_ID, status: 'PENDING' },
      data: { status: 'ACCEPTED' },
    });
    expect(db.bid.updateMany.mock.calls[1][0]).toEqual({
      where: { jobId: JOB_ID, status: 'PENDING' },
      data: { status: 'REJECTED' },
    });
    const { data, omit } = db.contract.create.mock.calls[0][0];
    expect(data).toEqual({
      jobId: JOB_ID,
      bidId: BID_ID,
      employerId: EMPLOYER_ID,
      freelancerId: FREELANCER_ID,
      priceCents: 60_000,
      freelancerFeeCents: 6_000, // 10%, saved at hire
      deliveryDays: 15,
    });
    expect(omit).toEqual({ checkoutSessionId: true }); // never sent to the browser
    // The job goes first: that locks its row, so a second hire waits and then changes 0 rows.
    expect(db.job.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      db.bid.updateMany.mock.invocationCallOrder[0],
    );
    expect(response.body.contract.id).toBe(CONTRACT_ID);
  });

  it('409 when someone was hired a moment before (the job update changes 0 rows)', async () => {
    db.job.updateMany.mockResolvedValue({ count: 0 });
    const response = await hire();

    expect(response.status).toBe(409);
    expect(db.bid.updateMany).not.toHaveBeenCalled();
    expect(db.contract.create).not.toHaveBeenCalled();
  });

  it('409 when the bid was withdrawn a moment before (the bid update changes 0 rows)', async () => {
    db.bid.updateMany.mockResolvedValueOnce({ count: 0 });
    const response = await hire();

    expect(response.status).toBe(409);
    expect(db.contract.create).not.toHaveBeenCalled();
  });

  it('409 when the bid is not pending any more, before any write', async () => {
    db.bid.findUnique.mockResolvedValue({ ...pendingBid, status: 'REJECTED' });
    const response = await hire();

    expect(response.status).toBe(409);
    expect(db.job.updateMany).not.toHaveBeenCalled();
  });

  it('409 if the database refuses a second contract for the job (unique index)', async () => {
    db.contract.create.mockRejectedValue(uniqueError());
    const response = await hire();
    expect(response.status).toBe(409);
  });

  it('404 for a bid on another employer’s job, or a bid that does not exist', async () => {
    const notMine = await hire(loginAs('EMPLOYER', OTHER_EMPLOYER_ID));
    expect(notMine.status).toBe(404);

    db.bid.findUnique.mockResolvedValue(null);
    const missing = await hire();
    expect(missing.status).toBe(404);
    expect(db.job.updateMany).not.toHaveBeenCalled();
  });

  it('employers only (403 freelancer, 401 logged out), and a valid bidId (400)', async () => {
    expect((await hire(asFreelancer())).status).toBe(403);
    expect((await request(app).post('/api/contracts').send({ bidId: BID_ID })).status).toBe(401);

    const badId = await request(app).post('/api/contracts').set(asEmployer()).send({ bidId: 'x' });
    expect(badId.status).toBe(400);
    expect(badId.body.error.details).toHaveProperty('bidId');
  });
});

describe('GET /api/contracts', () => {
  beforeEach(() => db.contract.findMany.mockResolvedValue([]));

  it('an employer gets only their own contracts, filtered by status', async () => {
    const response = await request(app).get('/api/contracts?status=ACTIVE').set(asEmployer());

    expect(response.status).toBe(200);
    expect(db.contract.findMany.mock.calls[0][0].where).toEqual({
      employerId: EMPLOYER_ID,
      status: { in: ['ACTIVE'] },
    });
  });

  it('several statuses separated by commas (the Active tab: ACTIVE,DELIVERED)', async () => {
    const response = await request(app)
      .get('/api/contracts?status=ACTIVE,DELIVERED')
      .set(asEmployer());

    expect(response.status).toBe(200);
    expect(db.contract.findMany.mock.calls[0][0].where.status).toEqual({
      in: ['ACTIVE', 'DELIVERED'],
    });
  });

  it('a freelancer gets only their own; no email, Stripe id or session id is selected', async () => {
    const response = await request(app).get('/api/contracts').set(asFreelancer());

    expect(response.status).toBe(200);
    const { where, include, omit } = db.contract.findMany.mock.calls[0][0];
    expect(where).toEqual({ freelancerId: FREELANCER_ID, status: undefined });
    expect(omit).toEqual({ checkoutSessionId: true });
    expect(include.employer.select).not.toHaveProperty('email');
    expect(include.freelancer.select).not.toHaveProperty('email');
    expect(include.freelancer.select.freelancerProfile.select).toEqual({ location: true });
    // Only the latest payout or refund try, without its Stripe id (D-020, D-021).
    expect(include.payments).toMatchObject({
      where: { type: { in: ['TRANSFER', 'REFUND'] } },
      take: 1,
    });
    expect(include.payments.select).not.toHaveProperty('stripeId');
    // The dispute, without who decided it (only admins see that).
    expect(include.dispute.select).toMatchObject({ reason: true, outcome: true, adminNote: true });
    expect(include.dispute.select).not.toHaveProperty('resolvedById');
  });

  it('400 for an unknown status, 403 for an admin', async () => {
    const badStatus = await request(app).get('/api/contracts?status=NOPE').set(asEmployer());
    expect(badStatus.status).toBe(400);
    const oneBad = await request(app).get('/api/contracts?status=ACTIVE,NOPE').set(asEmployer());
    expect(oneBad.status).toBe(400);

    const admin = await request(app).get('/api/contracts').set(loginAs('ADMIN', EMPLOYER_ID));
    expect(admin.status).toBe(403);
  });
});

describe('GET /api/contracts/:id', () => {
  beforeEach(() => db.contract.findUnique.mockResolvedValue(awaitingContract));

  it('the employer and the freelancer of the contract can open it', async () => {
    const employer = await request(app).get(`/api/contracts/${CONTRACT_ID}`).set(asEmployer());
    const freelancer = await request(app).get(`/api/contracts/${CONTRACT_ID}`).set(asFreelancer());

    expect(employer.status).toBe(200);
    expect(freelancer.status).toBe(200);
    expect(db.contract.findUnique.mock.calls[0][0].omit).toEqual({ checkoutSessionId: true });
  });

  it('404 for anyone else (we don’t reveal that it exists), and for a bad id', async () => {
    const stranger = await request(app)
      .get(`/api/contracts/${CONTRACT_ID}`)
      .set(loginAs('EMPLOYER', OTHER_EMPLOYER_ID));
    expect(stranger.status).toBe(404);

    const badId = await request(app).get('/api/contracts/abc').set(asEmployer());
    expect(badId.status).toBe(404);
  });
});

describe('POST /api/contracts/:id/checkout (fund escrow)', () => {
  beforeEach(() => {
    db.contract.findUnique.mockResolvedValue(awaitingContract);
    db.contract.updateMany.mockResolvedValue({ count: 1 });
    createSession.mockResolvedValue({
      id: 'cs_test_new',
      client_secret: 'cs_test_new_secret_abc',
    } as never);
  });

  const startCheckout = (headers = asEmployer()) =>
    request(app).post(`/api/contracts/${CONTRACT_ID}/checkout`).set(headers);

  it('creates a Checkout Session for the Payment Element, priced from our DB', async () => {
    const response = await startCheckout();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ clientSecret: 'cs_test_new_secret_abc' });

    const [params, options] = createSession.mock.calls[0];
    expect(params).toMatchObject({
      ui_mode: 'elements',
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: 60_000 } }],
      customer_email: 'boss@example.com',
      client_reference_id: CONTRACT_ID,
      payment_intent_data: { transfer_group: CONTRACT_ID },
      return_url: `http://localhost:5173/contracts/${CONTRACT_ID}?payment=return`,
    });
    expect(params).not.toHaveProperty('payment_method_types'); // the Dashboard decides
    // A double click sends the same key, so Stripe returns the same session.
    expect(options).toEqual({ idempotencyKey: `checkout-${CONTRACT_ID}-first` });
    // Saved only while still awaiting funding (a cancel at the same moment wins, D-021).
    expect(db.contract.updateMany).toHaveBeenCalledWith({
      where: { id: CONTRACT_ID, status: 'AWAITING_FUNDING' },
      data: { checkoutSessionId: 'cs_test_new' },
    });
  });

  it('cancelled while the session was being made: 409, and its client secret is never sent', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 0 });

    const response = await startCheckout();

    expect(response.status).toBe(409);
    expect(response.body).not.toHaveProperty('clientSecret');
  });

  it('reuses the saved session while it is open (no second session)', async () => {
    db.contract.findUnique.mockResolvedValue({ ...awaitingContract, checkoutSessionId: 'cs_old' });
    retrieveSession.mockResolvedValue({
      id: 'cs_old',
      status: 'open',
      client_secret: 'cs_old_secret',
    } as never);

    const response = await startCheckout();

    expect(response.body).toEqual({ clientSecret: 'cs_old_secret' });
    expect(createSession).not.toHaveBeenCalled();
  });

  it('makes a new session after the saved one expired, with a new idempotency key', async () => {
    db.contract.findUnique.mockResolvedValue({ ...awaitingContract, checkoutSessionId: 'cs_old' });
    retrieveSession.mockResolvedValue({ id: 'cs_old', status: 'expired' } as never);

    const response = await startCheckout();

    expect(response.status).toBe(200);
    expect(createSession.mock.calls[0][1]).toEqual({
      idempotencyKey: `checkout-${CONTRACT_ID}-cs_old`,
    });
  });

  it('Stripe says the saved session is paid: funds the contract now and answers 409', async () => {
    db.contract.findUnique.mockResolvedValue({ ...awaitingContract, checkoutSessionId: 'cs_paid' });
    retrieveSession.mockResolvedValue(
      paidSession({ payment_intent: { id: 'pi_123', status: 'succeeded' } }) as never,
    );
    db.contract.updateMany.mockResolvedValue({ count: 1 });

    const response = await startCheckout();

    expect(response.status).toBe(409);
    expect(db.contract.updateMany).toHaveBeenCalled();
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({ stripeId: 'pi_123' });
    expect(createSession).not.toHaveBeenCalled();
  });

  it('409 while a bank payment is still processing (no second session)', async () => {
    db.contract.findUnique.mockResolvedValue({ ...awaitingContract, checkoutSessionId: 'cs_bank' });
    retrieveSession.mockResolvedValue({
      id: 'cs_bank',
      status: 'complete',
      payment_status: 'unpaid',
      payment_intent: { id: 'pi_bank', status: 'processing' },
    } as never);

    const response = await startCheckout();

    expect(response.status).toBe(409);
    expect(createSession).not.toHaveBeenCalled();
  });

  it('only the employer, only their contract, only while awaiting funding (403/404/409)', async () => {
    expect((await startCheckout(asFreelancer())).status).toBe(403);
    expect((await startCheckout(loginAs('EMPLOYER', OTHER_EMPLOYER_ID))).status).toBe(404);

    db.contract.findUnique.mockResolvedValue({ ...awaitingContract, status: 'ACTIVE' });
    expect((await startCheckout()).status).toBe(409);
    expect(createSession).not.toHaveBeenCalled();
  });
});

describe('POST /api/contracts/:id/refresh-payment (re-check after paying)', () => {
  beforeEach(() => {
    db.contract.findUnique.mockResolvedValue({ ...awaitingContract, checkoutSessionId: 'cs_paid' });
    db.contract.updateMany.mockResolvedValue({ count: 1 });
    db.contract.findUniqueOrThrow.mockResolvedValue({ ...awaitingContract, status: 'ACTIVE' });
  });

  const refresh = () =>
    request(app).post(`/api/contracts/${CONTRACT_ID}/refresh-payment`).set(asEmployer());

  it('paid at Stripe: ACTIVE, due = funded + delivery days, one CHARGE payment row', async () => {
    retrieveSession.mockResolvedValue(paidSession() as never);

    const response = await refresh();

    expect(response.status).toBe(200);
    expect(retrieveSession).toHaveBeenCalledWith('cs_paid');
    const { where, data } = db.contract.updateMany.mock.calls[0][0];
    // Conditional update: only a contract that is still awaiting funding can be funded.
    expect(where).toEqual({ id: CONTRACT_ID, status: 'AWAITING_FUNDING' });
    expect(data.status).toBe('ACTIVE');
    expect(data.dueAt.getTime() - data.fundedAt.getTime()).toBe(15 * DAY_MS);
    expect(db.payment.create).toHaveBeenCalledWith({
      data: {
        contractId: CONTRACT_ID,
        type: 'CHARGE',
        status: 'SUCCEEDED',
        amountCents: 60_000,
        stripeId: 'pi_123',
      },
    });
    expect(response.body.contract.status).toBe('ACTIVE');
  });

  it('not paid yet (e.g. a declined card): nothing changes', async () => {
    retrieveSession.mockResolvedValue(
      paidSession({ status: 'open', payment_status: 'unpaid', payment_intent: null }) as never,
    );

    const response = await refresh();

    expect(response.status).toBe(200);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('a payment whose amount does not match the contract is not accepted', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    retrieveSession.mockResolvedValue(paidSession({ amount_total: 100 }) as never);

    await refresh();

    expect(db.contract.updateMany).not.toHaveBeenCalled();
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it('no payment started yet: no Stripe call', async () => {
    db.contract.findUnique.mockResolvedValue(awaitingContract);

    const response = await refresh();

    expect(response.status).toBe(200);
    expect(retrieveSession).not.toHaveBeenCalled();
  });
});

describe('POST /api/stripe/webhook (checkout events)', () => {
  /** Sends an event signed with our webhook secret, exactly like Stripe does. */
  function sendSigned(type: string, session: object, id = 'evt_checkout_1') {
    const payload = JSON.stringify({ id, object: 'event', type, data: { object: session } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
    return request(app)
      .post('/api/stripe/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload);
  }

  beforeEach(() => {
    db.contract.findUnique.mockResolvedValue(awaitingContract);
    db.contract.updateMany.mockResolvedValue({ count: 1 });
  });

  it('checkout.session.completed and paid: saves the event, funds the contract, saves the charge', async () => {
    const response = await sendSigned('checkout.session.completed', paidSession());

    expect(response.status).toBe(200);
    expect(db.processedStripeEvent.create).toHaveBeenCalledWith({
      data: { id: 'evt_checkout_1', type: 'checkout.session.completed' },
    });
    expect(db.contract.updateMany.mock.calls[0][0].where).toEqual({
      id: CONTRACT_ID,
      status: 'AWAITING_FUNDING',
    });
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({
      type: 'CHARGE',
      amountCents: 60_000,
      stripeId: 'pi_123',
    });
  });

  it('completed but unpaid (a bank debit still processing): recorded, nothing funded', async () => {
    const response = await sendSigned(
      'checkout.session.completed',
      paidSession({ payment_status: 'unpaid' }),
    );

    expect(response.status).toBe(200);
    expect(db.processedStripeEvent.create).toHaveBeenCalled();
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('checkout.session.async_payment_succeeded (the bank debit cleared): funds it', async () => {
    const response = await sendSigned(
      'checkout.session.async_payment_succeeded',
      paidSession(),
      'evt_checkout_2',
    );

    expect(response.status).toBe(200);
    expect(db.payment.create).toHaveBeenCalled();
  });

  it('already funded by the page re-check: 0 rows change, no second payment row', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 0 });
    db.payment.findUnique.mockResolvedValue({ id: 'payment-1', stripeId: 'pi_123' });

    const response = await sendSigned('checkout.session.completed', paidSession());

    expect(response.status).toBe(200);
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it('the same event twice: the second insert fails (unique id), so it is applied once', async () => {
    db.processedStripeEvent.create.mockRejectedValueOnce(uniqueError());

    const response = await sendSigned('checkout.session.completed', paidSession());

    expect(response.status).toBe(200);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('a session that is not one of our contracts (e.g. a CLI test event): 200, nothing funded', async () => {
    const response = await sendSigned(
      'checkout.session.completed',
      paidSession({ client_reference_id: null }),
    );

    expect(response.status).toBe(200);
    expect(db.contract.findUnique).not.toHaveBeenCalled();
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });
});

describe('allowed status changes (spec §3.5, D-020)', () => {
  const ALL = [
    'AWAITING_FUNDING',
    'ACTIVE',
    'DELIVERED',
    'COMPLETED',
    'CANCELLED',
    'DISPUTED',
  ] as const;
  const allowed = new Set([
    'AWAITING_FUNDING>ACTIVE',
    'AWAITING_FUNDING>CANCELLED',
    'ACTIVE>DELIVERED',
    'ACTIVE>CANCELLED',
    'ACTIVE>DISPUTED',
    'DELIVERED>COMPLETED',
    'DELIVERED>CANCELLED',
    'DELIVERED>DISPUTED',
    'DISPUTED>COMPLETED',
    'DISPUTED>CANCELLED',
  ]);
  const tx = prisma as never;

  it.each(ALL.flatMap((from) => ALL.map((to) => [from, to] as const)))(
    '%s → %s',
    async (from, to) => {
      db.contract.updateMany.mockResolvedValue({ count: 1 });
      const change = changeContractStatus(tx, CONTRACT_ID, from, to);

      if (allowed.has(`${from}>${to}`)) {
        await expect(change).resolves.toBe(true);
        // A conditional update: only if the status is still `from`.
        expect(db.contract.updateMany).toHaveBeenCalledWith({
          where: { id: CONTRACT_ID, status: from },
          data: { status: to },
        });
      } else {
        await expect(change).rejects.toMatchObject({ statusCode: 409 });
        expect(db.contract.updateMany).not.toHaveBeenCalled();
      }
    },
  );

  it('returns false when another request changed the status first (0 rows)', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 0 });
    await expect(changeContractStatus(tx, CONTRACT_ID, 'ACTIVE', 'DELIVERED')).resolves.toBe(false);
  });

  it('onlyIf adds conditions to the update, but never replaces the id or the status (D-021)', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 1 });
    const sneaky = { approvedAt: null, id: 'another-id', status: 'COMPLETED' } as never;

    await changeContractStatus(tx, CONTRACT_ID, 'ACTIVE', 'CANCELLED', {}, sneaky);

    expect(db.contract.updateMany).toHaveBeenCalledWith({
      where: { approvedAt: null, id: CONTRACT_ID, status: 'ACTIVE' },
      data: { status: 'CANCELLED' },
    });
  });
});

describe('POST /api/contracts/:id/deliver (mark as delivered)', () => {
  const activeContract = { ...awaitingContract, status: 'ACTIVE' };
  const deliver = (body: object = {}) =>
    request(app).post(`/api/contracts/${CONTRACT_ID}/deliver`).set(asFreelancer()).send(body);

  beforeEach(() => {
    db.contract.findUnique.mockResolvedValue(activeContract);
    db.contract.updateMany.mockResolvedValue({ count: 1 });
    db.contract.findUniqueOrThrow.mockResolvedValue({ ...activeContract, status: 'DELIVERED' });
  });

  it('the freelancer delivers with a message: DELIVERED, auto-release in 7 days (200)', async () => {
    const before = Date.now();
    const response = await deliver({ message: '  Here is the final build.  ' });

    expect(response.status).toBe(200);
    expect(response.body.contract.status).toBe('DELIVERED');
    const { where, data } = db.contract.updateMany.mock.calls[0][0];
    expect(where).toEqual({ id: CONTRACT_ID, status: 'ACTIVE' });
    expect(data.status).toBe('DELIVERED');
    expect(data.deliveryMessage).toBe('Here is the final build.'); // trimmed
    expect(data.deliveredAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(data.autoReleaseAt.getTime() - data.deliveredAt.getTime()).toBe(7 * DAY_MS);
  });

  it('no message, or only spaces: saved as no message', async () => {
    await deliver();
    await deliver({ message: '    ' });

    expect(db.contract.updateMany.mock.calls[0][0].data.deliveryMessage).toBeNull();
    expect(db.contract.updateMany.mock.calls[1][0].data.deliveryMessage).toBeNull();
  });

  it('a message over 2000 characters: 400, nothing changes', async () => {
    const response = await deliver({ message: 'a'.repeat(2001) });

    expect(response.status).toBe(400);
    expect(response.body.error.details.message).toBeDefined();
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it('the employer: 403 (only the freelancer delivers)', async () => {
    const response = await request(app)
      .post(`/api/contracts/${CONTRACT_ID}/deliver`)
      .set(asEmployer());

    expect(response.status).toBe(403);
    expect(db.contract.updateMany).not.toHaveBeenCalled();
  });

  it("another freelancer's contract: 404", async () => {
    db.contract.findUnique.mockResolvedValue({
      ...activeContract,
      freelancerId: OTHER_EMPLOYER_ID,
    });

    const response = await deliver();

    expect(response.status).toBe(404);
  });

  it.each(['AWAITING_FUNDING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'DISPUTED'])(
    'a %s contract: 409, nothing changes',
    async (status) => {
      db.contract.findUnique.mockResolvedValue({ ...activeContract, status });

      const response = await deliver();

      expect(response.status).toBe(409);
      expect(db.contract.updateMany).not.toHaveBeenCalled();
    },
  );

  it('changed in the meantime (0 rows): 409', async () => {
    db.contract.updateMany.mockResolvedValue({ count: 0 });

    const response = await deliver();

    expect(response.status).toBe(409);
    expect(db.contract.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});

describe('GET /api/contracts/dashboard (the dashboard summary)', () => {
  const soon = new Date(Date.now() + DAY_MS);
  const later = new Date(Date.now() + 3 * DAY_MS);
  /** An open contract as the dashboard query selects it. */
  function openContract(id: string, status: string, extra: Record<string, unknown> = {}) {
    return {
      id,
      status,
      priceCents: 60_000,
      freelancerFeeCents: 6_000,
      createdAt: new Date('2026-12-01T10:00:00Z'),
      dueAt: null,
      autoReleaseAt: null,
      approvedAt: null,
      job: { title: `Job ${id}` },
      dispute: null,
      payments: [],
      ...extra,
    };
  }

  beforeEach(() => {
    db.contract.findMany.mockResolvedValue([]);
    db.contract.count.mockResolvedValue(0);
    db.payment.aggregate.mockResolvedValue({ _sum: { amountCents: null } });
    db.bid.count.mockResolvedValue(0);
    db.message.count.mockResolvedValue(0);
    db.job.count.mockResolvedValue(0);
    db.freelancerProfile.findUnique.mockResolvedValue(null);
  });

  it('needs a login (401) and refuses an admin (403)', async () => {
    expect((await request(app).get('/api/contracts/dashboard')).status).toBe(401);
    const response = await request(app)
      .get('/api/contracts/dashboard')
      .set(loginAs('ADMIN', EMPLOYER_ID));
    expect(response.status).toBe(403);
  });

  it('a new user gets zeros, nothing done and an empty list', async () => {
    const response = await request(app).get('/api/contracts/dashboard').set(asFreelancer());

    expect(response.status).toBe(200);
    expect(response.body.dashboard).toEqual({
      stats: { activeContracts: 0, pendingBids: 0, openJobs: 0, inEscrowCents: 0, earnedCents: 0 },
      checklist: { profile: false, stripe: false, bid: false, payout: false },
      attention: [],
      unreadMessages: 0,
    });
  });

  it('freelancer: counts only their own data, escrow is price − fee, deliver soonest first', async () => {
    db.contract.findMany.mockResolvedValue([
      openContract('a', 'AWAITING_FUNDING'), // not funded: not held, nothing to do yet
      openContract('b', 'ACTIVE', { dueAt: later }),
      openContract('c', 'ACTIVE', { dueAt: soon }),
      openContract('d', 'DELIVERED', { approvedAt: new Date(), payments: [{ status: 'FAILED' }] }),
    ]);
    db.payment.aggregate.mockResolvedValue({ _sum: { amountCents: 27_000 } });
    db.bid.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5); // pending, then all bids
    db.message.count.mockResolvedValue(3);
    db.freelancerProfile.findUnique.mockResolvedValue({
      bio: 'I build apps',
      skills: ['react'],
      location: 'Pune',
      payoutsReady: true,
    });

    const response = await request(app).get('/api/contracts/dashboard').set(asFreelancer());

    const { stats, checklist, attention, unreadMessages } = response.body.dashboard;
    expect(stats).toEqual({
      activeContracts: 3,
      pendingBids: 2,
      openJobs: 0,
      inEscrowCents: 3 * 54_000,
      earnedCents: 27_000,
    });
    expect(checklist).toEqual({ profile: true, stripe: true, bid: true, payout: true });
    expect(
      attention.map((row: { contractId: string; kind: string }) => [row.contractId, row.kind]),
    ).toEqual([
      ['c', 'DELIVER'],
      ['b', 'DELIVER'],
      ['d', 'PAYOUT_ON_HOLD'],
    ]);
    expect(attention[0].amountCents).toBe(54_000);
    expect(unreadMessages).toBe(3);

    // Every query is limited to this freelancer.
    expect(db.contract.findMany.mock.calls[0][0].where.freelancerId).toBe(FREELANCER_ID);
    expect(db.payment.aggregate.mock.calls[0][0].where.contract).toEqual({
      freelancerId: FREELANCER_ID,
    });
    expect(db.message.count.mock.calls[0][0].where).toEqual({
      readAt: null,
      senderId: { not: FREELANCER_ID },
      contract: { freelancerId: FREELANCER_ID },
    });
  });

  it('employer: fund, review and disputes need them; escrow is the full price', async () => {
    db.contract.findMany.mockResolvedValue([
      openContract('a', 'AWAITING_FUNDING'),
      openContract('b', 'DELIVERED', { autoReleaseAt: soon }),
      openContract('c', 'DISPUTED', { dispute: { createdAt: new Date('2026-12-05T10:00:00Z') } }),
      openContract('d', 'ACTIVE'), // the freelancer's turn: not in the employer's list
    ]);
    db.contract.count.mockResolvedValueOnce(4).mockResolvedValueOnce(3).mockResolvedValueOnce(0);
    db.bid.count.mockResolvedValue(6);
    db.job.count.mockResolvedValueOnce(7).mockResolvedValueOnce(2); // all jobs, then open ones

    const response = await request(app).get('/api/contracts/dashboard').set(asEmployer());

    const { stats, checklist, attention } = response.body.dashboard;
    expect(stats).toMatchObject({
      activeContracts: 3,
      pendingBids: 6,
      openJobs: 2,
      inEscrowCents: 180_000,
    });
    expect(checklist).toEqual({ postJob: true, hire: true, fund: true, approve: false });
    expect(attention.map((row: { kind: string }) => row.kind)).toEqual([
      'FUND',
      'DISPUTED',
      'REVIEW',
    ]);
    expect(attention[0].amountCents).toBe(60_000);
    // Bids waiting on this employer's OPEN jobs only.
    expect(db.bid.count.mock.calls[0][0].where).toEqual({
      status: 'PENDING',
      job: { employerId: EMPLOYER_ID, status: 'OPEN' },
    });
    expect(db.freelancerProfile.findUnique).not.toHaveBeenCalled();
  });

  it('is not read as a contract id (the route comes before /:id)', async () => {
    await request(app).get('/api/contracts/dashboard').set(asEmployer());
    expect(db.contract.findUnique).not.toHaveBeenCalled();
  });
});
