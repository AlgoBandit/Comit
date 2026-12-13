// Test environment. CI overrides the URLs through TEST_* variables.
export const testEnv = {
  APP_ENV: 'test',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? 'postgresql://commit:commit@localhost:54329/commit_test',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:63799/1',
  SMTP_URL: process.env.TEST_SMTP_URL ?? 'smtp://localhost:1025',
  MAILPIT_URL: process.env.TEST_MAILPIT_URL ?? 'http://localhost:8025',
  EMAIL_FROM: 'COMMIT Test <test@commit.local>',
  APP_LINK_BASE_URL: 'commit://',
  TRUST_PROXY: '1',
  LOG_LEVEL: 'silent',
  // Local S3 (SeaweedFS) and ClamAV from infrastructure/local/docker-compose.yml.
  S3_BUCKET: 'commit-test',
  S3_ENDPOINT: process.env.TEST_S3_ENDPOINT ?? 'http://localhost:8333',
  S3_ACCESS_KEY_ID: 'local',
  S3_SECRET_ACCESS_KEY: 'local',
  CLAMAV_HOST: process.env.TEST_CLAMAV_HOST ?? '127.0.0.1',
  // Test-only key (32 zero bytes); never used outside tests.
  ADMIN_SECRET_KEY: Buffer.alloc(32).toString('base64'),
  ADMIN_BASE_URL: 'http://localhost:5173',
  // Not real keys: the billing tests replace the RevenueCat client with a stand-in.
  REVENUECAT_SECRET_API_KEY: 'sk_not_a_real_key',
  REVENUECAT_WEBHOOK_AUTH: 'Bearer test-webhook-secret-0123456789abcdef',
};
