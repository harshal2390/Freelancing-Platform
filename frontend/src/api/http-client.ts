const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api';

/** Thrown when the API answers with a non-2xx status. Keeps the status and the JSON body. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.body = body;
  }
}

async function readJsonBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * The single place where the frontend calls the backend.
 * Returns the parsed JSON on success and throws ApiRequestError otherwise.
 * A network failure (server unreachable) throws the browser's own TypeError.
 */
export async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  const body = await readJsonBody(response);

  if (!response.ok) {
    throw new ApiRequestError(response.status, `Request failed: ${response.status} ${path}`, body);
  }
  return body as T;
}
