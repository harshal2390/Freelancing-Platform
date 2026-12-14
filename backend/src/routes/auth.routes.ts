import { Router } from 'express';
import {
  editEmployerProfile,
  editFreelancerProfile,
  getMe,
  login,
  signup,
} from '../controllers/auth.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validateBody } from '../middlewares/validate.middleware';
import { loginSchema, signupSchema } from '../validators/auth.validator';
import { employerProfileSchema, freelancerProfileSchema } from '../validators/profile.validator';

const router = Router();

router.post('/signup', validateBody(signupSchema), signup);
router.post('/login', validateBody(loginSchema), login);
router.get('/me', requireAuth, getMe); // the user + their profile

// Profile editing: one route per role, because each role has different fields.
router.put(
  '/me/freelancer-profile',
  requireAuth,
  requireRole('FREELANCER'),
  validateBody(freelancerProfileSchema),
  editFreelancerProfile,
);
router.put(
  '/me/employer-profile',
  requireAuth,
  requireRole('EMPLOYER'),
  validateBody(employerProfileSchema),
  editEmployerProfile,
);

export default router;
