import { v2 as cloudinary } from 'cloudinary';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { createAccessToken } from '../src/services/auth.service';

jest.mock('../src/lib/prisma', () => ({ prisma: { user: { findUnique: jest.fn() } } }));

const findUniqueUser = prisma.user.findUnique as jest.Mock;
const app = createApp();

/** Pretends this user is logged in (requireAuth reads the user from the DB). */
function loginAs(role: 'FREELANCER' | 'EMPLOYER') {
  const id = '11111111-1111-4111-8111-111111111111';
  findUniqueUser.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}

describe('POST /api/uploads/avatar-signature', () => {
  it('needs a login (401)', async () => {
    await request(app).post('/api/uploads/avatar-signature').expect(401);
  });

  it('returns a valid signature for the avatars folder, and never the secret', async () => {
    const res = await request(app)
      .post('/api/uploads/avatar-signature')
      .set(loginAs('FREELANCER'))
      .expect(200);

    expect(res.body).toMatchObject({
      cloudName: 'test-cloud',
      apiKey: 'test-api-key',
      folder: 'freelancehub/avatars',
      allowedFormats: 'jpg,jpeg,png,webp',
    });
    expect(JSON.stringify(res.body)).not.toContain('test-api-secret');

    // Cloudinary will recompute the same signature from these settings + the secret.
    const expected = cloudinary.utils.api_sign_request(
      {
        allowed_formats: res.body.allowedFormats,
        folder: res.body.folder,
        timestamp: res.body.timestamp,
      },
      'test-api-secret',
    );
    expect(res.body.signature).toBe(expected);
  });
});

describe('POST /api/uploads/job-image-signature', () => {
  it('is for employers only (403 for a freelancer)', async () => {
    await request(app)
      .post('/api/uploads/job-image-signature')
      .set(loginAs('FREELANCER'))
      .expect(403);
  });

  it('signs uploads into the jobs folder for an employer', async () => {
    const res = await request(app)
      .post('/api/uploads/job-image-signature')
      .set(loginAs('EMPLOYER'))
      .expect(200);
    expect(res.body.folder).toBe('freelancehub/jobs');
  });
});
