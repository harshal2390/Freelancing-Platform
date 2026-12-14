import { Prisma } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { createAccessToken } from '../src/services/auth.service';

// Fake database: each test decides what Prisma "returns".
jest.mock('../src/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn(), findFirst: jest.fn() },
    freelancerProfile: { findUnique: jest.fn() },
    job: { findUnique: jest.fn() },
    bid: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

const findUniqueUser = prisma.user.findUnique as jest.Mock;
const findFirstUser = prisma.user.findFirst as jest.Mock;
const findProfile = prisma.freelancerProfile.findUnique as jest.Mock;
const findJob = prisma.job.findUnique as jest.Mock;
const bid = prisma.bid as unknown as Record<string, jest.Mock>;
const app = createApp();

const FREELANCER_ID = '11111111-1111-4111-8111-111111111111';
const EMPLOYER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_EMPLOYER_ID = '44444444-4444-4444-8444-444444444444';
const JOB_ID = '55555555-5555-4555-8555-555555555555';
const BID_ID = '66666666-6666-4666-8666-666666666666';

/** Pretends this user is logged in (requireAuth reads the user from the DB). */
function loginAs(role: 'FREELANCER' | 'EMPLOYER', id: string) {
  findUniqueUser.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}
const asFreelancer = () => loginAs('FREELANCER', FREELANCER_ID);
const asEmployer = () => loginAs('EMPLOYER', EMPLOYER_ID);

const readyProfile = {
  userId: FREELANCER_ID,
  bio: 'Full-stack developer with React and Node experience.',
  skills: ['react'],
  location: 'Austin, TX',
  stripeAccountId: 'acct_123',
  payoutsReady: true,
};
const openJob = { id: JOB_ID, employerId: EMPLOYER_ID, status: 'OPEN' };
const validBid = {
  jobId: JOB_ID,
  priceCents: 100_000,
  deliveryDays: 7,
  coverMessage: 'I have built many React landing pages like this one.',
};

describe('POST /api/bids', () => {
  beforeEach(() => {
    findProfile.mockResolvedValue(readyProfile);
    findJob.mockResolvedValue(openJob);
    bid.findUnique.mockResolvedValue(null);
    bid.create.mockImplementation(({ data }) => Promise.resolve({ id: BID_ID, ...data }));
  });

  it('creates a PENDING bid for the logged-in freelancer (201)', async () => {
    const response = await request(app).post('/api/bids').set(asFreelancer()).send(validBid);

    expect(response.status).toBe(201);
    expect(bid.create.mock.calls[0][0].data).toEqual({ ...validBid, freelancerId: FREELANCER_ID });
    expect(response.body.bid.id).toBe(BID_ID);
  });

  it('403 when the profile is not complete (no bio)', async () => {
    findProfile.mockResolvedValue({ ...readyProfile, bio: '' });
    const response = await request(app).post('/api/bids').set(asFreelancer()).send(validBid);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toMatch(/complete your profile/i);
    expect(bid.create).not.toHaveBeenCalled();
  });

  it('403 when payouts are not ready (Stripe not connected)', async () => {
    findProfile.mockResolvedValue({ ...readyProfile, stripeAccountId: null, payoutsReady: false });
    const response = await request(app).post('/api/bids').set(asFreelancer()).send(validBid);

    expect(response.status).toBe(403);
    expect(response.body.error.message).toMatch(/connect stripe/i);
    expect(bid.create).not.toHaveBeenCalled();
  });

  it('404 when the job does not exist', async () => {
    findJob.mockResolvedValue(null);
    const response = await request(app).post('/api/bids').set(asFreelancer()).send(validBid);
    expect(response.status).toBe(404);
  });

  it('409 when the job is not OPEN', async () => {
    findJob.mockResolvedValue({ ...openJob, status: 'IN_PROGRESS' });
    const response = await request(app).post('/api/bids').set(asFreelancer()).send(validBid);

    expect(response.status).toBe(409);
    expect(bid.create).not.toHaveBeenCalled();
  });

  it('409 on a second bid on the same job, even after a withdraw', async () => {
    bid.findUnique.mockResolvedValue({ id: BID_ID, status: 'WITHDRAWN' });
    const response = await request(app).post('/api/bids').set(asFreelancer()).send(validBid);

    expect(response.status).toBe(409);
    expect(bid.create).not.toHaveBeenCalled();
  });

  it('409 when two bids arrive at the same moment (the unique index catches it)', async () => {
    bid.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const response = await request(app).post('/api/bids').set(asFreelancer()).send(validBid);
    expect(response.status).toBe(409);
  });

  it('is for freelancers only (403 for an employer)', async () => {
    const response = await request(app).post('/api/bids').set(asEmployer()).send(validBid);
    expect(response.status).toBe(403);
  });

  it('400 with field errors for bad values', async () => {
    const response = await request(app)
      .post('/api/bids')
      .set(asFreelancer())
      .send({ jobId: 'abc', priceCents: 499, deliveryDays: 0, coverMessage: 'Too short' });

    expect(response.status).toBe(400);
    expect(Object.keys(response.body.error.details).sort()).toEqual([
      'coverMessage',
      'deliveryDays',
      'jobId',
      'priceCents',
    ]);

    const tooSlow = await request(app)
      .post('/api/bids')
      .set(asFreelancer())
      .send({ ...validBid, deliveryDays: 91 });
    expect(tooSlow.status).toBe(400);
  });
});

describe('GET /api/bids/mine', () => {
  it('returns only the logged-in freelancer’s bids, filtered by status', async () => {
    bid.findMany.mockResolvedValue([{ id: BID_ID }]);
    const response = await request(app).get('/api/bids/mine?status=PENDING').set(asFreelancer());

    expect(response.status).toBe(200);
    expect(bid.findMany.mock.calls[0][0].where).toEqual({
      freelancerId: FREELANCER_ID,
      status: 'PENDING',
    });
    expect(response.body.bids).toHaveLength(1);
  });

  it('is for freelancers only (403 for an employer)', async () => {
    const response = await request(app).get('/api/bids/mine').set(asEmployer());
    expect(response.status).toBe(403);
  });
});

describe('GET /api/bids?jobId=', () => {
  it('the job owner sees its bids without withdrawn ones, and no private bidder data', async () => {
    findJob.mockResolvedValue(openJob);
    bid.findMany.mockResolvedValue([]);
    const response = await request(app).get(`/api/bids?jobId=${JOB_ID}`).set(asEmployer());

    expect(response.status).toBe(200);
    const { where, include } = bid.findMany.mock.calls[0][0];
    expect(where).toEqual({ jobId: JOB_ID, status: { not: 'WITHDRAWN' } });
    expect(include.freelancer.select).not.toHaveProperty('email');
    expect(include.freelancer.select.freelancerProfile.select).toEqual({
      location: true,
      skills: true,
    });
  });

  it('404 for another employer’s job (we don’t reveal that it exists)', async () => {
    findJob.mockResolvedValue(openJob);
    const response = await request(app)
      .get(`/api/bids?jobId=${JOB_ID}`)
      .set(loginAs('EMPLOYER', OTHER_EMPLOYER_ID));

    expect(response.status).toBe(404);
    expect(bid.findMany).not.toHaveBeenCalled();
  });

  it('400 without a valid jobId, 403 for a freelancer', async () => {
    expect((await request(app).get('/api/bids').set(asEmployer())).status).toBe(400);
    const asOther = await request(app).get(`/api/bids?jobId=${JOB_ID}`).set(asFreelancer());
    expect(asOther.status).toBe(403);
  });
});

describe('GET /api/bids/bidders/:id', () => {
  it('shows the profile of a freelancer who bid on one of my jobs (no email, no Stripe)', async () => {
    findFirstUser.mockResolvedValue({ id: FREELANCER_ID, fullName: 'Asha Patel' });
    const response = await request(app).get(`/api/bids/bidders/${FREELANCER_ID}`).set(asEmployer());

    expect(response.status).toBe(200);
    const { where, select } = findFirstUser.mock.calls[0][0];
    expect(where).toEqual({
      id: FREELANCER_ID,
      bids: { some: { status: { not: 'WITHDRAWN' }, job: { employerId: EMPLOYER_ID } } },
    });
    expect(select).not.toHaveProperty('email');
    expect(select.freelancerProfile.select).toEqual({
      bio: true,
      skills: true,
      portfolioLinks: true,
      location: true,
    });
    expect(response.body.freelancer.fullName).toBe('Asha Patel');
  });

  it('404 for a freelancer who did not bid on my jobs, and for a bad id', async () => {
    findFirstUser.mockResolvedValue(null);
    const notMine = await request(app).get(`/api/bids/bidders/${FREELANCER_ID}`).set(asEmployer());
    expect(notMine.status).toBe(404);

    const badId = await request(app).get('/api/bids/bidders/abc').set(asEmployer());
    expect(badId.status).toBe(404);
  });

  it('is for employers only (403 for a freelancer)', async () => {
    const response = await request(app)
      .get(`/api/bids/bidders/${FREELANCER_ID}`)
      .set(asFreelancer());
    expect(response.status).toBe(403);
  });
});

describe('PATCH /api/bids/:id/withdraw', () => {
  const pendingBid = { id: BID_ID, freelancerId: FREELANCER_ID, status: 'PENDING' };

  it('withdraws my own pending bid on an open job, in one conditional update', async () => {
    bid.findUnique.mockResolvedValue(pendingBid);
    bid.updateMany.mockResolvedValue({ count: 1 });
    bid.findUniqueOrThrow.mockResolvedValue({ ...pendingBid, status: 'WITHDRAWN' });
    const response = await request(app).patch(`/api/bids/${BID_ID}/withdraw`).set(asFreelancer());

    expect(response.status).toBe(200);
    const { where, data } = bid.updateMany.mock.calls[0][0];
    // The rule is part of the update itself, so a hire at the same moment can't also win.
    expect(where).toEqual({ id: BID_ID, status: 'PENDING', job: { status: 'OPEN' } });
    expect(data).toEqual({ status: 'WITHDRAWN' });
    expect(response.body.bid.status).toBe('WITHDRAWN');
  });

  it('404 for someone else’s bid', async () => {
    bid.findUnique.mockResolvedValue({ ...pendingBid, freelancerId: 'someone-else' });
    const response = await request(app).patch(`/api/bids/${BID_ID}/withdraw`).set(asFreelancer());

    expect(response.status).toBe(404);
    expect(bid.updateMany).not.toHaveBeenCalled();
  });

  it('409 when the bid is no longer pending or the job no longer open (0 rows changed)', async () => {
    bid.findUnique.mockResolvedValue(pendingBid);
    bid.updateMany.mockResolvedValue({ count: 0 }); // e.g. the employer hired a moment before
    const response = await request(app).patch(`/api/bids/${BID_ID}/withdraw`).set(asFreelancer());

    expect(response.status).toBe(409);
    expect(bid.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('a bid cannot be edited: there is no edit route (404)', async () => {
    const response = await request(app)
      .put(`/api/bids/${BID_ID}`)
      .set(asFreelancer())
      .send(validBid);
    expect(response.status).toBe(404);
  });
});
