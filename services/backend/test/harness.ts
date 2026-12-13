import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AI_PROVIDER, type AiProvider } from '../src/ai/ai.provider.js';
import { AppModule, configureApp } from '../src/app.module.js';
import { PUSH_SENDER, type PushSender } from '../src/notifications/push.js';
import { REVENUECAT, type RevenueCatClient } from '../src/billing/revenuecat.js';
import { loadConfig } from '../src/config.js';
import { PrismaService, RedisService } from '../src/infra.js';
import { testEnv } from './env.js';

// Real Postgres, Redis and SMTP (Mailpit) from infrastructure/local/docker-compose.yml. Nothing is mocked.
export let app: NestExpressApplication;
export let http: App;
export let prisma: PrismaService;
export let redis: RedisService;
export const PASSWORD = 'correct horse battery';

/** Starts the real app once per test file and resets Redis before each test. */
export function useApp(
  opts: { aiProvider?: AiProvider; pushSender?: PushSender; revenueCat?: RevenueCatClient } = {},
) {
  beforeAll(async () => {
    const builder = Test.createTestingModule({ imports: [AppModule.forRoot(loadConfig())] });
    // Tests never call the paid AI vendor; a scripted stand-in replaces it where a test asks for one.
    if (opts.aiProvider) builder.overrideProvider(AI_PROVIDER).useValue(opts.aiProvider);
    if (opts.pushSender) builder.overrideProvider(PUSH_SENDER).useValue(opts.pushSender);
    if (opts.revenueCat) builder.overrideProvider(REVENUECAT).useValue(opts.revenueCat);
    const moduleRef = await builder.compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
    configureApp(app, 1);
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    // DELETE, not TRUNCATE … CASCADE: that would also empty tables that merely reference users (system categories).
    await prisma.$executeRawUnsafe('DELETE FROM users');
    await prisma.$executeRawUnsafe('DELETE FROM audit_logs');
  });
  afterAll(() => app?.close());
  beforeEach(() => redis.flushdb());
}

export const api = (ip = '10.0.0.1') => ({
  post: (path: string, body?: object, token?: string, headers: Record<string, string> = {}) => {
    const r = request(http).post(`/api/v1${path}`).set('X-Forwarded-For', ip).set(headers);
    if (token) r.set('Authorization', `Bearer ${token}`);
    return body ? r.send(body) : r;
  },
  patch: (path: string, body: object, token: string) =>
    request(http)
      .patch(`/api/v1${path}`)
      .set('X-Forwarded-For', ip)
      .set('Authorization', `Bearer ${token}`)
      .send(body),
  put: (path: string, body: object, token: string) =>
    request(http)
      .put(`/api/v1${path}`)
      .set('X-Forwarded-For', ip)
      .set('Authorization', `Bearer ${token}`)
      .send(body),
  get: (path: string, token?: string) => {
    const r = request(http).get(`/api/v1${path}`).set('X-Forwarded-For', ip);
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  },
  del: (path: string, token: string) =>
    request(http)
      .delete(`/api/v1${path}`)
      .set('X-Forwarded-For', ip)
      .set('Authorization', `Bearer ${token}`),
});

export const newEmail = () => `user-${randomUUID()}@example.test`;

interface MailSummary {
  ID: string;
  Subject: string;
}
/** Polls Mailpit for mail sent to `to`; returns them newest first. */
export async function inbox(
  to: string,
  minCount = 1,
): Promise<{ subject: string; text: string }[]> {
  for (let i = 0; i < 50; i++) {
    const res = await fetch(
      `${testEnv.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
    );
    const { messages } = (await res.json()) as { messages: MailSummary[] };
    if (messages.length >= minCount) {
      return Promise.all(
        messages.map(async (m) => {
          const full = (await (
            await fetch(`${testEnv.MAILPIT_URL}/api/v1/message/${m.ID}`)
          ).json()) as { Text: string };
          return { subject: m.Subject, text: full.Text };
        }),
      );
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No email for ${to}`);
}
export const tokenIn = (text: string) => /token=([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';

export async function registeredAndVerified(email = newEmail()) {
  await api()
    .post('/auth/register', { email, password: PASSWORD, displayName: 'Test User' })
    .expect(202);
  const [mail] = await inbox(email);
  const res = await api()
    .post('/auth/verify', { token: tokenIn(mail!.text) })
    .expect(200);
  return { email, tokens: res.body as { accessToken: string; refreshToken: string } };
}
