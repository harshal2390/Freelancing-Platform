import { io } from 'socket.io-client';
import { getStoredToken } from './axios';

/**
 * The one Socket.IO connection, used only as a chat "doorbell" (D-019): the server sends
 * `message:new { contractId }` and the page fetches the new messages over REST.
 * AppLayout connects it after login and disconnects it on logout.
 * Where: VITE_SOCKET_URL (the live backend on Render, another address than the page). Empty
 * means the page's own address: in dev, Vite forwards /socket.io to the backend.
 * `auth` is a function so every (re)connect sends the token saved at that moment.
 */
export const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
  autoConnect: false,
  auth: (callback) => callback({ token: getStoredToken() }),
});
