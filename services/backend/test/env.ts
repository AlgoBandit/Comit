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
};
