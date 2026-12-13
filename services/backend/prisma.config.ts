import { defineConfig, env } from 'prisma/config';

try {
  process.loadEnvFile();
} catch {
  // No .env file: variables come from the real environment (CI, production).
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
