import { Router } from 'express';
import {
  browseJobs,
  editJob,
  postJob,
  removeJob,
  showJob,
  showMyJobs,
} from '../controllers/job.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validateBody, validateIdParam, validateQuery } from '../middlewares/validate.middleware';
import { jobSchema, listJobsQuerySchema, myJobsQuerySchema } from '../validators/job.validator';

const router = Router();

router.use(requireAuth); // no public job board: login required (D-010)

router.get('/', validateQuery(listJobsQuerySchema), browseJobs);
// '/mine' must come before '/:id', otherwise Express reads "mine" as an id.
router.get('/mine', requireRole('EMPLOYER'), validateQuery(myJobsQuerySchema), showMyJobs);
router.post('/', requireRole('EMPLOYER'), validateBody(jobSchema), postJob);
router.get('/:id', validateIdParam, showJob);
router.put('/:id', requireRole('EMPLOYER'), validateIdParam, validateBody(jobSchema), editJob);
router.delete('/:id', requireRole('EMPLOYER'), validateIdParam, removeJob);

export default router;
