import jwt from 'jsonwebtoken';
import type { Socket } from 'socket.io';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { emitToUsers } from '../src/lib/socket';
import { authenticateSocket } from '../src/middlewares/auth.middleware';
import { createAccessToken } from '../src/services/auth.service';

// Fake database: each test decides what Prisma "returns".
jest.mock('../src/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    contract: { findUnique: jest.fn(), findMany: jest.fn() },
    message: { findMany: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  },
}));

// Fake doorbell (D-019): we only check whom it rings for, and with what.
jest.mock('../src/lib/socket', () => ({ emitToUsers: jest.fn() }));

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const ringDoorbell = emitToUsers as jest.Mock;
const app = createApp();

const FREELANCER_ID = '11111111-1111-4111-8111-111111111111';
const OUTSIDER_ID = '22222222-2222-4222-8222-222222222222';
const EMPLOYER_ID = '33333333-3333-4333-8333-333333333333';
const CONTRACT_ID = '77777777-7777-4777-8777-777777777777';
const SECRET = 'test-secret-that-is-at-least-32-characters-long'; // same as tests/setup/test-env.ts

/** Pretends this user is logged in (requireAuth reads the user from the DB). */
function loginAs(role: 'FREELANCER' | 'EMPLOYER' | 'ADMIN', id: string) {
  db.user.findUnique.mockResolvedValue({ id, role, status: 'ACTIVE' });
  return { Authorization: `Bearer ${createAccessToken(id)}` };
}
const asEmployer = () => loginAs('EMPLOYER', EMPLOYER_ID);
const asFreelancer = () => loginAs('FREELANCER', FREELANCER_ID);
const asOutsider = () => loginAs('FREELANCER', OUTSIDER_ID);

/** The contract behind the chat, as the service selects it. */
const chatContract = (status = 'ACTIVE') => ({
  id: CONTRACT_ID,
  employerId: EMPLOYER_ID,
  freelancerId: FREELANCER_ID,
  status,
});

const savedMessage = {
  id: '88888888-8888-4888-8888-888888888888',
  contractId: CONTRACT_ID,
  senderId: FREELANCER_ID,
  text: 'Hi! I can start today.',
  readAt: null,
  createdAt: '2026-12-12T10:00:00.000Z',
};

describe('GET /api/messages?contractId=', () => {
  const url = `/api/messages?contractId=${CONTRACT_ID}`;

  it('shows the chat to its employer, oldest first', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());
    db.message.findMany.mockResolvedValue([savedMessage]);

    const res = await request(app).get(url).set(asEmployer());

    expect(res.status).toBe(200);
    expect(res.body.messages).toEqual([savedMessage]);
    expect(db.message.findMany).toHaveBeenCalledWith({
      where: { contractId: CONTRACT_ID },
      orderBy: { createdAt: 'asc' },
    });
  });

  it('shows the chat to its freelancer', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());
    db.message.findMany.mockResolvedValue([savedMessage]);

    const res = await request(app).get(url).set(asFreelancer());
    expect(res.status).toBe(200);
  });

  it('answers 404 to anyone else, and reads no messages', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());

    const res = await request(app).get(url).set(asOutsider());

    expect(res.status).toBe(404);
    expect(db.message.findMany).not.toHaveBeenCalled();
  });

  it('answers 404 when the contract does not exist', async () => {
    db.contract.findUnique.mockResolvedValue(null);

    const res = await request(app).get(url).set(asEmployer());
    expect(res.status).toBe(404);
  });

  it('an admin reads the chat of a DISPUTED contract, to decide (D-021)', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract('DISPUTED'));
    db.message.findMany.mockResolvedValue([savedMessage]);

    const res = await request(app).get(url).set(loginAs('ADMIN', OUTSIDER_ID));

    expect(res.status).toBe(200);
    expect(res.body.messages).toEqual([savedMessage]);
  });

  it.each(['AWAITING_FUNDING', 'ACTIVE', 'DELIVERED', 'COMPLETED', 'CANCELLED'])(
    'an admin gets 404 for a %s contract, and reads no messages',
    async (status) => {
      db.contract.findUnique.mockResolvedValue(chatContract(status));

      const res = await request(app).get(url).set(loginAs('ADMIN', OUTSIDER_ID));

      expect(res.status).toBe(404);
      expect(db.message.findMany).not.toHaveBeenCalled();
    },
  );

  it('refuses visitors who are not logged in (401)', async () => {
    expect((await request(app).get(url)).status).toBe(401);
  });

  it('answers 400 for a missing or bad contract id', async () => {
    expect((await request(app).get('/api/messages').set(asEmployer())).status).toBe(400);
    const res = await request(app).get('/api/messages?contractId=abc').set(asEmployer());
    expect(res.status).toBe(400);
    expect(res.body.error.details.contractId).toBeDefined();
  });
});

describe('POST /api/messages', () => {
  const send = (body: object, headers = asFreelancer()) =>
    request(app).post('/api/messages').set(headers).send(body);

  it('saves the trimmed text, then rings both people with only the contract id', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());
    db.message.create.mockResolvedValue(savedMessage);

    const res = await send({ contractId: CONTRACT_ID, text: '  Hi! I can start today.  ' });

    expect(res.status).toBe(201);
    expect(res.body.message).toEqual(savedMessage);
    expect(db.message.create).toHaveBeenCalledWith({
      data: { contractId: CONTRACT_ID, senderId: FREELANCER_ID, text: 'Hi! I can start today.' },
    });
    expect(ringDoorbell).toHaveBeenCalledTimes(1);
    expect(ringDoorbell).toHaveBeenCalledWith([EMPLOYER_ID, FREELANCER_ID], 'message:new', {
      contractId: CONTRACT_ID,
    });
    // Saved first, rung second: a ring always means the message is in the database.
    expect(db.message.create.mock.invocationCallOrder[0]).toBeLessThan(
      ringDoorbell.mock.invocationCallOrder[0],
    );
  });

  it.each(['AWAITING_FUNDING', 'ACTIVE', 'DELIVERED', 'DISPUTED'])(
    'allows a message while the contract is %s',
    async (status) => {
      db.contract.findUnique.mockResolvedValue(chatContract(status));
      db.message.create.mockResolvedValue(savedMessage);

      const res = await send({ contractId: CONTRACT_ID, text: 'Hello' }, asEmployer());
      expect(res.status).toBe(201);
    },
  );

  it.each(['COMPLETED', 'CANCELLED'])(
    'refuses with 409 once the contract is %s (read-only), saves nothing and rings no one',
    async (status) => {
      db.contract.findUnique.mockResolvedValue(chatContract(status));

      const res = await send({ contractId: CONTRACT_ID, text: 'Hello' });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('This contract is closed, so its chat is read-only');
      expect(db.message.create).not.toHaveBeenCalled();
      expect(ringDoorbell).not.toHaveBeenCalled();
    },
  );

  it('answers 404 to anyone else, saves nothing and rings no one', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());

    const res = await send({ contractId: CONTRACT_ID, text: 'Hello' }, asOutsider());

    expect(res.status).toBe(404);
    expect(db.message.create).not.toHaveBeenCalled();
    expect(ringDoorbell).not.toHaveBeenCalled();
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['2001 characters', 'a'.repeat(2001)],
  ])('refuses %s text with 400', async (_label, text) => {
    const res = await send({ contractId: CONTRACT_ID, text });

    expect(res.status).toBe(400);
    expect(res.body.error.details.text).toBeDefined();
    expect(db.message.create).not.toHaveBeenCalled();
  });

  it('accepts exactly 2000 characters', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());
    db.message.create.mockResolvedValue(savedMessage);

    const res = await send({ contractId: CONTRACT_ID, text: 'a'.repeat(2000) });
    expect(res.status).toBe(201);
  });

  it('refuses a missing text or a bad contract id with 400', async () => {
    expect((await send({ contractId: CONTRACT_ID })).status).toBe(400);
    expect((await send({ contractId: 'abc', text: 'Hello' })).status).toBe(400);
  });

  it('refuses admins with 403', async () => {
    const res = await send(
      { contractId: CONTRACT_ID, text: 'Hello' },
      loginAs('ADMIN', OUTSIDER_ID),
    );
    expect(res.status).toBe(403);
  });

  it('rings no one when saving fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {}); // the 500 is logged on purpose
    db.contract.findUnique.mockResolvedValue(chatContract());
    db.message.create.mockRejectedValue(new Error('database is down'));

    const res = await send({ contractId: CONTRACT_ID, text: 'Hello' });

    expect(res.status).toBe(500);
    expect(ringDoorbell).not.toHaveBeenCalled();
  });
});

describe('GET /api/messages/conversations', () => {
  const url = '/api/messages/conversations';

  /** A contract as Prisma returns it with the inbox's include (only the fields that matter). */
  const contractRow = (
    id: string,
    hiredAt: string,
    lastMessage: Record<string, unknown> | null,
    unread: number,
  ) => ({
    id,
    employerId: EMPLOYER_ID,
    freelancerId: FREELANCER_ID,
    status: 'ACTIVE',
    createdAt: new Date(hiredAt),
    messages: lastMessage ? [lastMessage] : [],
    _count: { messages: unread },
  });
  const messageAt = (id: string, sentAt: string) => ({
    ...savedMessage,
    id,
    createdAt: new Date(sentAt),
  });

  it('lists every chat, the most recent first, with the last message and the unread count', async () => {
    db.contract.findMany.mockResolvedValue([
      contractRow('old-chat', '2026-12-01T09:00:00Z', messageAt('m1', '2026-12-05T09:00:00Z'), 0),
      contractRow('new-hire', '2026-12-10T09:00:00Z', null, 0), // no messages: counts from the hire
      contractRow('busy-chat', '2026-12-02T09:00:00Z', messageAt('m2', '2026-12-12T10:00:00Z'), 2),
    ]);

    const res = await request(app).get(url).set(asFreelancer());

    expect(res.status).toBe(200);
    const conversations = res.body.conversations;
    expect(conversations.map((c: { id: string }) => c.id)).toEqual([
      'busy-chat',
      'new-hire',
      'old-chat',
    ]);
    expect(conversations[0]).toMatchObject({ unreadCount: 2, lastMessage: { id: 'm2' } });
    expect(conversations[1]).toMatchObject({ unreadCount: 0, lastMessage: null });
    // Prisma's helper fields don't reach the browser.
    expect(conversations[0]).not.toHaveProperty('messages');
    expect(conversations[0]).not.toHaveProperty('_count');
  });

  it('asks only for your own contracts, and counts only the other person’s unread messages', async () => {
    db.contract.findMany.mockResolvedValue([]);

    const res = await request(app).get(url).set(asEmployer());

    expect(res.status).toBe(200);
    expect(res.body.conversations).toEqual([]);
    const query = db.contract.findMany.mock.calls[0][0];
    expect(query.where).toEqual({
      OR: [{ employerId: EMPLOYER_ID }, { freelancerId: EMPLOYER_ID }],
    });
    expect(query.include.messages).toEqual({ orderBy: { createdAt: 'desc' }, take: 1 });
    expect(query.include._count).toEqual({
      select: { messages: { where: { senderId: { not: EMPLOYER_ID }, readAt: null } } },
    });
    // The same public details as the contract pages: no Checkout Session id, no emails.
    expect(query.omit).toEqual({ checkoutSessionId: true });
    expect(query.include.employer.select.email).toBeUndefined();
    expect(query.include.freelancer.select.email).toBeUndefined();
  });

  it('refuses admins (403) and visitors who are not logged in (401)', async () => {
    expect((await request(app).get(url).set(loginAs('ADMIN', OUTSIDER_ID))).status).toBe(403);
    expect((await request(app).get(url)).status).toBe(401);
  });
});

describe('POST /api/messages/read', () => {
  const markRead = (body: object, headers = asEmployer()) =>
    request(app).post('/api/messages/read').set(headers).send(body);

  it('marks only the other person’s unread messages as read, and rings no one', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());
    db.message.updateMany.mockResolvedValue({ count: 2 });

    const res = await markRead({ contractId: CONTRACT_ID });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 2 });
    expect(db.message.updateMany).toHaveBeenCalledWith({
      where: { contractId: CONTRACT_ID, senderId: { not: EMPLOYER_ID }, readAt: null },
      data: { readAt: expect.any(Date) },
    });
    expect(ringDoorbell).not.toHaveBeenCalled(); // no "Seen" ticks (spec §3.10)
  });

  it('works for the freelancer, also on a closed contract (reading never closes)', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract('COMPLETED'));
    db.message.updateMany.mockResolvedValue({ count: 0 });

    const res = await markRead({ contractId: CONTRACT_ID }, asFreelancer());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 0 });
    expect(db.message.updateMany.mock.calls[0][0].where.senderId).toEqual({ not: FREELANCER_ID });
  });

  it('answers 404 to anyone else and marks nothing', async () => {
    db.contract.findUnique.mockResolvedValue(chatContract());

    const res = await markRead({ contractId: CONTRACT_ID }, asOutsider());

    expect(res.status).toBe(404);
    expect(db.message.updateMany).not.toHaveBeenCalled();
  });

  it('answers 404 when the contract does not exist', async () => {
    db.contract.findUnique.mockResolvedValue(null);
    expect((await markRead({ contractId: CONTRACT_ID })).status).toBe(404);
  });

  it('answers 400 for a missing or bad contract id', async () => {
    expect((await markRead({})).status).toBe(400);
    const res = await markRead({ contractId: 'abc' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.contractId).toBeDefined();
    expect(db.message.updateMany).not.toHaveBeenCalled();
  });

  it('refuses admins (403) and visitors who are not logged in (401)', async () => {
    const asAdmin = loginAs('ADMIN', OUTSIDER_ID);
    expect((await markRead({ contractId: CONTRACT_ID }, asAdmin)).status).toBe(403);
    const anonymous = await request(app)
      .post('/api/messages/read')
      .send({ contractId: CONTRACT_ID });
    expect(anonymous.status).toBe(401);
  });
});

describe('Socket login check (authenticateSocket)', () => {
  /** A socket as Socket.IO hands it to the check: the handshake, and an empty data space. */
  const fakeSocket = (auth: Record<string, unknown>) =>
    ({ handshake: { auth }, data: {} }) as unknown as Socket;

  /** Runs the check. Returns what it passed to next(): undefined means "let in". */
  async function runLoginCheck(socket: Socket): Promise<Error | undefined> {
    const next = jest.fn();
    await authenticateSocket(socket, next);
    expect(next).toHaveBeenCalledTimes(1);
    return next.mock.calls[0][0];
  }

  it('lets a logged-in user in and remembers who they are', async () => {
    db.user.findUnique.mockResolvedValue({ id: FREELANCER_ID, status: 'ACTIVE' });
    const socket = fakeSocket({ token: createAccessToken(FREELANCER_ID) });

    expect(await runLoginCheck(socket)).toBeUndefined();
    expect(socket.data.userId).toBe(FREELANCER_ID);
    expect(db.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: FREELANCER_ID } }),
    );
  });

  it('refuses a connection without a token, or with a token that is not text', async () => {
    expect((await runLoginCheck(fakeSocket({})))?.message).toBe('Login required');
    expect((await runLoginCheck(fakeSocket({ token: 123 })))?.message).toBe('Login required');
  });

  it('refuses a fake token and an expired token', async () => {
    expect((await runLoginCheck(fakeSocket({ token: 'not-a-jwt' })))?.message).toBe(
      'Invalid token',
    );
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, SECRET, {
      subject: FREELANCER_ID,
    });
    expect((await runLoginCheck(fakeSocket({ token: expired })))?.message).toBe(
      'Session expired, please log in again',
    );
  });

  it('refuses a deleted user and a suspended user', async () => {
    const token = createAccessToken(FREELANCER_ID);

    db.user.findUnique.mockResolvedValue(null);
    expect((await runLoginCheck(fakeSocket({ token })))?.message).toBe('Login required');

    db.user.findUnique.mockResolvedValue({ id: FREELANCER_ID, status: 'SUSPENDED' });
    expect((await runLoginCheck(fakeSocket({ token })))?.message).toBe('This account is suspended');
  });

  it('hides unexpected errors (e.g. the database is down) from the browser', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {}); // logged on purpose
    db.user.findUnique.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:5432'));

    const error = await runLoginCheck(fakeSocket({ token: createAccessToken(FREELANCER_ID) }));

    expect(error?.message).toBe('Something went wrong. Please try again.');
  });
});
