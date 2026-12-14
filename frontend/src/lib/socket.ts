import { io } from 'socket.io-client';
import { getStoredToken } from './axios';

/**
 * The one Socket.IO connection, used only as a chat "doorbell" (D-019): the server sends
 * `message:new { contractId }` and the page fetches the new messages over REST.
 * AppLayout connects it after login and disconnects it on logout.
 * Same address as the page: in dev, Vite forwards /socket.io to the backend.
 * `auth` is a function so every (re)connect sends the token saved at that moment.
 */
export const socket = io({
  autoConnect: false,
  auth: (callback) => callback({ token: getStoredToken() }),
});
