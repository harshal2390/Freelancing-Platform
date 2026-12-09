import { Router } from 'express';
import { healthRouter } from './health.routes';

/** Mounts every feature router. The app serves this under /api. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
