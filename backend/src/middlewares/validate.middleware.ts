import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ApiError } from '../utils/ApiError';

/**
 * Validates `req.body` with a zod schema. On success the body is replaced with the
 * cleaned data; on failure it responds 400 with one message list per field.
 */
export function validateBody(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      throw new ApiError(400, 'Validation failed', z.flattenError(result.error).fieldErrors);
    }
    req.body = result.data;
    next();
  };
}

/**
 * Validates the query string (`?search=...`). In Express 5 `req.query` is read-only,
 * so the cleaned values go to `res.locals.query` for the controller to read.
 */
export function validateQuery(schema: z.ZodType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      throw new ApiError(400, 'Invalid filters', z.flattenError(result.error).fieldErrors);
    }
    res.locals.query = result.data;
    next();
  };
}

/**
 * Checks that `:id` in the URL is a uuid. Without this, `/jobs/abc` makes Prisma throw
 * (our ids are Postgres uuid columns) and the user would get a 500 instead of a 404.
 */
export function validateIdParam(req: Request, _res: Response, next: NextFunction): void {
  if (!z.uuid().safeParse(req.params.id).success) throw new ApiError(404, 'Not found');
  next();
}
