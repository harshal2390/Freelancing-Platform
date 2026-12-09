import { createApp } from './app';
import { env } from './config/env.config';
import { prisma } from './lib/prisma.client';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
});

/** On Ctrl+C or a stop signal: stop taking requests, close DB connections, then exit. */
async function shutDownGracefully(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down...`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutDownGracefully('SIGINT'));
process.on('SIGTERM', () => void shutDownGracefully('SIGTERM'));
