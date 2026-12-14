import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';

/** No route matched: answer with a JSON 404. */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Last middleware: every thrown error ends up here (Express 5 also catches async errors).
 * Unknown errors are logged but never shown to the user.
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      error: { message: error.message, ...(error.details && { details: error.details }) },
    });
    return;
  }

  const isInvalidJson = error instanceof SyntaxError && 'status' in error && error.status === 400;
  if (isInvalidJson) {
    res.status(400).json({ error: { message: 'Request body is not valid JSON' } });
    return;
  }

  console.error('Unexpected error:', error);
  res.status(500).json({ error: { message: 'Internal server error' } });
}
