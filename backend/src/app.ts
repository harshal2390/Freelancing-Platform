import express, { type Express } from 'express';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import apiRoutes from './routes';

/** Builds the Express app without starting it, so tests can use it directly. */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  // Stripe signs the exact bytes it sends, so its webhook needs the raw body (a Buffer).
  // This must come before express.json(), which would turn the body into an object.
  app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }));
  app.use(express.json());

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
