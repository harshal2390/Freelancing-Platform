import { Router } from 'express';
import {
  postCheckout,
  postContract,
  postRefreshPayment,
  showContract,
  showMyContracts,
} from '../controllers/contract.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validateBody, validateIdParam, validateQuery } from '../middlewares/validate.middleware';
import { contractsQuerySchema, hireSchema } from '../validators/contract.validator';

const router = Router();

router.use(requireAuth);

// Employers: hire from a bid, pay into escrow, and check the payment right after paying.
router.post('/', requireRole('EMPLOYER'), validateBody(hireSchema), postContract);
router.post('/:id/checkout', requireRole('EMPLOYER'), validateIdParam, postCheckout);
router.post('/:id/refresh-payment', requireRole('EMPLOYER'), validateIdParam, postRefreshPayment);

// Both sides of a contract (the service checks it's theirs).
router.get(
  '/',
  requireRole('EMPLOYER', 'FREELANCER'),
  validateQuery(contractsQuerySchema),
  showMyContracts,
);
router.get('/:id', requireRole('EMPLOYER', 'FREELANCER'), validateIdParam, showContract);

export default router;
