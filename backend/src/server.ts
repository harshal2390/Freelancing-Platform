import cron from 'node-cron';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { createSocketServer } from './lib/socket';
import { runRefundCheck, runReleaseCheck } from './services/payout.service';

// Express 5 also calls this callback when listening FAILS (e.g. the port is busy), with the error.
// Then we print it and exit with code 1, so a terminal or a host (Render) sees the crash.
const server = createApp().listen(env.port, (error?: Error) => {
  if (error) {
    console.error(`Server could not start on port ${env.port}:`, error.message);
    process.exit(1);
  }
  console.log(`Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
// Live chat (Slice 6): Socket.IO shares this HTTP server, so it runs on the same port.
const io = createSocketServer(server);

// Money leaving escrow, every minute (D-020, D-021): payouts (approved, or due for auto-release
// after 7 days), then refunds (pending ones re-read, refused ones retried). One failing check
// doesn't stop the other. noOverlap: a slow run (e.g. Stripe is slow) never runs twice at once.
const escrowCheck = cron.schedule(
  env.releaseCheckCron,
  async () => {
    try {
      const { paid, failed } = await runReleaseCheck();
      if (paid || failed) console.log(`Release check: ${paid} paid, ${failed} failed`);
    } catch (error) {
      console.error('Release check failed:', error);
    }
    try {
      const { refunded, pending, failed } = await runRefundCheck();
      if (refunded || pending || failed) {
        console.log(`Refund check: ${refunded} refunded, ${pending} pending, ${failed} failed`);
      }
    } catch (error) {
      console.error('Refund check failed:', error);
    }
  },
  { name: 'escrow-check', noOverlap: true },
);

/** On Ctrl+C or a stop signal: stop taking requests, close DB connections, then exit. */
async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down...`);
  await escrowCheck.stop(); // no new payout or refund runs
  io.close(); // closes the chat connections and the HTTP server
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
