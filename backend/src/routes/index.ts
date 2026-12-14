import { Router } from 'express';
import { prisma } from '../lib/prisma';
import adminRoutes from './admin.routes';
import authRoutes from './auth.routes';
import bidRoutes from './bid.routes';
import contractRoutes from './contract.routes';
import jobRoutes from './job.routes';
import messageRoutes from './message.routes';
import stripeRoutes from './stripe.routes';
import uploadRoutes from './upload.routes';

/** All API routes. The app serves this router under /api. */
const router = Router();

/** GET /api/health: 200 when the API and database are up, 503 when the database is down. */
router.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'ok' });
  } catch (error) {
    console.error('Database health check failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ status: 'ok', database: 'down' });
  }
});

router.use('/auth', authRoutes);
router.use('/jobs', jobRoutes);
router.use('/uploads', uploadRoutes);
router.use('/stripe', stripeRoutes);
router.use('/bids', bidRoutes);
router.use('/contracts', contractRoutes);
router.use('/messages', messageRoutes);
router.use('/admin', adminRoutes);

export default router;
