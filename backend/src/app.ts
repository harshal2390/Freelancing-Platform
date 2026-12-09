import express, { type Express } from 'express';
import { handleError } from './middlewares/error-handler.middleware';
import { handleNotFound } from './middlewares/not-found.middleware';
import { apiRouter } from './routes/index.routes';

/** Builds the Express app without starting it, so tests can use it directly. */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  app.use('/api', apiRouter);

  app.use(handleNotFound);
  app.use(handleError);

  return app;
}
