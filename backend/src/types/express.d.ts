import type { AuthUser } from '../services/auth.service';

// Adds `req.user` to Express's Request type. It is set by requireAuth.
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
