import { Router } from 'express';
import { signAvatarUpload, signJobImageUpload } from '../controllers/upload.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);
router.post('/avatar-signature', signAvatarUpload);
router.post('/job-image-signature', requireRole('EMPLOYER'), signJobImageUpload);

export default router;
