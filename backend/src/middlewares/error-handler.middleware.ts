import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/api-error.util';

interface ErrorResponseBody {
  error: { message: string };
}

function isInvalidJsonBodyError(error: unknown): boolean {
  return error instanceof SyntaxError && 'status' in error && error.status === 400;
}

/**
 * The last middleware: every error thrown in a route ends up here.
 * Express 5 also forwards errors from async handlers automatically.
 * Unknown errors are logged but never shown to the user.
 */
export function handleError(
  error: unknown,
  _req: Request,
  res: Response<ErrorResponseBody>,
  _next: NextFunction,
): void {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({ error: { message: error.message } });
    return;
  }

  if (isInvalidJsonBodyError(error)) {
    res.status(400).json({ error: { message: 'Request body is not valid JSON' } });
    return;
  }

  console.error('Unexpected error:', error);
  res.status(500).json({ error: { message: 'Internal server error' } });
}
