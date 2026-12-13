import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { createSocketServer } from './lib/socket';

const server = createApp().listen(env.port, () => {
  console.log(`Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
// Live chat (Slice 6): Socket.IO shares this HTTP server, so it runs on the same port.
const io = createSocketServer(server);

/** On Ctrl+C or a stop signal: stop taking requests, close DB connections, then exit. */
async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down...`);
  io.close(); // closes the chat connections and the HTTP server
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
