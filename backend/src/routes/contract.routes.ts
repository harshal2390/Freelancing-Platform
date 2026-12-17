import { Router } from 'express';
import {
  postApprove,
  postCancel,
  postCheckout,
  postContract,
  postDeliver,
  postDispute,
  postRefreshPayment,
  showContract,
  showDashboard,
  showMyContracts,
} from '../controllers/contract.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validateBody, validateIdParam, validateQuery } from '../middlewares/validate.middleware';
import {
  contractsQuerySchema,
  deliverSchema,
  hireSchema,
  openDisputeSchema,
} from '../validators/contract.validator';

const router = Router();

router.use(requireAuth);

// Employers: hire from a bid, pay into escrow, and check the payment right after paying.
router.post('/', requireRole('EMPLOYER'), validateBody(hireSchema), postContract);
router.post('/:id/checkout', requireRole('EMPLOYER'), validateIdParam, postCheckout);
router.post('/:id/refresh-payment', requireRole('EMPLOYER'), validateIdParam, postRefreshPayment);

// Delivery and payout (D-020): the freelancer delivers, the employer approves (= pays out now).
router.post(
  '/:id/deliver',
  requireRole('FREELANCER'),
  validateIdParam,
  validateBody(deliverSchema),
  postDeliver,
);
router.post('/:id/approve', requireRole('EMPLOYER'), validateIdParam, postApprove);

// Both sides of a contract (the service checks it's theirs, and who may do what: D-021).
router.post('/:id/cancel', requireRole('EMPLOYER', 'FREELANCER'), validateIdParam, postCancel);
router.post(
  '/:id/dispute',
  requireRole('EMPLOYER', 'FREELANCER'),
  validateIdParam,
  validateBody(openDisputeSchema),
  postDispute,
);
router.get(
  '/',
  requireRole('EMPLOYER', 'FREELANCER'),
  validateQuery(contractsQuerySchema),
  showMyContracts,
);
// The dashboard's summary (most of it is about contracts and their money). Before `/:id`,
// which would read "dashboard" as an id.
router.get('/dashboard', requireRole('EMPLOYER', 'FREELANCER'), showDashboard);
router.get('/:id', requireRole('EMPLOYER', 'FREELANCER'), validateIdParam, showContract);

export default router;
