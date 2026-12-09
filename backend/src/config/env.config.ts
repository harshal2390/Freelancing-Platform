import 'dotenv/config';

/**
 * Reads an environment variable and stops the app at startup if it is missing,
 * so a bad setup fails loudly instead of breaking later at random.
 */
function readRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}. Check backend/.env`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: readRequiredEnv('DATABASE_URL'),
} as const;
