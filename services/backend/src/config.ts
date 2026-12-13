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
  })
  .refine((c) => !c.OPENAI_API_KEY === !c.OPENAI_MODEL, {
    path: ['OPENAI_MODEL'],
    message: 'Set OPENAI_API_KEY and OPENAI_MODEL together',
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
