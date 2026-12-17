import axios, { isAxiosError } from 'axios';

const TOKEN_STORAGE_KEY = 'freelancehub.accessToken';

export const getStoredToken = () => localStorage.getItem(TOKEN_STORAGE_KEY);
export const saveToken = (token: string) => localStorage.setItem(TOKEN_STORAGE_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_STORAGE_KEY);

/**
 * The one axios instance for every backend call. In dev, Vite proxies /api to the backend.
 * On the live site VITE_API_BASE_URL is the backend's full address (Render).
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  // 70 s: the live backend runs on Render's free plan, which sleeps after 15 minutes without
  // visitors and takes about a minute to wake up. The first call after that must wait for it.
  timeout: 70_000,
});

// Attach the login token to every request.
api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** A backend error in one simple shape: status, a readable message and per-field messages. */
export interface ApiError {
  status?: number;
  message: string;
  fieldErrors: Record<string, string>;
}

interface ErrorBody {
  error?: { message?: string; details?: Record<string, string[] | undefined> };
}

/** Converts anything axios throws into an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (!isAxiosError<ErrorBody>(error)) {
    return { message: 'Something went wrong. Please try again.', fieldErrors: {} };
  }
  if (!error.response) {
    return {
      message: 'Cannot reach the server. Check your connection and try again.',
      fieldErrors: {},
    };
  }

  const body = error.response.data?.error;
  const fieldErrors: Record<string, string> = {};
  for (const [field, messages] of Object.entries(body?.details ?? {})) {
    if (messages?.[0]) fieldErrors[field] = messages[0];
  }

  return {
    status: error.response.status,
    message: body?.message ?? 'Something went wrong. Please try again.',
    fieldErrors,
  };
}
