import 'dotenv/config';
import cron from 'node-cron';

/** Reads a required environment variable. The app stops at startup if it is missing. */
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}. Check backend/.env`);
  }
  return value;
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long. Check backend/.env');
}

// Test mode only (D-004): a live key would move real money, so the app refuses to start with one.
const stripeSecretKey = required('STRIPE_SECRET_KEY');
if (!stripeSecretKey.startsWith('sk_test_')) {
  throw new Error(
    'STRIPE_SECRET_KEY must be a TEST key (starts with sk_test_). Check backend/.env',
  );
}

// Only the freelancer pays a fee (spec §3.7): a whole percent of the price. Empty = the default 10.
const platformFeePercent = Number(process.env.PLATFORM_FEE_PERCENT || 10);
if (!Number.isInteger(platformFeePercent) || platformFeePercent < 0 || platformFeePercent > 50) {
  throw new Error('PLATFORM_FEE_PERCENT must be a whole number from 0 to 50. Check backend/.env');
}

// Auto-release (spec §3.6, D-020): minutes after delivery. Empty = 10080 (7 days). A small value
// (e.g. 2) makes testing quick.
const autoReleaseMinutes = Number(process.env.AUTO_RELEASE_MINUTES || 7 * 24 * 60);
if (!Number.isInteger(autoReleaseMinutes) || autoReleaseMinutes < 1) {
  throw new Error(
    'AUTO_RELEASE_MINUTES must be a whole number of minutes, 1 or more. Check backend/.env',
  );
}

// How often the payout check runs, as a cron pattern. Empty = every minute.
const releaseCheckCron = process.env.RELEASE_CHECK_CRON || '* * * * *';
if (!cron.validate(releaseCheckCron)) {
  throw new Error('RELEASE_CHECK_CRON must be a cron pattern like "* * * * *". Check backend/.env');
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS ?? 12),
  // Image uploads (D-014). The secret only signs uploads and never leaves the backend.
  cloudinary: {
    cloudName: required('CLOUDINARY_CLOUD_NAME'),
    apiKey: required('CLOUDINARY_API_KEY'),
    apiSecret: required('CLOUDINARY_API_SECRET'),
  },
  // Payments (D-004, D-015). Both secrets stay in the backend.
  stripe: {
    secretKey: stripeSecretKey,
    // Locally `stripe listen` forwards every event with ONE secret. A live site has two Stripe
    // webhook endpoints, each with its own secret: "Your account" (the checkout events) and
    // "Connected accounts" (account.updated). The second one is optional (empty locally).
    webhookSecret: required('STRIPE_WEBHOOK_SECRET'), // "whsec_..." (stripe listen, or endpoint 1)
    connectWebhookSecret: process.env.STRIPE_CONNECT_WEBHOOK_SECRET || undefined, // endpoint 2
  },
  // Where Stripe sends people back (after onboarding, or after a payment that needs a redirect).
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  // The freelancer's fee in percent, saved on each contract when it's created (D-016).
  platformFeePercent,
  // Payouts (D-020): the auto-release delay and the schedule of the check that pays out.
  autoReleaseMinutes,
  releaseCheckCron,
} as const;
