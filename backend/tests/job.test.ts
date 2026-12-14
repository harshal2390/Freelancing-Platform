import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { createAccessToken } from '../src/services/auth.service';

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    job: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  },
}));

const findUniqueUser = prisma.user.findUnique as jest.Mock;
const job = prisma.job as unknown as Record<string, jest.Mock>;
const app = createApp();

const EMPLOYER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const JOB_ID = '33333333-3333-4333-8333-333333333333';

/** Pretends this user is logged in (requireAuth reads the user from the DB). */
function loginAs(role: 'FREELANCER' | 'EMPLOYER', id = EMPLOYER_ID) {
  findUniqueUser.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}

const validJob = {
  title: 'Build a React landing page',
  description: 'We need a fast, responsive landing page built with React and Tailwind CSS.',
  category: 'WEB_DEVELOPMENT',
  skills: ['React', 'tailwind'],
  budgetCents: 80_000,
  imageUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/freelancehub/jobs/j.jpg',
};

function buildJob(overrides: Record<string, unknown> = {}) {
  return { id: JOB_ID, employerId: EMPLOYER_ID, status: 'OPEN', ...validJob, ...overrides };
}

describe('POST /api/jobs', () => {
  it('creates a job for the logged-in employer (201)', async () => {
    job.create.mockImplementation(({ data }) => Promise.resolve(buildJob(data)));
    const res = await request(app)
      .post('/api/jobs')
      .set(loginAs('EMPLOYER'))
      .send(validJob)
      .expect(201);

    const { data } = job.create.mock.calls[0][0];
    expect(data.employerId).toBe(EMPLOYER_ID);
    expect(data.skills).toEqual(['react', 'tailwind']);
    expect(res.body.job.id).toBe(JOB_ID);
  });

  it('is for employers only (403 for a freelancer)', async () => {
    await request(app).post('/api/jobs').set(loginAs('FREELANCER')).send(validJob).expect(403);
    expect(job.create).not.toHaveBeenCalled();
  });

  it('rejects a bad budget, category and title (400 with field errors)', async () => {
    const res = await request(app)
      .post('/api/jobs')
      .set(loginAs('EMPLOYER'))
      .send({ ...validJob, title: 'Short', category: 'COOKING', budgetCents: 0 })
      .expect(400);
    expect(Object.keys(res.body.error.details)).toEqual(
      expect.arrayContaining(['title', 'category', 'budgetCents']),
    );
  });

  it('rejects a negative budget and an image from another site', async () => {
    const res = await request(app)
      .post('/api/jobs')
      .set(loginAs('EMPLOYER'))
      .send({ ...validJob, budgetCents: -500, imageUrl: 'https://example.com/x.png' })
      .expect(400);
    expect(Object.keys(res.body.error.details)).toEqual(
      expect.arrayContaining(['budgetCents', 'imageUrl']),
    );
  });
});

describe('GET /api/jobs (browse)', () => {
  beforeEach(() => {
    job.findMany.mockResolvedValue([buildJob()]);
    job.count.mockResolvedValue(13);
  });

  it('lists only OPEN jobs, searches title OR exact skill, and pages by 12', async () => {
    const res = await request(app)
      .get('/api/jobs?search=React&category=WEB_DEVELOPMENT&page=2')
      .set(loginAs('FREELANCER'))
      .expect(200);

    const query = job.findMany.mock.calls[0][0];
    expect(query.where).toEqual({
      status: 'OPEN',
      category: 'WEB_DEVELOPMENT',
      OR: [{ title: { contains: 'React', mode: 'insensitive' } }, { skills: { has: 'react' } }],
    });
    expect(query.skip).toBe(12);
    expect(query.take).toBe(12);
    expect(res.body).toMatchObject({ page: 2, pageSize: 12, total: 13, totalPages: 2 });
  });

  it('treats empty filters as "not given" and starts at page 1', async () => {
    await request(app)
      .get('/api/jobs?search=&category=&page=')
      .set(loginAs('EMPLOYER'))
      .expect(200);
    const query = job.findMany.mock.calls[0][0];
    expect(query.where).toEqual({ status: 'OPEN', category: undefined });
    expect(query.skip).toBe(0);
  });

  it('rejects an unknown category (400)', async () => {
    await request(app).get('/api/jobs?category=COOKING').set(loginAs('FREELANCER')).expect(400);
  });

  it('needs a login (401)', async () => {
    await request(app).get('/api/jobs').expect(401);
  });
});

describe('GET /api/jobs/mine', () => {
  it("lists the employer's own jobs, filtered by status", async () => {
    job.findMany.mockResolvedValue([]);
    await request(app).get('/api/jobs/mine?status=CANCELLED').set(loginAs('EMPLOYER')).expect(200);
    expect(job.findMany.mock.calls[0][0].where).toEqual({
      employerId: EMPLOYER_ID,
      status: 'CANCELLED',
    });
  });

  it('is for employers only (403)', async () => {
    await request(app).get('/api/jobs/mine').set(loginAs('FREELANCER')).expect(403);
  });
});

describe('GET /api/jobs/:id', () => {
  it('returns 404 (not 500) for an id that is not a uuid', async () => {
    await request(app).get('/api/jobs/abc').set(loginAs('FREELANCER')).expect(404);
    expect(job.findUnique).not.toHaveBeenCalled();
  });

  it('shows an OPEN job to anyone logged in', async () => {
    job.findUnique.mockResolvedValue(buildJob());
    await request(app).get(`/api/jobs/${JOB_ID}`).set(loginAs('FREELANCER', OTHER_ID)).expect(200);
  });

  it("hides another employer's job that is not OPEN (404)", async () => {
    job.findUnique.mockResolvedValue(buildJob({ status: 'CANCELLED' }));
    await request(app).get(`/api/jobs/${JOB_ID}`).set(loginAs('EMPLOYER', OTHER_ID)).expect(404);
  });

  it('shows the owner their own job in any status', async () => {
    job.findUnique.mockResolvedValue(buildJob({ status: 'CANCELLED' }));
    await request(app).get(`/api/jobs/${JOB_ID}`).set(loginAs('EMPLOYER')).expect(200);
  });
});

describe('PUT /api/jobs/:id', () => {
  it('updates my open job', async () => {
    job.findUnique.mockResolvedValue(buildJob());
    job.update.mockImplementation(({ data }) => Promise.resolve(buildJob(data)));
    await request(app)
      .put(`/api/jobs/${JOB_ID}`)
      .set(loginAs('EMPLOYER'))
      .send(validJob)
      .expect(200);
    expect(job.update.mock.calls[0][0].where).toEqual({ id: JOB_ID });
  });

  it("gives 404 for another employer's job, and changes nothing", async () => {
    job.findUnique.mockResolvedValue(buildJob());
    await request(app)
      .put(`/api/jobs/${JOB_ID}`)
      .set(loginAs('EMPLOYER', OTHER_ID))
      .send(validJob)
      .expect(404);
    expect(job.update).not.toHaveBeenCalled();
  });

  it('gives 409 when the job is not OPEN any more', async () => {
    job.findUnique.mockResolvedValue(buildJob({ status: 'IN_PROGRESS' }));
    const res = await request(app)
      .put(`/api/jobs/${JOB_ID}`)
      .set(loginAs('EMPLOYER'))
      .send(validJob)
      .expect(409);
    expect(res.body.error.message).toBe('Only open jobs can be edited');
    expect(job.update).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/jobs/:id', () => {
  it('deletes my open job (204)', async () => {
    job.findUnique.mockResolvedValue(buildJob());
    await request(app).delete(`/api/jobs/${JOB_ID}`).set(loginAs('EMPLOYER')).expect(204);
    expect(job.delete).toHaveBeenCalledWith({ where: { id: JOB_ID } });
  });

  it('gives 409 when the job is not OPEN', async () => {
    job.findUnique.mockResolvedValue(buildJob({ status: 'COMPLETED' }));
    await request(app).delete(`/api/jobs/${JOB_ID}`).set(loginAs('EMPLOYER')).expect(409);
    expect(job.delete).not.toHaveBeenCalled();
  });

  it("gives 404 for a job that doesn't exist", async () => {
    job.findUnique.mockResolvedValue(null);
    await request(app).delete(`/api/jobs/${JOB_ID}`).set(loginAs('EMPLOYER')).expect(404);
  });

  it('is for employers only (403)', async () => {
    await request(app).delete(`/api/jobs/${JOB_ID}`).set(loginAs('FREELANCER')).expect(403);
  });
});
