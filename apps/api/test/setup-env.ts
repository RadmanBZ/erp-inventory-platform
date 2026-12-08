// Deterministic, offline test configuration. Real values come from the CI job or a local .env.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL ??= 'silent';
process.env.LLM_PROVIDER = 'fake';
process.env.JWT_ACCESS_SECRET ??= 'test-only-secret-that-is-long-enough-0123456789';
process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/erp_test';
process.env.CRM_BASE_URL = '';
