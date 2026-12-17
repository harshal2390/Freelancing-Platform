import { Prisma } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { stripe } from '../src/lib/stripe';
import { createAccessToken } from '../src/services/auth.service';

// Fake database. $transaction just runs the callback with the same fake client.
jest.mock('../src/lib/prisma', () => {
  const fake = {
    user: { findUnique: jest.fn() },
    freelancerProfile: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    processedStripeEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  fake.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(fake));
  return { prisma: fake };
});

// Fake Stripe network calls. The webhook signature check (stripe.webhooks) stays real.
const createAccount = jest.spyOn(stripe.accounts, 'create');
const retrieveAccount = jest.spyOn(stripe.accounts, 'retrieve');
const createAccountLink = jest.spyOn(stripe.accountLinks, 'create');

const findUniqueUser = prisma.user.findUnique as jest.Mock;
const profile = prisma.freelancerProfile as unknown as Record<string, jest.Mock>;
const createProcessedEvent = prisma.processedStripeEvent.create as jest.Mock;
const app = createApp();

const USER_ID = '11111111-1111-4111-8111-111111111111';
const WEBHOOK_SECRET = 'whsec_test_secret'; // same as tests/setup/test-env.ts
const CONNECT_WEBHOOK_SECRET = 'whsec_test_connect_secret'; // same as tests/setup/test-env.ts

function loginAs(role: 'FREELANCER' | 'EMPLOYER') {
  findUniqueUser.mockResolvedValue({ id: USER_ID, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(USER_ID)}` };
}

/** A Stripe account as `accounts.retrieve` (or a webhook) would send it. */
function buildAccount(transfers: string, payoutsEnabled: boolean) {
  return {
    id: 'acct_123',
    object: 'account',
    capabilities: { transfers },
    payouts_enabled: payoutsEnabled,
  } as never;
}

describe('POST /api/stripe/onboarding-link', () => {
  beforeEach(() => {
    createAccount.mockResolvedValue({ id: 'acct_new' } as never);
    createAccountLink.mockResolvedValue({ url: 'https://connect.stripe.com/setup/e/abc' } as never);
  });

  it('first click: creates the account (like Express), saves its id and returns a link', async () => {
    profile.findUnique.mockResolvedValue({ userId: USER_ID, stripeAccountId: null });

    const response = await request(app)
      .post('/api/stripe/onboarding-link')
      .set(loginAs('FREELANCER'));

    expect(response.status).toBe(200);
    expect(response.body.url).toBe('https://connect.stripe.com/setup/e/abc');

    const [params, options] = createAccount.mock.calls[0];
    expect(params).toMatchObject({
      country: 'US',
      capabilities: { transfers: { requested: true } },
      controller: { stripe_dashboard: { type: 'express' }, requirement_collection: 'stripe' },
    });
    // A double click sends the same key, so Stripe can't create a second account.
    expect(options).toEqual({ idempotencyKey: `create-account-${USER_ID}` });
    expect(profile.update).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      data: { stripeAccountId: 'acct_new' },
    });
    expect(createAccountLink).toHaveBeenCalledWith({
      account: 'acct_new',
      type: 'account_onboarding',
      return_url: 'http://localhost:5173/payouts?stripe=return',
      refresh_url: 'http://localhost:5173/payouts?stripe=refresh',
    });
  });

  it('next clicks: reuses the saved account and only makes a new link', async () => {
    profile.findUnique.mockResolvedValue({ userId: USER_ID, stripeAccountId: 'acct_123' });

    const response = await request(app)
      .post('/api/stripe/onboarding-link')
      .set(loginAs('FREELANCER'));

    expect(response.status).toBe(200);
    expect(createAccount).not.toHaveBeenCalled();
    expect(createAccountLink.mock.calls[0][0]).toMatchObject({ account: 'acct_123' });
  });

  it('is for freelancers only (403 for an employer, 401 without login)', async () => {
    const asEmployer = await request(app)
      .post('/api/stripe/onboarding-link')
      .set(loginAs('EMPLOYER'));
    expect(asEmployer.status).toBe(403);

    const loggedOut = await request(app).post('/api/stripe/onboarding-link');
    expect(loggedOut.status).toBe(401);
    expect(createAccount).not.toHaveBeenCalled();
  });
});

describe('POST /api/stripe/refresh-status', () => {
  it('asks Stripe and saves payoutsReady = true when transfers are active and payouts on', async () => {
    profile.findUnique.mockResolvedValue({ userId: USER_ID, stripeAccountId: 'acct_123' });
    retrieveAccount.mockResolvedValue(buildAccount('active', true));

    const response = await request(app)
      .post('/api/stripe/refresh-status')
      .set(loginAs('FREELANCER'));

    expect(response.status).toBe(200);
    expect(retrieveAccount).toHaveBeenCalledWith('acct_123');
    expect(profile.update).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      data: { payoutsReady: true },
    });
    expect(response.body.user.id).toBe(USER_ID);
  });

  it('saves payoutsReady = false while Stripe is still checking (transfers pending)', async () => {
    profile.findUnique.mockResolvedValue({ userId: USER_ID, stripeAccountId: 'acct_123' });
    retrieveAccount.mockResolvedValue(buildAccount('pending', false));

    await request(app).post('/api/stripe/refresh-status').set(loginAs('FREELANCER')).expect(200);

    expect(profile.update.mock.calls[0][0].data).toEqual({ payoutsReady: false });
  });

  it('409 when the freelancer has not connected Stripe yet', async () => {
    profile.findUnique.mockResolvedValue({ userId: USER_ID, stripeAccountId: null });

    const response = await request(app)
      .post('/api/stripe/refresh-status')
      .set(loginAs('FREELANCER'));

    expect(response.status).toBe(409);
    expect(retrieveAccount).not.toHaveBeenCalled();
  });
});

describe('POST /api/stripe/webhook', () => {
  // The event body is OLD (not ready yet). The webhook ignores it and re-reads the account
  // from Stripe (D-020), which says it is ready now.
  const accountUpdated = JSON.stringify({
    id: 'evt_1',
    object: 'event',
    type: 'account.updated',
    data: { object: buildAccount('inactive', false) },
  });
  beforeEach(() => retrieveAccount.mockResolvedValue(buildAccount('active', true)));

  /** Sends a body signed with a webhook secret (ours by default), exactly like Stripe does. */
  function sendSigned(payload: string, secret = WEBHOOK_SECRET) {
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    return request(app)
      .post('/api/stripe/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload);
  }

  it('a real signature: re-reads the account, saves the event id, updates payoutsReady (200)', async () => {
    const response = await sendSigned(accountUpdated);

    expect(response.status).toBe(200);
    expect(retrieveAccount).toHaveBeenCalledWith('acct_123');
    expect(createProcessedEvent).toHaveBeenCalledWith({
      data: { id: 'evt_1', type: 'account.updated' },
    });
    expect(profile.updateMany).toHaveBeenCalledWith({
      where: { stripeAccountId: 'acct_123' },
      data: { payoutsReady: true },
    });
  });

  it('signed with the second secret (the live "Connected accounts" endpoint): also accepted (200)', async () => {
    const response = await sendSigned(accountUpdated, CONNECT_WEBHOOK_SECRET);

    expect(response.status).toBe(200);
    expect(profile.updateMany).toHaveBeenCalledWith({
      where: { stripeAccountId: 'acct_123' },
      data: { payoutsReady: true },
    });
  });

  it('signed with any other secret: 400 and nothing is saved', async () => {
    const response = await sendSigned(accountUpdated, 'whsec_someone_else');

    expect(response.status).toBe(400);
    expect(createProcessedEvent).not.toHaveBeenCalled();
  });

  it('a fake or missing signature: 400 and nothing is saved', async () => {
    const fake = await request(app)
      .post('/api/stripe/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 't=123,v1=not-a-real-signature')
      .send(accountUpdated);
    const missing = await request(app)
      .post('/api/stripe/webhook')
      .set('Content-Type', 'application/json')
      .send(accountUpdated);

    expect(fake.status).toBe(400);
    expect(missing.status).toBe(400);
    expect(createProcessedEvent).not.toHaveBeenCalled();
  });

  it('the same event twice: the second insert fails (unique id), so it is applied once (200)', async () => {
    createProcessedEvent.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    const response = await sendSigned(accountUpdated);

    expect(response.status).toBe(200);
    expect(profile.updateMany).not.toHaveBeenCalled();
  });

  it('if applying fails: 500, so Stripe retries later (the insert is rolled back too)', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {}); // the error handler logs it
    profile.updateMany.mockRejectedValueOnce(new Error('database is down'));

    const response = await sendSigned(accountUpdated);

    expect(response.status).toBe(500);
  });

  it('if Stripe cannot be reached for the re-read: 500 and nothing is saved, so Stripe retries', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    retrieveAccount.mockRejectedValueOnce(new Error('Stripe is down'));

    const response = await sendSigned(accountUpdated);

    expect(response.status).toBe(500);
    expect(createProcessedEvent).not.toHaveBeenCalled();
    expect(profile.updateMany).not.toHaveBeenCalled();
  });

  it('event types we do not use: 200, nothing saved', async () => {
    const response = await sendSigned(
      JSON.stringify({
        id: 'evt_2',
        object: 'event',
        type: 'customer.created',
        data: { object: {} },
      }),
    );

    expect(response.status).toBe(200);
    expect(createProcessedEvent).not.toHaveBeenCalled();
  });
});
