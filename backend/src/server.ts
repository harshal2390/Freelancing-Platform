import cron from 'node-cron';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { createSocketServer } from './lib/socket';
import { runReleaseCheck } from './services/payout.service';

const server = createApp().listen(env.port, () => {
  console.log(`Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
// Live chat (Slice 6): Socket.IO shares this HTTP server, so it runs on the same port.
const io = createSocketServer(server);

// Payouts (Slice 7, D-020): pays approved contracts and auto-releases after 7 days.
// noOverlap: a slow run (e.g. Stripe is slow) is never started twice at the same time.
const releaseCheck = cron.schedule(
  env.releaseCheckCron,
  async () => {
    const { paid, failed } = await runReleaseCheck();
    if (paid || failed) console.log(`Release check: ${paid} paid, ${failed} failed`);
  },
  { name: 'release-check', noOverlap: true },
);

/** On Ctrl+C or a stop signal: stop taking requests, close DB connections, then exit. */
async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down...`);
  await releaseCheck.stop(); // no new payout runs
  io.close(); // closes the chat connections and the HTTP server
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
