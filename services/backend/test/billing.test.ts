import { randomUUID } from 'node:crypto';
import type { RcSubscriber, RevenueCatClient } from '../src/billing/revenuecat.js';
import { api, newEmail, prisma, registeredAndVerified, useApp } from './harness.js';
import { testEnv } from './env.js';

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Test-only stand-in for RevenueCat (no account exists here): returns the subscriber state each test sets. */
const state = new Map<string, RcSubscriber>();
let fetches = 0;
const revenueCat: RevenueCatClient = {
  subscriber: (id) => {
    fetches++;
    return Promise.resolve(state.get(id) ?? { entitlements: {}, subscriptions: {} });
  },
  deleteSubscriber: (id) => {
    state.delete(id);
    return Promise.resolve();
  },
};
useApp({ revenueCat });
beforeEach(() => {
  fetches = 0;
});

const AUTH = testEnv.REVENUECAT_WEBHOOK_AUTH;
const day = 86_400_000;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

function subscriber(
  entitlement: 'plus' | 'premium',
  sub: {
    expires: number;
    grace?: number;
    cancelled?: boolean;
    billingIssue?: boolean;
    refunded?: boolean;
  },
): RcSubscriber {
  const product = `commit_${entitlement}_monthly`;
  return {
    entitlements: {
      [entitlement]: {
        expires_date: iso(sub.expires),
        grace_period_expires_date: sub.grace === undefined ? null : iso(sub.grace),
        product_identifier: product,
      },
    },
    subscriptions: {
      [product]: {
        store: 'app_store',
        is_sandbox: true,
        unsubscribe_detected_at: sub.cancelled ? iso(-day) : null,
        billing_issues_detected_at: sub.billingIssue ? iso(-day) : null,
        refunded_at: sub.refunded ? iso(-60_000) : null,
      },
    },
    management_url: 'https://apps.apple.com/account/subscriptions',
  };
}

async function user() {
  const { tokens } = await registeredAndVerified(newEmail());
  const me = (await api().get('/users/me', tokens.accessToken).expect(200)).body as Body;
  return { token: tokens.accessToken as string, id: me.id as string };
}

const webhook = (type: string, appUserId: string, id = randomUUID(), auth = AUTH) =>
  api().post(
    '/subscriptions/webhooks/revenuecat',
    { api_version: '1.0', event: { id, type, app_user_id: appUserId } },
    undefined,
    {
      Authorization: auth,
    },
  );

describe('subscriptions and entitlements', () => {
  it('lifecycle: purchase, cancel, billing issue, expire, refund — from RevenueCat, never from the client', async () => {
    const u = await user();
    expect((await api().get('/subscriptions', u.token).expect(200)).body).toMatchObject({
      plan: 'free',
      status: 'none',
      billingAvailable: true,
    });
    expect(
      (await api().get('/subscriptions/usage', u.token).expect(200)).body.limits.activeCommitments,
    ).toBe(50);

    // Purchase
    state.set(u.id, subscriber('plus', { expires: 30 * day }));
    const eventId = randomUUID();
    await webhook('INITIAL_PURCHASE', u.id, eventId).expect(200);
    expect((await api().get('/subscriptions', u.token).expect(200)).body).toMatchObject({
      plan: 'plus',
      status: 'active',
      store: 'app_store',
      managementUrl: 'https://apps.apple.com/account/subscriptions',
    });
    expect((await api().get('/subscriptions/usage', u.token).expect(200)).body).toMatchObject({
      plan: 'plus',
      limits: { activeCommitments: 1000, aiOpsPerMonth: 500, activeSharedCommitments: 100 },
    });
    expect((await api().get('/ai/usage', u.token).expect(200)).body.limit).toBe(500);
    // The same event again does nothing.
    await webhook('INITIAL_PURCHASE', u.id, eventId).expect(200);
    expect(fetches).toBe(1);

    // Cancelled: keeps Plus until the period ends.
    state.set(u.id, subscriber('plus', { expires: 10 * day, cancelled: true }));
    await webhook('CANCELLATION', u.id).expect(200);
    expect((await api().get('/subscriptions', u.token).expect(200)).body).toMatchObject({
      plan: 'plus',
      status: 'cancelled',
    });

    // Billing issue inside the store's grace period: still Plus.
    state.set(u.id, subscriber('plus', { expires: -day, grace: 3 * day, billingIssue: true }));
    await webhook('BILLING_ISSUE', u.id).expect(200);
    expect((await api().get('/subscriptions', u.token).expect(200)).body).toMatchObject({
      plan: 'plus',
      status: 'billing_issue',
    });

    // Expired: Free.
    state.set(u.id, subscriber('plus', { expires: -day }));
    await webhook('EXPIRATION', u.id).expect(200);
    expect((await api().get('/subscriptions', u.token).expect(200)).body.plan).toBe('free');
    expect(await prisma.subscription.count({ where: { userId: u.id } })).toBe(0);

    // Upgrade to Premium via the app's restore call, then a refund removes it at once.
    state.set(u.id, subscriber('premium', { expires: 30 * day }));
    expect(
      (await api().post('/subscriptions/restore', undefined, u.token).expect(200)).body.plan,
    ).toBe('premium');
    state.set(u.id, subscriber('premium', { expires: 29 * day, refunded: true }));
    await webhook('CANCELLATION', u.id).expect(200);
    expect((await api().get('/subscriptions', u.token).expect(200)).body.plan).toBe('free');
  });

  it('an expiry takes effect without a webhook', async () => {
    const u = await user();
    await prisma.subscription.create({
      data: {
        userId: u.id,
        plan: 'plus',
        productId: 'commit_plus_monthly',
        store: 'app_store',
        expiresAt: new Date(Date.now() - 60_000),
        willRenew: true,
        billingIssue: false,
        isSandbox: true,
        syncedAt: new Date(),
      },
    });
    expect((await api().get('/subscriptions/usage', u.token).expect(200)).body.plan).toBe('free');
  });

  it('webhook: secret checked, junk refused, unknown types and unknown users stored', async () => {
    const u = await user();
    await webhook('RENEWAL', u.id, randomUUID(), 'Bearer wrong').expect(401);
    await api()
      .post('/subscriptions/webhooks/revenuecat', { event: { id: randomUUID() } }, undefined, {
        Authorization: AUTH,
      })
      .expect(400);
    await api().post('/subscriptions/webhooks/revenuecat', { hello: 1 }).expect(401);

    const odd = randomUUID();
    await webhook('SOMETHING_NEW', u.id, odd).expect(200);
    expect(await prisma.billingEvent.findUniqueOrThrow({ where: { id: odd } })).toMatchObject({
      known: false,
      userId: u.id,
    });

    const anon = randomUUID();
    await webhook('INITIAL_PURCHASE', '$RCAnonymousID:abc', anon).expect(200);
    expect(await prisma.billingEvent.findUniqueOrThrow({ where: { id: anon } })).toMatchObject({
      userId: null,
    });
    expect(fetches).toBe(1); // only the known user was re-read
  });

  it('downgrade over the limit: nothing is lost, only new creates are blocked', async () => {
    const u = await user();
    state.set(u.id, subscriber('plus', { expires: 30 * day }));
    await api().post('/subscriptions/restore', undefined, u.token).expect(200);
    const categoryId = (
      (await api().get('/categories', u.token).expect(200)).body.items as Body[]
    )[0]!.id as string;
    const make = (title: string) =>
      api().post('/commitments', { categoryId, title, responsible: [{ self: true }] }, u.token, {
        'Idempotency-Key': randomUUID(),
      });
    for (let i = 0; i < 51; i++) await make(`Task ${i}`).expect(201);

    state.set(u.id, subscriber('plus', { expires: -day }));
    await webhook('EXPIRATION', u.id).expect(200);
    expect((await make('One more').expect(403)).body.error.code).toBe(
      'PLAN_LIMIT_ACTIVE_COMMITMENTS',
    );
    const usage = (await api().get('/subscriptions/usage', u.token).expect(200)).body as Body;
    expect(usage).toMatchObject({
      plan: 'free',
      used: { activeCommitments: 51 },
      limits: { activeCommitments: 50 },
    });
    // Existing ones stay readable, editable and completable.
    const first = (
      (await api().get('/commitments?limit=1', u.token).expect(200)).body.items as Body[]
    )[0]!;
    const edited = (
      await api()
        .patch(`/commitments/${first.id}`, { version: first.version, title: 'Still mine' }, u.token)
        .expect(200)
    ).body as Body;
    await api()
      .post(
        `/commitments/${first.id}/transitions`,
        { action: 'complete', version: edited.version },
        u.token,
      )
      .expect(200);
    // 50 active is still at Free's limit; finishing one more makes room.
    await make('Still full').expect(403);
    const second = (
      (await api().get('/commitments?limit=1', u.token).expect(200)).body.items as Body[]
    )[0]!;
    await api()
      .post(
        `/commitments/${second.id}/transitions`,
        { action: 'complete', version: second.version },
        u.token,
      )
      .expect(200);
    await make('Now there is room').expect(201);
  });
});
