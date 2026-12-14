import { Router } from 'express';
import {
  postDecideDispute,
  postSuspendUser,
  postUnsuspendUser,
  showAdminContracts,
  showDispute,
  showDisputes,
  showOverview,
  showUsers,
} from '../controllers/admin.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validateBody, validateIdParam, validateQuery } from '../middlewares/validate.middleware';
import {
  adminContractsQuerySchema,
  adminUsersQuerySchema,
  decideDisputeSchema,
  disputesQuerySchema,
} from '../validators/admin.validator';

const router = Router();

// The admin panel (spec §3.12, D-021): admins only, everyone else gets 403.
router.use(requireAuth, requireRole('ADMIN'));

router.get('/overview', showOverview);

router.get('/disputes', validateQuery(disputesQuerySchema), showDisputes);
router.get('/disputes/:id', validateIdParam, showDispute);
router.post(
  '/disputes/:id/decide',
  validateIdParam,
  validateBody(decideDisputeSchema),
  postDecideDispute,
);

router.get('/users', validateQuery(adminUsersQuerySchema), showUsers);
router.post('/users/:id/suspend', validateIdParam, postSuspendUser);
router.post('/users/:id/unsuspend', validateIdParam, postUnsuspendUser);

router.get('/contracts', validateQuery(adminContractsQuerySchema), showAdminContracts);

export default router;
