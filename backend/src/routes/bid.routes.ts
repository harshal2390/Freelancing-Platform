import { Router } from 'express';
import {
  postBid,
  showBidderProfile,
  showJobBids,
  showMyBids,
  withdrawMyBid,
} from '../controllers/bid.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validateBody, validateIdParam, validateQuery } from '../middlewares/validate.middleware';
import { bidSchema, jobBidsQuerySchema, myBidsQuerySchema } from '../validators/bid.validator';

const router = Router();

router.use(requireAuth);

// Freelancers: place, list their own, withdraw. There is no edit route on purpose (spec §3.4).
router.post('/', requireRole('FREELANCER'), validateBody(bidSchema), postBid);
router.get('/mine', requireRole('FREELANCER'), validateQuery(myBidsQuerySchema), showMyBids);
router.patch('/:id/withdraw', requireRole('FREELANCER'), validateIdParam, withdrawMyBid);

// Employers: bids on their own job, and the profile of a freelancer who bid.
router.get('/', requireRole('EMPLOYER'), validateQuery(jobBidsQuerySchema), showJobBids);
router.get('/bidders/:id', requireRole('EMPLOYER'), validateIdParam, showBidderProfile);

export default router;
