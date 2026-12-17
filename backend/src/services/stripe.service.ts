import { Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { stripe } from '../lib/stripe';
import { ApiError } from '../utils/ApiError';
import { getUserById, type PublicUser } from './auth.service';
import { fundContractFromSession } from './contract.service';

/**
 * "Payouts ready" (D-015): the platform can transfer money to this account
 * (transfers capability is active) and the account can pay out to a bank.
 */
function isAccountReady(account: Stripe.Account): boolean {
  return account.capabilities?.transfers === 'active' && account.payouts_enabled;
}

/**
 * "Connect Stripe" button. The first click creates the freelancer's connected account
 * (set up like Express, D-015). Every click returns a NEW one-time onboarding link,
 * because a link works once and expires within minutes.
 */
export async function createOnboardingLink(userId: string): Promise<string> {
  const profile = await prisma.freelancerProfile.findUnique({ where: { userId } });
  if (!profile) throw new ApiError(404, 'Freelancer profile not found');

  let accountId = profile.stripeAccountId;
  if (!accountId) {
    const account = await stripe.accounts.create(
      {
        country: 'US',
        business_type: 'individual',
        capabilities: { transfers: { requested: true } },
        // Same as an Express account: Stripe-hosted dashboard, the platform pays Stripe's fees
        // and covers losses, and Stripe collects the identity and bank details.
        controller: {
          stripe_dashboard: { type: 'express' },
          fees: { payer: 'application' },
          losses: { payments: 'application' },
          requirement_collection: 'stripe',
        },
      },
      // Two fast clicks send the same key, so Stripe returns the same account, not a second one.
      { idempotencyKey: `create-account-${userId}` },
    );
    accountId = account.id;
    await prisma.freelancerProfile.update({
      where: { userId },
      data: { stripeAccountId: accountId },
    });
  }

  const link = await stripe.accountLinks.create({
    account: accountId,
    type: 'account_onboarding',
    return_url: `${env.frontendUrl}/payouts?stripe=return`, // came back (not proof it's finished)
    refresh_url: `${env.frontendUrl}/payouts?stripe=refresh`, // the link expired or was used
  });
  return link.url;
}

/**
 * "Check again" (and automatically when the freelancer comes back from Stripe).
 * Coming back doesn't prove onboarding is finished, so we ask Stripe for the real status.
 */
export async function refreshPayoutsStatus(userId: string): Promise<PublicUser> {
  const profile = await prisma.freelancerProfile.findUnique({ where: { userId } });
  if (!profile?.stripeAccountId) throw new ApiError(409, 'Connect Stripe first');

  const account = await stripe.accounts.retrieve(profile.stripeAccountId);
  await prisma.freelancerProfile.update({
    where: { userId },
    data: { payoutsReady: isAccountReady(account) },
  });
  return getUserById(userId);
}

/**
 * In ONE transaction: save the event id, then apply the change. A second delivery of the
 * same event fails on the insert (unique id) and is skipped. If applying fails, the insert
 * is rolled back too, we answer 500, and Stripe retries later.
 */
async function applyEventOnce(
  event: Stripe.Event,
  apply: (tx: Prisma.TransactionClient) => Promise<unknown>,
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.processedStripeEvent.create({ data: { id: event.id, type: event.type } });
      await apply(tx);
    });
  } catch (error) {
    const isDuplicate =
      error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
    if (isDuplicate) return; // already processed: do nothing, still answer 200
    throw error;
  }
}

/**
 * Checks Stripe's signature and returns the event. A live site has two webhook endpoints with
 * their own secrets (env.ts), so we try each secret: an event signed with neither is fake → 400.
 */
function verifyStripeEvent(rawBody: Buffer, signature: string | undefined): Stripe.Event {
  const secrets = [env.stripe.webhookSecret, env.stripe.connectWebhookSecret].filter(
    (secret): secret is string => Boolean(secret),
  );
  for (const secret of secrets) {
    try {
      return stripe.webhooks.constructEvent(rawBody, signature ?? '', secret);
    } catch {
      // Not signed with this secret: try the next one.
    }
  }
  throw new ApiError(400, 'Invalid Stripe signature');
}

/**
 * POST /api/stripe/webhook. Stripe calls this when something changes.
 * 1. Check the signature, so nobody can fake a call (needs the raw body).
 * 2. Apply the events we use, each one once only (applyEventOnce).
 * 3. Ignore other event types (answer 200, store nothing).
 */
export async function processStripeWebhook(
  rawBody: Buffer,
  signature: string | undefined,
): Promise<void> {
  const event = verifyStripeEvent(rawBody, signature);

  if (event.type === 'account.updated') {
    // Events can arrive late or out of order (E16), so we don't trust the event body: we ask
    // Stripe for the account as it is NOW (D-020). If Stripe can't be reached we answer 500,
    // and Stripe sends the event again later.
    const account = await stripe.accounts.retrieve(event.data.object.id);
    await applyEventOnce(event, (tx) =>
      tx.freelancerProfile.updateMany({
        where: { stripeAccountId: account.id },
        data: { payoutsReady: isAccountReady(account) },
      }),
    );
  } else if (
    // Paid now (cards) or later (bank debits): fund the contract if it's paid (D-016).
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object;
    await applyEventOnce(event, (tx) => fundContractFromSession(tx, session));
  }
}
