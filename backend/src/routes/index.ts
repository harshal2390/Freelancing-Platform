import { Router } from 'express';
import { prisma } from '../lib/prisma';
import authRoutes from './auth.routes';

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

export default router;
