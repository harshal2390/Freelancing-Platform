// Runs before every test file, before any app code is loaded.
// Fixed test values, so tests never depend on your personal backend/.env.
// (dotenv never overwrites a variable that is already set.)
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/not_used_in_tests';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_SALT_ROUNDS = '4'; // fast hashing in tests
