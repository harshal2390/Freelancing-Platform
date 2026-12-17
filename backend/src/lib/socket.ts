import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env';
import { authenticateSocket } from '../middlewares/auth.middleware';

/**
 * The one Socket.IO server (Slice 6, D-019), like lib/prisma.ts and lib/stripe.ts.
 * It shares Express's HTTP server, so it runs on the same port (4000), under /socket.io/.
 *
 * It is only a doorbell: it never reads or saves messages. The chat's data always goes
 * through the REST API. Each connection joins its own room, `user:<id>`, so a service can
 * reach every open tab of a user with emitToUsers.
 */
let io: Server | undefined;

const userRoom = (userId: string) => `user:${userId}`;

/** Called once, by server.ts. */
export function createSocketServer(httpServer: HttpServer): Server {
  // The live frontend is on another address (Vercel), so allow it, like Express does (app.ts).
  io = new Server(httpServer, { cors: { origin: env.frontendUrl } });
  io.use(authenticateSocket); // the login check, once per connection
  io.on('connection', (socket) => {
    // `socket.data` is our own space on the connection: the login check put the user id there.
    void socket.join(userRoom(socket.data.userId));
  });
  return io;
}

/**
 * Sends an event to every open connection of these users. A user with no open tab gets
 * nothing, which is fine: the page loads fresh data when it opens. Does nothing when the
 * socket server isn't running (tests use only the Express app).
 */
export function emitToUsers(userIds: string[], event: string, data: object): void {
  io?.to(userIds.map(userRoom)).emit(event, data);
}

/**
 * Closes every open connection of a user, e.g. when an admin suspends them (D-021). A new
 * connection is refused by the login check. Does nothing when the socket server isn't running.
 */
export function disconnectUser(userId: string): void {
  io?.in(userRoom(userId)).disconnectSockets(true);
}
