import request from 'supertest';
import Stripe from 'stripe';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { stripe } from '../src/lib/stripe';
import { createAccessToken } from '../src/services/auth.service';
import { releaseContractPayment, runReleaseCheck } from '../src/services/payout.service';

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
    payment: { count: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  fake.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(fake));
  return { prisma: fake };
});

// Fake Stripe: no money moves in tests.
const createTransfer = jest.spyOn(stripe.transfers, 'create');

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const app = createApp();

const FREELANCER_ID = '11111111-1111-4111-8111-111111111111';
const EMPLOYER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_EMPLOYER_ID = '44444444-4444-4444-8444-444444444444';
const JOB_ID = '55555555-5555-4555-8555-555555555555';
const CONTRACT_ID = '77777777-7777-4777-8777-777777777777';

function loginAs(role: 'FREELANCER' | 'EMPLOYER', id: string) {
  db.user.findUnique.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}
const asEmployer = () => loginAs('EMPLOYER', EMPLOYER_ID);

/** A delivered $600 contract: the freelancer gets $540 (fee $60). */
const deliveredContract = {
  id: CONTRACT_ID,
  jobId: JOB_ID,
  employerId: EMPLOYER_ID,
  freelancerId: FREELANCER_ID,
  priceCents: 60_000,
  freelancerFeeCents: 6_000,
  status: 'DELIVERED',
  approvedAt: null as Date | null,
  freelancer: { freelancerProfile: { stripeAccountId: 'acct_freelancer' } },
};
/** The same contract once its payout is claimed (D-021): approved. */
const approvedContract = { ...deliveredContract, approvedAt: new Date('2026-12-20T09:00:00Z') };

/** What releaseContractPayment pays: approved, or a dispute decided RELEASE. */
const PAYOUT_CLAIMED = {
  OR: [
    { status: 'DELIVERED', approvedAt: { not: null } },
    { status: 'DISPUTED', dispute: { is: { outcome: 'RELEASE' } } },
  ],
};

/** Stripe's definite "no" (saved with the key): here, the platform's balance is too low. */
function balanceTooLow() {
  return new Stripe.errors.StripeInvalidRequestError({
    message: 'Insufficient funds in Stripe account',
    type: 'invalid_request_error',
    code: 'balance_insufficient',
    statusCode: 400,
  } as never);
}

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {}); // failures are logged on purpose
  db.contract.findUnique.mockResolvedValue(deliveredContract);
  db.contract.findFirst.mockResolvedValue(approvedContract);
  db.contract.updateMany.mockResolvedValue({ count: 1 });
  db.contract.findUniqueOrThrow.mockResolvedValue({ ...deliveredContract, status: 'COMPLETED' });
  db.payment.count.mockResolvedValue(0);
  createTransfer.mockResolvedValue({ id: 'tr_1' } as never);
});

describe('POST /api/contracts/:id/approve (approve and release)', () => {
  const approve = (headers = asEmployer()) =>
    request(app).post(`/api/contracts/${CONTRACT_ID}/approve`).set(headers);

  it('the employer approves: approval saved, $540 transferred, contract + job COMPLETED (200)', async () => {
    const response = await approve();

    expect(response.status).toBe(200);
    expect(response.body.contract.status).toBe('COMPLETED');
    // 1. The approval = the claim (D-021), only if still delivered and not approved yet.
    expect(db.contract.updateMany.mock.calls[0][0].where).toEqual({
      id: CONTRACT_ID,
      status: 'DELIVERED',
      approvedAt: null,
    });
    // 2. The transfer, only for a claimed contract: price − fee, with the first key.
    expect(db.contract.findFirst.mock.calls[0][0].where).toEqual({
      id: CONTRACT_ID,
      ...PAYOUT_CLAIMED,
    });
    expect(createTransfer).toHaveBeenCalledTimes(1);
    expect(createTransfer).toHaveBeenCalledWith(
      {
        amount: 54_000,
        currency: 'usd',
        destination: 'acct_freelancer',
        transfer_group: CONTRACT_ID,
        metadata: { contractId: CONTRACT_ID },
      },
      { idempotencyKey: `transfer-${CONTRACT_ID}-0` },
    );
    // 3. DELIVERED → COMPLETED (conditional), the TRANSFER row, the job.
    const completed = db.contract.updateMany.mock.calls[1][0];
    expect(completed.where).toEqual({ id: CONTRACT_ID, status: 'DELIVERED' });
    expect(completed.data.status).toBe('COMPLETED');
    expect(completed.data.completedAt).toBeInstanceOf(Date);
    expect(db.payment.create).toHaveBeenCalledWith({
      data: {
        contractId: CONTRACT_ID,
        type: 'TRANSFER',
        status: 'SUCCEEDED',
        amountCents: 54_000,
        stripeId: 'tr_1',
      },
    });
    expect(db.job.updateMany).toHaveBeenCalledWith({
      where: { id: JOB_ID, status: 'IN_PROGRESS' },
      data: { status: 'COMPLETED' },
    });
  });

  it('the books balance: charge ($600) = transfer ($540) + freelancer fee ($60)', async () => {
    await approve();

    const transfer = createTransfer.mock.calls[0][0].amount as number;
    expect(transfer + deliveredContract.freelancerFeeCents).toBe(deliveredContract.priceCents);
  });

  it('the freelancer: 403 (only the employer approves)', async () => {
    const response = await approve(loginAs('FREELANCER', FREELANCER_ID));

    expect(response.status).toBe(403);
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it("another employer's contract: 404, nothing paid", async () => {
    const response = await approve(loginAs('EMPLOYER', OTHER_EMPLOYER_ID));

    expect(response.status).toBe(404);
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it.each(['AWAITING_FUNDING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'DISPUTED'])(
    'a %s contract: 409, nothing paid',
    async (status) => {
      db.contract.findUnique.mockResolvedValue({ ...deliveredContract, status });

      const response = await approve();

      expect(response.status).toBe(409);
      expect(createTransfer).not.toHaveBeenCalled();
    },
  );

  it('approving twice: the second gets 409 and no second transfer', async () => {
    db.contract.findUnique
      .mockResolvedValueOnce(deliveredContract) // 1st approve
      .mockResolvedValueOnce({ ...deliveredContract, status: 'COMPLETED', approvedAt: new Date() });

    const first = await approve();
    const second = await approve();

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(createTransfer).toHaveBeenCalledTimes(1);
  });

  it('already approved (by the auto-release, payout on hold): 409, no second claim', async () => {
    db.contract.findUnique.mockResolvedValue(approvedContract);

    const response = await approve();

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('This contract is already approved');
    expect(db.contract.updateMany).not.toHaveBeenCalled();
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('another claim won at the same moment (an approve, a cancel, a dispute): 0 rows → 409, nothing paid', async () => {
    db.contract.updateMany.mockResolvedValueOnce({ count: 0 });

    const response = await approve();

    expect(response.status).toBe(409);
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('Stripe refuses the transfer: 200 with the payout on hold (FAILED row, still DELIVERED)', async () => {
    createTransfer.mockRejectedValueOnce(balanceTooLow());
    db.contract.findUniqueOrThrow.mockResolvedValue(deliveredContract);

    const response = await approve();

    expect(response.status).toBe(200);
    expect(response.body.contract.status).toBe('DELIVERED');
    expect(db.payment.create).toHaveBeenCalledWith({
      data: {
        contractId: CONTRACT_ID,
        type: 'TRANSFER',
        status: 'FAILED',
        amountCents: 54_000,
        stripeId: null,
      },
    });
    expect(db.contract.updateMany).toHaveBeenCalledTimes(1); // only the approval: not COMPLETED
    expect(db.job.updateMany).not.toHaveBeenCalled();
  });
});

describe('releaseContractPayment (one payout, safe to run twice)', () => {
  it('a retry after 2 refused transfers uses the next key (transfer-<id>-2)', async () => {
    db.payment.count.mockResolvedValue(2);

    await expect(releaseContractPayment(CONTRACT_ID)).resolves.toBe('paid');

    expect(db.payment.count).toHaveBeenCalledWith({
      where: { contractId: CONTRACT_ID, type: 'TRANSFER', status: 'FAILED' },
    });
    expect(createTransfer.mock.calls[0][1]).toEqual({
      idempotencyKey: `transfer-${CONTRACT_ID}-2`,
    });
  });

  it('a contract that is not claimed (or already paid) is skipped: no transfer', async () => {
    db.contract.findFirst.mockResolvedValue(null);

    await expect(releaseContractPayment(CONTRACT_ID)).resolves.toBe('skipped');
    expect(db.contract.findFirst.mock.calls[0][0].where).toEqual({
      id: CONTRACT_ID,
      ...PAYOUT_CLAIMED,
    });
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('a dispute decided RELEASE: the same payout, DISPUTED → COMPLETED', async () => {
    db.contract.findFirst.mockResolvedValue({ ...deliveredContract, status: 'DISPUTED' });

    await expect(releaseContractPayment(CONTRACT_ID)).resolves.toBe('paid');

    expect(createTransfer.mock.calls[0][0].amount).toBe(54_000);
    expect(db.contract.updateMany.mock.calls[0][0].where).toEqual({
      id: CONTRACT_ID,
      status: 'DISPUTED',
    });
    expect(db.contract.updateMany.mock.calls[0][0].data.status).toBe('COMPLETED');
  });

  it('the freelancer has no Stripe account: FAILED row without calling Stripe', async () => {
    db.contract.findFirst.mockResolvedValue({
      ...approvedContract,
      freelancer: { freelancerProfile: { stripeAccountId: null } },
    });

    await expect(releaseContractPayment(CONTRACT_ID)).resolves.toBe('failed');
    expect(createTransfer).not.toHaveBeenCalled();
    expect(db.payment.create.mock.calls[0][0].data.status).toBe('FAILED');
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
    createTransfer.mockRejectedValueOnce(error);

    await expect(releaseContractPayment(CONTRACT_ID)).resolves.toBe('failed');
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it('approve and auto-release at the same moment: the loser changes 0 rows and saves nothing', async () => {
    // Same key → Stripe gave both the same transfer; the other caller already recorded it.
    db.contract.updateMany.mockResolvedValue({ count: 0 });
    db.payment.findUnique.mockResolvedValue({ id: 'payment-1', stripeId: 'tr_1' });

    await expect(releaseContractPayment(CONTRACT_ID)).resolves.toBe('skipped');
    expect(db.payment.create).not.toHaveBeenCalled();
    expect(db.job.updateMany).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe('runReleaseCheck (the scheduled check)', () => {
  const now = new Date('2026-12-20T10:00:00Z');

  it('first claims the due auto-releases (one update), then pays every claimed payout', async () => {
    db.contract.findMany.mockResolvedValue([]);

    await runReleaseCheck(now);

    // 1. The claim: DELIVERED, not approved, time passed → approved now. Never DISPUTED.
    expect(db.contract.updateMany).toHaveBeenCalledWith({
      where: { status: 'DELIVERED', approvedAt: null, autoReleaseAt: { lte: now } },
      data: { approvedAt: now },
    });
    // 2. Then every claimed payout: approved (now or before), or a dispute decided RELEASE.
    expect(db.contract.findMany).toHaveBeenCalledWith({
      where: PAYOUT_CLAIMED,
      select: { id: true },
    });
    expect(db.contract.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      db.contract.findMany.mock.invocationCallOrder[0],
    );
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('each contract on its own: one error does not stop the others', async () => {
    db.contract.findMany.mockResolvedValue([{ id: 'c-1' }, { id: 'c-2' }, { id: 'c-3' }]);
    db.contract.findFirst
      .mockResolvedValueOnce({ ...approvedContract, id: 'c-1' })
      .mockRejectedValueOnce(new Error('database hiccup'))
      .mockResolvedValueOnce({ ...approvedContract, id: 'c-3' });

    const results = await runReleaseCheck(now);

    expect(results).toEqual({ paid: 2, failed: 1, skipped: 0 });
    expect(createTransfer).toHaveBeenCalledTimes(2);
  });

  it('running it again after a payout changes nothing (the contract is COMPLETED now)', async () => {
    db.contract.findMany.mockResolvedValue([{ id: CONTRACT_ID }]);
    db.contract.findFirst.mockResolvedValue(null); // no longer claimed: it's COMPLETED

    const results = await runReleaseCheck(now);

    expect(results).toEqual({ paid: 0, failed: 0, skipped: 1 });
    expect(createTransfer).not.toHaveBeenCalled();
  });
});

describe('GET /api/stripe/payouts', () => {
  it('the freelancer sees one row per contract: Paid, or On hold', async () => {
    const day = (d: number) => new Date(`2026-12-${d}T10:00:00Z`);
    db.contract.findMany.mockResolvedValue([
      {
        id: 'c-paid',
        job: { title: 'Paid job' },
        payments: [
          { status: 'SUCCEEDED', amountCents: 54_000, createdAt: day(15) },
          { status: 'FAILED', amountCents: 54_000, createdAt: day(14) },
        ],
      },
      {
        id: 'c-held',
        job: { title: 'Held job' },
        payments: [{ status: 'FAILED', amountCents: 9_000, createdAt: day(16) }],
      },
    ]);

    const response = await request(app)
      .get('/api/stripe/payouts')
      .set(loginAs('FREELANCER', FREELANCER_ID));

    expect(response.status).toBe(200);
    expect(db.contract.findMany.mock.calls[0][0].where).toEqual({
      freelancerId: FREELANCER_ID,
      payments: { some: { type: 'TRANSFER' } },
    });
    expect(response.body.payouts).toEqual([
      {
        contractId: 'c-held',
        jobTitle: 'Held job',
        amountCents: 9_000,
        status: 'ON_HOLD',
        date: day(16).toISOString(),
      },
      {
        contractId: 'c-paid',
        jobTitle: 'Paid job',
        amountCents: 54_000,
        status: 'PAID',
        date: day(15).toISOString(),
      },
    ]);
  });

  it('an employer: 403', async () => {
    const response = await request(app).get('/api/stripe/payouts').set(asEmployer());

    expect(response.status).toBe(403);
  });
});
