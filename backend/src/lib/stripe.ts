import Stripe from 'stripe';
import { env } from '../config/env';

/**
 * The one Stripe client for the whole backend (like lib/prisma.ts).
 * Test mode only: env.ts refuses any key that isn't "sk_test_..." (D-004).
 * The API version is the one this SDK version was built for.
 */
export const stripe = new Stripe(env.stripe.secretKey);
