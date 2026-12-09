import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/api-error.util';

/** Runs when no route matched: turns it into a JSON 404. */
export function handleNotFound(req: Request, _res: Response, next: NextFunction): void {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}
