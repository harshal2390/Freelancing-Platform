import { Prisma, type User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { requireRole } from '../src/middlewares/auth.middleware';
import { createAccessToken, verifyAccessToken } from '../src/services/auth.service';

// Fake database: each test decides what Prisma "returns".
jest.mock('../src/lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn(), create: jest.fn() } },
}));

const findUniqueUser = prisma.user.findUnique as jest.Mock;
const createUser = prisma.user.create as jest.Mock;
const app = createApp();

const PASSWORD = 'correct-horse-123';
const validSignup = {
  fullName: 'Asha Patel',
  email: 'asha@example.com',
  password: PASSWORD,
  role: 'EMPLOYER',
};

/**
 * Fake findUnique that behaves like our Prisma client: the password hash is hidden
 * unless the query asks for it with `omit: { passwordHash: false }` (login does).
 */
function returnsUser(user: User | null) {
  return ({ omit }: { omit?: { passwordHash?: boolean } } = {}) => {
    if (!user || omit?.passwordHash === false) return Promise.resolve(user);
    const { passwordHash, ...publicUser } = user;
    return Promise.resolve(publicUser);
  };
}

/** A fake user row, like the one in the database. */
function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'asha@example.com',
    passwordHash: bcrypt.hashSync(PASSWORD, 4),
    fullName: 'Asha Patel',
    role: 'EMPLOYER',
    status: 'ACTIVE',
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
    ...overrides,
  };
}

describe('POST /api/auth/signup', () => {
  beforeEach(() => {
    findUniqueUser.mockImplementation(returnsUser(null));
    createUser.mockImplementation(({ data }) => returnsUser(buildUser(data))());
  });

  it('creates the user and returns a token without the password hash', async () => {
    const response = await request(app).post('/api/auth/signup').send(validSignup);

    expect(response.status).toBe(201);
    expect(typeof response.body.accessToken).toBe('string');
    expect(response.body.user).toMatchObject({ email: 'asha@example.com', role: 'EMPLOYER' });
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('stores a bcrypt hash, never the plain password, and lower-cases the email', async () => {
    await request(app)
      .post('/api/auth/signup')
      .send({ ...validSignup, email: '  Asha@Example.COM ' });

    const saved = createUser.mock.calls[0][0].data;
    expect(saved.email).toBe('asha@example.com');
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('returns 409 for an email that is already registered', async () => {
    findUniqueUser.mockImplementation(returnsUser(buildUser()));

    const response = await request(app).post('/api/auth/signup').send(validSignup);

    expect(response.status).toBe(409);
    expect(createUser).not.toHaveBeenCalled();
  });

  it('returns 409 when the unique index catches a duplicate at the same moment', async () => {
    createUser.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    const response = await request(app).post('/api/auth/signup').send(validSignup);

    expect(response.status).toBe(409);
  });

  it('returns 400 with a message per invalid field', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({ fullName: 'A', email: 'not-an-email', password: 'short', role: 'EMPLOYER' });

    expect(response.status).toBe(400);
    expect(Object.keys(response.body.error.details).sort()).toEqual([
      'email',
      'fullName',
      'password',
    ]);
  });

  it('never allows signing up as ADMIN', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({ ...validSignup, role: 'ADMIN' });

    expect(response.status).toBe(400);
    expect(createUser).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for the right email and password', async () => {
    findUniqueUser.mockImplementation(returnsUser(buildUser()));

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ASHA@example.com', password: PASSWORD });

    expect(response.status).toBe(200);
    expect(typeof response.body.accessToken).toBe('string');
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    findUniqueUser.mockImplementationOnce(returnsUser(buildUser()));
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: 'wrong-password' });

    findUniqueUser.mockImplementationOnce(returnsUser(null));
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever-123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('blocks a suspended user with 403', async () => {
    findUniqueUser.mockImplementation(returnsUser(buildUser({ status: 'SUSPENDED' })));

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: PASSWORD });

    expect(response.status).toBe(403);
  });
});

describe('GET /api/auth/me', () => {
  const asUser = (token: string) =>
    request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

  it('returns 401 without a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  it('returns 401 for a token signed with another secret', async () => {
    const forged = jwt.sign({}, 'some-other-secret-that-is-long-enough!!', { subject: 'x' });
    expect((await asUser(forged)).status).toBe(401);
  });

  it('returns the current user for a valid token', async () => {
    const user = buildUser();
    findUniqueUser.mockImplementation(returnsUser(user));

    const response = await asUser(createAccessToken(user.id));

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ id: user.id, fullName: 'Asha Patel' });
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('blocks a user who was suspended after logging in', async () => {
    const user = buildUser({ status: 'SUSPENDED' });
    findUniqueUser.mockImplementation(returnsUser(user));

    expect((await asUser(createAccessToken(user.id))).status).toBe(403);
  });

  it('returns 401 when the user behind a valid token no longer exists', async () => {
    findUniqueUser.mockImplementation(returnsUser(null));

    expect((await asUser(createAccessToken('deleted-user-id'))).status).toBe(401);
  });
});

describe('access tokens', () => {
  const secret = process.env.JWT_SECRET as string;

  it('verifies back to the same user id', () => {
    expect(verifyAccessToken(createAccessToken('user-123'))).toBe('user-123');
  });

  it('rejects an expired token', () => {
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, secret, {
      subject: 'user-123',
    });
    expect(() => verifyAccessToken(expired)).toThrow('Session expired, please log in again');
  });

  it('rejects a token whose content was changed', () => {
    const [header, , signature] = createAccessToken('user-123').split('.');
    const fakePayload = Buffer.from(JSON.stringify({ sub: 'admin-user' })).toString('base64url');
    expect(() => verifyAccessToken(`${header}.${fakePayload}.${signature}`)).toThrow(
      'Invalid token',
    );
  });

  it('rejects an unsigned token (alg "none")', () => {
    const unsigned = jwt.sign({}, '', { algorithm: 'none', subject: 'user-123' });
    expect(() => verifyAccessToken(unsigned)).toThrow('Invalid token');
  });
});

describe('requireRole', () => {
  function runRequireRole(user: Request['user']) {
    const next: NextFunction = jest.fn();
    requireRole('EMPLOYER')({ user } as Request, {} as Response, next);
    return next;
  }

  it('lets an allowed role through', () => {
    expect(runRequireRole({ id: 'u1', role: 'EMPLOYER' })).toHaveBeenCalled();
  });

  it('blocks another role with 403', () => {
    expect(() => runRequireRole({ id: 'u1', role: 'FREELANCER' })).toThrow(
      expect.objectContaining({ statusCode: 403 }),
    );
  });

  it('returns 401 when nobody is logged in', () => {
    expect(() => runRequireRole(undefined)).toThrow(expect.objectContaining({ statusCode: 401 }));
  });
});
