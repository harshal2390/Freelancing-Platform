import { Router } from 'express';
import {
  checkPayoutsStatus,
  receiveStripeWebhook,
  showMyPayouts,
  startOnboarding,
} from '../controllers/stripe.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';

const router = Router();

// Freelancers only: employers and admins have no Stripe account.
router.post('/onboarding-link', requireAuth, requireRole('FREELANCER'), startOnboarding);
router.post('/refresh-status', requireAuth, requireRole('FREELANCER'), checkPayoutsStatus);
router.get('/payouts', requireAuth, requireRole('FREELANCER'), showMyPayouts);

// Called by Stripe, not by a logged-in user: the signature check replaces login.
router.post('/webhook', receiveStripeWebhook);

export default router;
