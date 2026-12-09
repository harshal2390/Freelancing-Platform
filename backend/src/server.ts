import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';

const server = createApp().listen(env.port, () => {
  console.log(`Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
});

/** On Ctrl+C or a stop signal: stop taking requests, close DB connections, then exit. */
async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down...`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
