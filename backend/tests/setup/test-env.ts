// Runs before every test file, before any app code is loaded.
// Fixed test values, so tests never depend on your personal backend/.env.
// (dotenv never overwrites a variable that is already set.)
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/not_used_in_tests';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_SALT_ROUNDS = '4'; // fast hashing in tests
process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
process.env.CLOUDINARY_API_KEY = 'test-api-key';
process.env.CLOUDINARY_API_SECRET = 'test-api-secret';
process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key_for_tests'; // no network: Stripe calls are mocked
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.STRIPE_CONNECT_WEBHOOK_SECRET = 'whsec_test_connect_secret'; // the live site's 2nd endpoint
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.AUTO_RELEASE_MINUTES = '10080'; // 7 days
process.env.RELEASE_CHECK_CRON = '* * * * *'; // never started in tests (server.ts starts it)
