import { defineConfig, env } from 'prisma/config';

// Node 22 reads .env natively; CI passes DATABASE_URL directly.
try {
  process.loadEnvFile();
} catch {
  /* no .env file */
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'pnpm run db:seed' },
  datasource: { url: env('DATABASE_URL') },
});
