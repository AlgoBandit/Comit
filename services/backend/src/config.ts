import { z } from 'zod';

const schema = z
  .object({
    APP_ENV: z.enum(['local', 'test', 'staging', 'production']),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.url(),
    REDIS_URL: z.url(),
    SMTP_URL: z.url(),
    EMAIL_FROM: z.string().min(3),
    APP_LINK_BASE_URL: z.string().min(1), // where email links point, e.g. commit:// or https://app.example.com/
    TRUST_PROXY: z.coerce.number().int().min(0).default(0), // number of proxy hops in front of the API
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    // Both or neither. Without them AI features answer 503 AI_UNAVAILABLE; nothing is faked.
    OPENAI_API_KEY: z.string().min(20).optional(),
    OPENAI_MODEL: z.string().min(1).optional(),
    // Billing (RevenueCat). Set both or neither; without them purchases can't be confirmed (503).
    REVENUECAT_SECRET_API_KEY: z.string().min(10).optional(),
    REVENUECAT_WEBHOOK_AUTH: z.string().min(32).optional(), // the exact Authorization header RevenueCat sends
    // Admin CRM. Set key and URL together; without them every /admin route answers 503.
    ADMIN_SECRET_KEY: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64')
      .optional(), // encrypts admin TOTP secrets
    ADMIN_BASE_URL: z.url().optional(), // where the admin web app runs; setup links point here
    ADMIN_IP_ALLOWLIST: z.string().optional(), // comma-separated exact IPs; unset = any IP
    // Push. Each platform is used only when its keys are set; nothing else changes without them.
    APNS_KEY_ID: z.string().length(10).optional(),
    APNS_TEAM_ID: z.string().length(10).optional(),
    APNS_PRIVATE_KEY: z.string().includes('PRIVATE KEY').optional(), // .p8 contents, newlines as \n
    APNS_BUNDLE_ID: z.string().min(3).optional(),
    APNS_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
    FCM_SERVICE_ACCOUNT_JSON: z.string().includes('private_key').optional(),
    // Evidence storage (S3 or MinIO) and malware scanning (clamd). Without them uploads answer 503.
    S3_BUCKET: z.string().min(3).optional(),
    S3_REGION: z.string().default('eu-central-1'),
    S3_ENDPOINT: z.url().optional(), // MinIO locally; unset on AWS
    S3_PUBLIC_ENDPOINT: z.url().optional(), // host the phone uses for upload/download links, if different
    S3_ACCESS_KEY_ID: z.string().optional(), // unset on AWS: the IAM role is used
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    CLAMAV_HOST: z.string().optional(),
    CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
  })
  .refine((c) => !c.OPENAI_API_KEY === !c.OPENAI_MODEL, {
    path: ['OPENAI_MODEL'],
    message: 'Set OPENAI_API_KEY and OPENAI_MODEL together',
  })
  .refine((c) => !c.ADMIN_SECRET_KEY === !c.ADMIN_BASE_URL, {
    path: ['ADMIN_BASE_URL'],
    message: 'Set ADMIN_SECRET_KEY and ADMIN_BASE_URL together',
  })
  .refine((c) => !c.REVENUECAT_SECRET_API_KEY === !c.REVENUECAT_WEBHOOK_AUTH, {
    path: ['REVENUECAT_WEBHOOK_AUTH'],
    message: 'Set REVENUECAT_SECRET_API_KEY and REVENUECAT_WEBHOOK_AUTH together',
  });

export type Config = z.infer<typeof schema>;
export const CONFIG = Symbol('CONFIG');

/** Fails fast at startup; names the bad variables but never prints their values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((i) => i.path.join('.')))];
    throw new Error(`Invalid environment variables: ${names.join(', ')}`);
  }
  return parsed.data;
}
