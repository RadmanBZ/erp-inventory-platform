import { defineConfig } from 'prisma/config';

// Node 22 reads .env natively; CI passes DATABASE_URL directly.
try {
  process.loadEnvFile();
} catch {
  /* no .env file */
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'pnpm run db:seed' },
  // `prisma generate` (Docker build) needs no database, so a placeholder is fine there;
  // migrate and seed always run with a real DATABASE_URL.
  datasource: { url: process.env.DATABASE_URL ?? 'postgresql://build:build@localhost:5432/build' },
});
