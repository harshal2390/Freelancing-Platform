import type { Request, Response } from 'express';
import {
  createOnboardingLink,
  processStripeWebhook,
  refreshPayoutsStatus,
} from '../services/stripe.service';

/** POST /api/stripe/onboarding-link (freelancer) → { url } to Stripe's hosted onboarding */
export async function startOnboarding(req: Request, res: Response): Promise<void> {
  res.json({ url: await createOnboardingLink(req.user!.id) });
}

/** POST /api/stripe/refresh-status (freelancer) → { user } with the fresh "payouts ready" */
export async function checkPayoutsStatus(req: Request, res: Response): Promise<void> {
  res.json({ user: await refreshPayoutsStatus(req.user!.id) });
}

/** POST /api/stripe/webhook (called by Stripe, no login). req.body is the raw Buffer (app.ts). */
export async function receiveStripeWebhook(req: Request, res: Response): Promise<void> {
  await processStripeWebhook(req.body, req.get('stripe-signature'));
  res.json({ received: true });
}
