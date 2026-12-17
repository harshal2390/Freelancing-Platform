import cors from 'cors';
import express, { type Express } from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import apiRoutes from './routes';

/** Builds the Express app without starting it, so tests can use it directly. */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  // The live frontend (Vercel) and the API (Render) are on different addresses, so the browser
  // asks the API first whether that address may call it (CORS). Only our own frontend may.
  // In dev, Vite's proxy makes it one address, so nothing changes there. No cookies are
  // involved: the login token travels in a header (D-003).
  app.use(cors({ origin: env.frontendUrl }));
  // Stripe signs the exact bytes it sends, so its webhook needs the raw body (a Buffer).
  // This must come before express.json(), which would turn the body into an object.
  app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }));
  app.use(express.json());

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
