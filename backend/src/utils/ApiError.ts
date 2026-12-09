/**
 * An error with an HTTP status code, e.g. `throw new ApiError(404, 'Job not found')`.
 * The error middleware turns it into a JSON response.
 */
export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: Record<string, string[] | undefined>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
