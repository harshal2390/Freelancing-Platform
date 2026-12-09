/**
 * An error with an HTTP status code. Throw it from services or controllers,
 * e.g. `throw new ApiError(404, 'Job not found')`, and the error handler
 * turns it into a JSON response.
 */
export class ApiError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}
